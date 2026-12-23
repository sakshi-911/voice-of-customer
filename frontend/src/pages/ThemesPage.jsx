import { useRef, useState } from 'react'
import { ArrowRight, ChevronRight, CircleCheck, TriangleAlert } from 'lucide-react'
import { api } from '../api'
import Button from '../components/Button'
import Card from '../components/Card'
import PageHeader from '../components/PageHeader'
import SentimentBar from '../components/SentimentBar'
import Stars from '../components/Stars'
import { Loading, NeedsAnalysis } from '../components/EmptyState'
import { MismatchBadge, SentimentPill } from '../components/Pill'
import { useApi } from '../lib/useApi'
import { fmtDate, fmtPct, themeIcon } from '../lib/ui'

const TITLE = 'Themes'
const SUBTITLE = 'Key topics from customer feedback, with volume and sentiment.'

export default function ThemesPage({ overview, version, params, navigate }) {
  const themes = useApi(() => api.getThemes(), [version])
  const [selected, setSelected] = useState(params.theme || '')
  const [tab, setTab] = useState('')
  const detailRef = useRef(null)

  const list = themes.data?.themes ?? []
  const current = list.find((t) => t.name === selected) ?? list[0]
  const comments = useApi(
    () => (current ? api.getComments({ theme: current.name, sentiment: tab }, { page: 1, page_size: 50 }) : null),
    [current?.name, tab, version],
  )

  if (!overview.analysed) return <NeedsAnalysis title={TITLE} subtitle={SUBTITLE} navigate={navigate} />
  if (!themes.data) {
    return (
      <>
        <PageHeader title={TITLE} subtitle={SUBTITLE} />
        <Loading />
      </>
    )
  }

  const { total_in_view, sum_of_theme_counts, adds_up } = themes.data

  function choose(name) {
    setSelected(name)
    setTab('')
    if (window.innerWidth < 1024) setTimeout(() => detailRef.current?.scrollIntoView({ block: 'start' }), 50)
  }

  return (
    <>
      <PageHeader
        title={TITLE}
        subtitle={SUBTITLE}
        actions={
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium ${
              adds_up ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
            }`}
          >
            {adds_up ? <CircleCheck className="size-3.5" /> : <TriangleAlert className="size-3.5" />}
            {sum_of_theme_counts} of {total_in_view} comments assigned to a theme
          </span>
        }
      />

      <div className="grid gap-4 lg:grid-cols-12">
        <div className="space-y-2.5 lg:col-span-7 xl:col-span-6">
          {list.map((t) => (
            <ThemeRow key={t.name} theme={t} active={current?.name === t.name} onClick={() => choose(t.name)} />
          ))}
        </div>
        <div ref={detailRef} className="scroll-mt-20 lg:col-span-5 xl:col-span-6">
          {current && <ThemeDetail theme={current} tab={tab} setTab={setTab} comments={comments.data} navigate={navigate} />}
        </div>
      </div>
    </>
  )
}

function ThemeRow({ theme, active, onClick }) {
  const Icon = themeIcon(theme.name)
  return (
    <button
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-xl border p-3.5 text-left transition-colors ${
        active ? 'border-brand-300 bg-brand-50/50 ring-1 ring-brand-100' : 'border-slate-200/80 bg-white hover:border-slate-300'
      }`}
    >
      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600">
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate font-semibold text-slate-900">{theme.name}</p>
          <SentimentPill sentiment={theme.dominant} />
        </div>
        <p className="mt-0.5 text-xs text-slate-500">
          {theme.count} comments · {fmtPct(theme.pct)}
        </p>
        <SentimentBar positive={theme.positive} neutral={theme.neutral} negative={theme.negative} className="mt-2 h-1.5" />
      </div>
      <ChevronRight className={`size-4 shrink-0 ${active ? 'text-brand-500' : 'text-slate-300'}`} />
    </button>
  )
}

function ThemeDetail({ theme, tab, setTab, comments, navigate }) {
  const Icon = themeIcon(theme.name)
  const tabs = [
    { key: '', label: 'All', count: theme.count },
    { key: 'negative', label: 'Negative', count: theme.negative },
    { key: 'neutral', label: 'Neutral', count: theme.neutral },
    { key: 'positive', label: 'Positive', count: theme.positive },
  ]
  return (
    <Card className="lg:sticky lg:top-6">
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600">
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-slate-900">{theme.name}</h2>
            <SentimentPill sentiment={theme.dominant} />
          </div>
          <p className="text-sm text-slate-500">
            {theme.count} comments · {fmtPct(theme.pct)} of analysed
          </p>
        </div>
      </div>
      {theme.description && <p className="mt-3 text-sm text-slate-600">{theme.description}</p>}

      <div className="mt-4 flex gap-1 rounded-lg bg-slate-100 p-1">
        {tabs.map((t) => (
          <button
            key={t.label}
            onClick={() => setTab(t.key)}
            disabled={Boolean(t.key) && !t.count}
            className={`flex-1 rounded-md px-2 py-1.5 text-xs font-medium transition-colors disabled:opacity-40 ${
              tab === t.key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {t.label} <span className="tabular-nums text-slate-400">{t.count}</span>
          </button>
        ))}
      </div>

      <ul className="mt-3 max-h-[460px] space-y-2 overflow-y-auto pr-1">
        {comments?.rows.map((c) => (
          <li key={c.id} className={`rounded-lg border p-3 ${c.mismatch ? 'border-amber-200 bg-amber-50/50' : 'border-slate-100 bg-slate-50/60'}`}>
            <p className="text-sm text-slate-800">“{c.comment}”</p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <Stars rating={c.rating} size="size-3" />
              <span>
                {c.city} · {c.channel} · {fmtDate(c.date)}
              </span>
              <SentimentPill sentiment={c.sentiment} />
              {c.mismatch && <MismatchBadge />}
            </div>
          </li>
        ))}
      </ul>
      {comments && comments.count > comments.rows.length && (
        <p className="mt-2 text-xs text-slate-400">
          Showing {comments.rows.length} of {comments.count}
        </p>
      )}

      <Button
        variant="secondary"
        className="mt-4 w-full"
        iconRight={ArrowRight}
        onClick={() => navigate('explorer', { theme: theme.name, sentiment: tab })}
      >
        Open in Comment Explorer
      </Button>
    </Card>
  )
}
