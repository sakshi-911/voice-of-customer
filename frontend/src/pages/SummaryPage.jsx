import { useCallback, useEffect, useState } from 'react'
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  Frown,
  Info,
  Lightbulb,
  ListChecks,
  Meh,
  RefreshCw,
  Smile,
  Sparkles,
  Star,
  Target,
  TriangleAlert,
} from 'lucide-react'
import { api } from '../api'
import Button from '../components/Button'
import Card from '../components/Card'
import PageHeader from '../components/PageHeader'
import StatCard from '../components/StatCard'
import Stars from '../components/Stars'
import { EmptyState, Loading, NeedsAnalysis } from '../components/EmptyState'
import { fmtDateTime, fmtPct } from '../lib/ui'

const TITLE = 'Executive Summary'
const SUBTITLE = 'AI-generated summary of key issues and recommendations.'

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    const area = Object.assign(document.createElement('textarea'), { value: text })
    document.body.appendChild(area)
    area.select()
    document.execCommand('copy')
    area.remove()
  }
}

export default function SummaryPage({ overview, version, navigate }) {
  const [state, setState] = useState({ data: null, loading: true, error: '' })
  const [copied, setCopied] = useState(false)

  const load = useCallback(async (force = false) => {
    setState((s) => ({ ...s, loading: true, error: '' }))
    try {
      const data = await api.getSummary({ force })
      setState({ data, loading: false, error: '' })
    } catch (e) {
      setState((s) => ({ ...s, loading: false, error: e.message }))
    }
  }, [])

  useEffect(() => {
    if (overview.analysed) load(false)
  }, [overview.analysed, version, load])

  if (!overview.analysed) return <NeedsAnalysis title={TITLE} subtitle={SUBTITLE} navigate={navigate} />

  const { data, loading, error } = state

  async function copy() {
    await copyText(data.markdown)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  function download() {
    const blob = new Blob([data.markdown], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = Object.assign(document.createElement('a'), {
      href: url,
      download: `voice-of-customers-summary-${data.generated_at.slice(0, 10)}.md`,
    })
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  const actions = (
    <>
      <Button variant="secondary" icon={copied ? Check : Copy} onClick={copy} disabled={!data}>
        {copied ? 'Copied' : 'Copy'}
      </Button>
      <Button variant="secondary" icon={RefreshCw} iconClassName={loading && data ? 'animate-spin' : ''} onClick={() => load(true)} disabled={loading}>
        Regenerate
      </Button>
      <Button icon={Download} onClick={download} disabled={!data}>
        Download
      </Button>
    </>
  )

  if (!data) {
    return (
      <>
        <PageHeader title={TITLE} subtitle={SUBTITLE} actions={actions} />
        {error ? (
          <EmptyState
            icon={TriangleAlert}
            title="Could not generate the summary"
            text={error}
            action={<Button onClick={() => load(false)}>Try again</Button>}
          />
        ) : (
          <Loading text="Generating executive summary…" />
        )}
      </>
    )
  }

  const { facts: f, narrative: n } = data

  return (
    <>
      <PageHeader title={TITLE} subtitle={SUBTITLE} actions={actions} />

      {error && (
        <p role="alert" className="mb-4 flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-700">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" />
          Could not regenerate the summary, so the previous one is still shown. {error}
        </p>
      )}

      <div className={`space-y-4 transition-opacity ${loading ? 'opacity-60' : ''}`}>
        <Card className="border-brand-100 bg-brand-50/40">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-white text-brand-600 shadow-sm">
              <Sparkles className="size-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-brand-700">AI summary</h2>
              <p className="mt-1 text-base font-semibold text-slate-900">{n.headline}</p>
              <p className="mt-1.5 max-w-4xl text-sm leading-relaxed text-slate-600">{n.overview}</p>
              <p className="mt-3 text-xs text-slate-400">
                Based on {f.analysed} analysed comments ({f.total_rows} rows, {f.empty_comments} empty) · Generated{' '}
                {fmtDateTime(data.generated_at)}
                {data.from_cache ? ' · from cache' : ''} · {data.provider === 'mock' ? 'Mock AI' : data.provider}
              </p>
            </div>
          </div>
        </Card>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">
          <StatCard icon={Smile} tone="green" value={fmtPct(f.sentiment.positive.pct)} label="Positive" hint={`${f.sentiment.positive.count} comments`} />
          <StatCard icon={Meh} tone="amber" value={fmtPct(f.sentiment.mixed.pct)} label="Mixed" hint={`${f.sentiment.mixed.count} comments`} />
          <StatCard icon={Frown} tone="red" value={fmtPct(f.sentiment.negative.pct)} label="Negative" hint={`${f.sentiment.negative.count} comments`} />
          <StatCard icon={Star} tone="yellow" value={f.avg_rating != null ? `${f.avg_rating}/5` : '—'} label="Average rating" />
          <StatCard
            icon={TriangleAlert}
            value={f.mismatches}
            label="Rating mismatches"
            hint="View in explorer →"
            onClick={() => navigate('explorer', { mismatch: '1' })}
          />
        </div>

        <div className="grid gap-4 lg:grid-cols-5">
          <Card title="Top 3 issues" icon={Target} className="lg:col-span-3">
            {f.top_issues.length === 0 ? (
              <p className="text-sm text-slate-500">No negative themes found.</p>
            ) : (
              <ol className="space-y-3">
                {f.top_issues.map((issue, i) => (
                  <li key={issue.theme} className="rounded-lg border border-slate-100 p-4">
                    <div className="flex items-start gap-3">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-brand-600 text-xs font-bold text-white">
                        {issue.rank}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                          <h3 className="font-semibold text-slate-900">{issue.theme}</h3>
                          <p className="text-xs text-slate-500">
                            <span className="font-semibold text-red-600">{issue.negative} negative</span> · {issue.total} comments ·{' '}
                            {fmtPct(issue.pct)} of analysed
                          </p>
                        </div>
                        <p className="mt-1.5 text-sm text-slate-600">{n.issues[i]?.insight}</p>
                        <div className="mt-3 space-y-2">
                          {issue.samples.map((s) => (
                            <blockquote key={s.id} className="border-l-2 border-brand-200 pl-3">
                              <p className="text-sm text-slate-700">“{s.comment}”</p>
                              <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                                <Stars rating={s.rating} size="size-3" />
                                {s.city} · {s.channel}
                              </p>
                            </blockquote>
                          ))}
                        </div>
                        <button
                          onClick={() => navigate('explorer', { theme: issue.theme, sentiment: 'negative' })}
                          className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700"
                        >
                          View all {issue.negative} negative comments <ArrowRight className="size-3" />
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </Card>

          <Card title="Recommended actions" icon={ListChecks} className="lg:col-span-2">
            <ul className="space-y-3">
              {f.top_issues.map((issue, i) => (
                <li key={issue.theme} className="flex gap-2.5">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-emerald-50 text-emerald-600">
                    <Check className="size-3" />
                  </span>
                  <div>
                    <p className="text-sm text-slate-700">{n.issues[i]?.action}</p>
                    <p className="mt-0.5 text-xs text-slate-400">For {issue.theme}</p>
                  </div>
                </li>
              ))}
            </ul>
            <h3 className="mt-6 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
              <Lightbulb className="size-3.5" />
              Quick wins
            </h3>
            <ul className="mt-2 space-y-2">
              {n.quick_wins.map((q) => (
                <li key={q} className="flex gap-2 text-sm text-slate-600">
                  <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-400" />
                  {q}
                </li>
              ))}
            </ul>
          </Card>
        </div>

        <p className="flex items-center gap-2 text-xs text-slate-400">
          <Info className="size-3.5 shrink-0" />
          All numbers are calculated from the data by code, so they match the dashboard. The AI writes only the wording.
        </p>
      </div>
    </>
  )
}
