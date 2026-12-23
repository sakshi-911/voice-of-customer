import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight,
  Check,
  CircleCheck,
  CloudUpload,
  Database,
  FileSpreadsheet,
  LoaderCircle,
  MessageSquareOff,
  Minus,
  RefreshCw,
  Sparkles,
  Table,
  TriangleAlert,
} from 'lucide-react'
import { api } from '../api'
import Button from '../components/Button'
import Card from '../components/Card'
import PageHeader from '../components/PageHeader'
import ProgressBar from '../components/ProgressBar'
import StatCard from '../components/StatCard'
import { EXPECTED_HEADERS } from '../lib/csv'
import { fmtBytes, fmtNum } from '../lib/ui'

const MAX_BYTES = 5 * 1024 * 1024

export default function UploadPage({ overview, onDataChanged, navigate }) {
  const inputRef = useRef(null)
  const [dragging, setDragging] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [job, setJob] = useState(overview.job)
  const running = job.status === 'running'
  const { file, info } = overview

  useEffect(() => setJob(overview.job), [overview])

  // Poll progress while the analysis job runs.
  useEffect(() => {
    if (!running) return undefined
    const timer = setInterval(async () => {
      const status = await api.getStatus()
      setJob(status.job)
      if (status.job.status !== 'running') {
        clearInterval(timer)
        onDataChanged()
      }
    }, 300)
    return () => clearInterval(timer)
  }, [running, onDataChanged])

  async function handleFile(selected) {
    setError('')
    if (!selected) return
    if (!selected.name.toLowerCase().endsWith('.csv')) return setError('Please choose a .csv file.')
    if (selected.size > MAX_BYTES) return setError('That file is larger than 5 MB.')
    setUploading(true)
    try {
      await api.uploadCsv(selected)
      await onDataChanged()
    } catch (e) {
      setError(e.message)
    } finally {
      setUploading(false)
    }
  }

  async function runAnalysis(force = false) {
    setError('')
    try {
      await api.startAnalysis({ force })
      const status = await api.getStatus()
      setJob(status.job)
    } catch (e) {
      setError(e.message)
    }
  }

  const found = new Set(Object.keys(info?.columns ?? {}))

  return (
    <>
      <PageHeader title="Upload Customer Feedback" subtitle="Upload a CSV and let AI analyse sentiment, themes and key insights." />

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragging(false)
              handleFile(e.dataTransfer.files?.[0])
            }}
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
              dragging ? 'border-brand-400 bg-brand-50/60' : 'border-slate-200 bg-slate-50/50'
            }`}
          >
            <span className="grid size-14 place-items-center rounded-full bg-brand-50 text-brand-600">
              <CloudUpload className="size-7" />
            </span>
            <p className="mt-4 text-sm font-semibold text-slate-900">Drag & drop your CSV file here</p>
            <p className="my-2 text-xs text-slate-400">or</p>
            <Button
              icon={uploading ? LoaderCircle : FileSpreadsheet}
              iconClassName={uploading ? 'animate-spin' : ''}
              disabled={uploading || running}
              onClick={() => inputRef.current?.click()}
            >
              {uploading ? 'Reading file…' : 'Choose File'}
            </Button>
            <input
              ref={inputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={(e) => {
                handleFile(e.target.files?.[0])
                e.target.value = ''
              }}
            />
            <p className="mt-3 text-xs text-slate-400">Supports .csv (max 5 MB)</p>
          </div>

          {file && (
            <div className="mt-3 flex items-center gap-3 rounded-lg border border-slate-200 px-3 py-2.5">
              <FileSpreadsheet className="size-5 shrink-0 text-emerald-600" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-800">{file.name}</p>
                <p className="text-xs text-slate-400">
                  {fmtBytes(file.size)} · {file.is_sample ? 'sample data loaded at start' : 'uploaded'}
                </p>
              </div>
              {file.is_sample && <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">Sample</span>}
            </div>
          )}

          {error && (
            <p className="mt-3 flex items-start gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" />
              {error}
            </p>
          )}
        </Card>

        <Card title="Expected columns" className="lg:col-span-2">
          <ul className="space-y-2">
            {Object.entries(EXPECTED_HEADERS).map(([key, header]) => {
              const ok = found.has(key)
              const actual = info?.columns?.[key]
              return (
                <li key={key} className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-2">
                    <span className={`grid size-5 place-items-center rounded-full ${ok ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-400'}`}>
                      {ok ? <Check className="size-3" /> : <Minus className="size-3" />}
                    </span>
                    <code className="text-slate-700">{header}</code>
                  </span>
                  <span className="text-xs text-slate-400">
                    {ok ? (actual !== header ? `found as "${actual}"` : 'found') : key === 'id' ? 'optional' : 'required'}
                  </span>
                </li>
              )
            })}
          </ul>
          {info?.warnings?.length > 0 && (
            <ul className="mt-4 space-y-1.5 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
              {info.warnings.map((w) => (
                <li key={w} className="flex gap-2">
                  <TriangleAlert className="size-3.5 shrink-0" />
                  {w}
                </li>
              ))}
            </ul>
          )}
          <p className="mt-4 text-xs leading-relaxed text-slate-500">
            Empty comments are counted but never sent to the AI. Ratings are not shown to the AI either, so rating-sentiment
            mismatches stay visible.
          </p>
        </Card>
      </div>

      {info && (
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard icon={Table} value={fmtNum(info.total_rows)} label="Total rows" />
          <StatCard icon={MessageSquareOff} tone="amber" value={fmtNum(info.empty_comments)} label="Empty comments" hint="Skipped by the AI" />
          <StatCard icon={Sparkles} value={fmtNum(info.analysable_comments)} label="Valid comments" hint="Sent to the AI" />
          <StatCard icon={Database} tone="green" value={fmtNum(overview.cached_comments)} label="Already in cache" hint="No AI call needed" />
        </div>
      )}

      <AnalysisCard job={job} overview={overview} onRun={runAnalysis} navigate={navigate} />
      <PreviewCard rows={overview.preview} />
    </>
  )
}

function AnalysisCard({ job, overview, onRun, navigate }) {
  const pctDone = job.total ? Math.round((job.processed / job.total) * 100) : 0

  if (job.status === 'running') {
    return (
      <Card className="mt-4">
        <div className="flex items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600">
            <LoaderCircle className="size-5 animate-spin" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-semibold text-slate-900">Analysing feedback…</p>
              <p className="text-lg font-bold tabular-nums text-slate-900">{pctDone}%</p>
            </div>
            <p className="text-sm text-slate-500">{job.message}</p>
            <div className="mt-3">
              <ProgressBar value={pctDone} />
            </div>
            <p className="mt-2 text-xs tabular-nums text-slate-500">
              {job.processed} of {job.total} valid comments · {job.from_cache} from cache · {job.llm_calls} AI calls
            </p>
          </div>
        </div>
      </Card>
    )
  }

  if (job.status === 'done') {
    const secs = ((job.finished_at - job.started_at) / 1000).toFixed(1)
    const info = overview.info || {}
    const via = { groq: 'Groq', gemini: 'Gemini', mock: 'mock AI' }[job.provider] || (job.llm_calls ? job.provider : 'cache only')
    return (
      <Card className="mt-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-center">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-600">
            <CircleCheck className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-slate-900">Analysis complete</p>
            <p className="text-sm text-slate-500">
              {info.total_rows} of {info.total_rows} rows processed · {job.total} labelled by AI · {info.empty_comments} empty skipped
            </p>
            <p className="text-xs tabular-nums text-slate-400">
              {job.llm_calls} AI calls · {job.from_cache} answers from cache · {secs}s · via {via}
            </p>
            <div className="mt-3">
              <ProgressBar value={100} tone="green" />
            </div>
            <button onClick={() => onRun(true)} className="mt-2 text-xs font-medium text-slate-500 underline-offset-2 hover:text-brand-600 hover:underline">
              Run fresh (ignore cache)
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={RefreshCw} onClick={() => onRun(false)}>
              Re-run (uses cache)
            </Button>
            <Button iconRight={ArrowRight} onClick={() => navigate('dashboard')}>
              View dashboard
            </Button>
          </div>
        </div>
      </Card>
    )
  }

  if (job.status === 'error') {
    return (
      <Card className="mt-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-red-50 text-red-600">
            <TriangleAlert className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-semibold text-slate-900">Analysis stopped</p>
            <p className="text-sm text-slate-500">{job.error} Finished batches are cached, so a retry continues where it stopped.</p>
          </div>
          <Button icon={RefreshCw} onClick={() => onRun(false)}>
            Retry
          </Button>
        </div>
      </Card>
    )
  }

  // idle
  const count = overview.info?.analysable_comments ?? 0
  return (
    <Card className="mt-4">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600">
          <Sparkles className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-slate-900">{overview.analysed ? 'Sample results are ready' : 'Ready to analyse'}</p>
          <p className="text-sm text-slate-500">
            {overview.analysed
              ? 'Run the AI analysis to watch it work, or open the dashboard.'
              : `The AI will read ${count} comments in batches of 20 and label each one's sentiment and theme.`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {overview.analysed && (
            <Button variant="secondary" onClick={() => navigate('dashboard')}>
              View dashboard
            </Button>
          )}
          <Button icon={Sparkles} disabled={!count} onClick={() => onRun(false)}>
            Run AI analysis
          </Button>
        </div>
      </div>
    </Card>
  )
}

function PreviewCard({ rows }) {
  if (!rows?.length) return null
  return (
    <Card
      title="File preview"
      action={<span className="text-xs text-slate-400">First {rows.length} rows</span>}
      className="mt-4"
      bodyClassName="pt-3"
    >
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="border-y border-slate-100 bg-slate-50/70 text-left text-xs font-semibold text-slate-500">
              {['ID', 'Date', 'City', 'Channel', 'Rating', 'Comment'].map((h) => (
                <th key={h} className="px-4 py-2">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {rows.map((r) => (
              <tr key={r.id}>
                <td className="px-4 py-2 text-slate-500">{r.id}</td>
                <td className="whitespace-nowrap px-4 py-2">{r.date}</td>
                <td className="px-4 py-2">{r.city}</td>
                <td className="whitespace-nowrap px-4 py-2">{r.channel}</td>
                <td className="px-4 py-2">{r.rating ?? '—'}</td>
                <td className="px-4 py-2">
                  <div className="max-w-md truncate">
                    {r.is_empty ? <span className="italic text-slate-400">(empty)</span> : r.comment}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
