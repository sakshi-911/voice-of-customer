import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Frown, Meh, MessageSquare, Smile, Star, TriangleAlert } from 'lucide-react'
import { api } from '../api'
import Button from '../components/Button'
import Card from '../components/Card'
import ChartTooltip from '../components/ChartTooltip'
import FilterBar, { Select } from '../components/FilterBar'
import PageHeader from '../components/PageHeader'
import SentimentBar, { SentimentLegend } from '../components/SentimentBar'
import StatCard from '../components/StatCard'
import { EmptyState, Loading, NeedsAnalysis } from '../components/EmptyState'
import { useApi } from '../lib/useApi'
import { SENTIMENT_STYLES, channelIcon, fmtNum, fmtPct, ratingOptions, sentimentOptions } from '../lib/ui'

const EMPTY_FILTERS = { month: '', city: '', channel: '', rating: '', sentiment: '', theme: '' }
const AXIS_TICK = { fontSize: 12, fill: '#64748b' }
const TITLE = 'Insights Dashboard'
const SUBTITLE = 'A complete view of customer feedback and trends.'

export default function DashboardPage({ overview, version, navigate }) {
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const options = useApi(() => api.getFilterOptions(), [version])
  const { data, error } = useApi(() => api.getDashboard(filters), [JSON.stringify(filters), version])

  if (!overview.analysed) return <NeedsAnalysis title={TITLE} subtitle={SUBTITLE} navigate={navigate} />

  const opts = options.data
  const fields = opts
    ? [
        { key: 'city', label: 'City', options: opts.cities },
        { key: 'channel', label: 'Channel', options: opts.channels },
        { key: 'rating', label: 'Rating', options: ratingOptions },
        { key: 'sentiment', label: 'Sentiment', options: sentimentOptions },
        { key: 'theme', label: 'Theme', options: opts.themes },
      ]
    : []
  const filtered = Object.values(filters).some(Boolean)
  const toggle = (key, value) => setFilters((f) => ({ ...f, [key]: f[key] === value ? '' : value }))
  const reset = () => setFilters(EMPTY_FILTERS)

  return (
    <>
      <PageHeader
        title={TITLE}
        subtitle={SUBTITLE}
        actions={
          <div className="w-48">
            <Select
              label="Period"
              allLabel="All time"
              value={filters.month}
              options={opts?.months ?? []}
              onChange={(v) => setFilters((f) => ({ ...f, month: v }))}
            />
          </div>
        }
      />

      {error && <p className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {!data ? (
        <Loading />
      ) : (
        <>
          <Kpis k={data.kpis} filtered={filtered} onMismatch={() => navigate('explorer', { ...filters, mismatch: '1' })} />
          <FilterBar fields={fields} values={filters} onChange={setFilters} onReset={reset} />

          {data.kpis.in_view === 0 ? (
            <EmptyState
              title="No comments match these filters"
              text="Try removing a filter or choosing another period."
              action={
                <Button variant="secondary" onClick={reset}>
                  Reset filters
                </Button>
              }
            />
          ) : (
            <div className="space-y-4">
              <div className="grid gap-4 lg:grid-cols-5">
                <Card title="Sentiment split" className="lg:col-span-2">
                  <SentimentDonut data={data.sentiment} />
                </Card>
                <Card
                  title="Rating distribution"
                  className="lg:col-span-3"
                  action={<span className="text-xs text-slate-400">Average {data.kpis.avg_rating ?? '—'} / 5</span>}
                >
                  <RatingChart ratings={data.ratings} />
                </Card>
              </div>

              <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
                <Card title="Monthly trend" action={<SentimentLegend />} className="lg:col-span-2 xl:col-span-1">
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={data.monthly} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
                        <CartesianGrid vertical={false} stroke="#f1f5f9" />
                        <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} />
                        <YAxis allowDecimals={false} tick={AXIS_TICK} tickLine={false} axisLine={false} width={40} />
                        <Tooltip cursor={{ fill: '#f8fafc' }} content={<ChartTooltip />} />
                        <Bar dataKey="positive" name="Positive" stackId="s" fill={SENTIMENT_STYLES.positive.color} maxBarSize={56} isAnimationActive={false} />
                        <Bar dataKey="mixed" name="Mixed" stackId="s" fill={SENTIMENT_STYLES.mixed.color} maxBarSize={56} isAnimationActive={false} />
                        <Bar
                          dataKey="negative"
                          name="Negative"
                          stackId="s"
                          fill={SENTIMENT_STYLES.negative.color}
                          radius={[6, 6, 0, 0]}
                          maxBarSize={56}
                          isAnimationActive={false}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Card>
                <Card title="Cities" action={<span className="text-xs text-slate-400">Click to filter</span>}>
                  <BreakdownList items={data.by_city} active={filters.city} onSelect={(name) => toggle('city', name)} />
                </Card>
                <Card title="Channels" action={<span className="text-xs text-slate-400">Click to filter</span>}>
                  <BreakdownList
                    items={data.by_channel}
                    iconFor={channelIcon}
                    active={filters.channel}
                    onSelect={(name) => toggle('channel', name)}
                  />
                </Card>
              </div>
            </div>
          )}
        </>
      )}
    </>
  )
}

function Kpis({ k, filtered, onMismatch }) {
  return (
    <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
      <StatCard
        icon={MessageSquare}
        value={fmtNum(k.in_view)}
        label={filtered ? 'Comments in view' : 'Comments analysed'}
        hint={filtered ? `of ${k.analysed} analysed` : `${k.total_rows} rows · ${k.empty_comments} empty`}
      />
      <StatCard icon={Smile} tone="green" value={fmtPct(k.positive_pct)} label="Positive" hint={`${k.positive} comments`} />
      <StatCard icon={Meh} tone="amber" value={fmtPct(k.mixed_pct)} label="Mixed" hint={`${k.mixed} comments`} />
      <StatCard icon={Frown} tone="red" value={fmtPct(k.negative_pct)} label="Negative" hint={`${k.negative} comments`} />
      <StatCard
        icon={Star}
        tone="yellow"
        value={k.avg_rating != null ? `${k.avg_rating}/5` : '—'}
        label="Average rating"
        hint={`${k.rated} rated`}
      />
      <StatCard
        icon={TriangleAlert}
        tone={k.mismatches ? 'amber' : 'slate'}
        highlight={k.mismatches > 0}
        value={fmtNum(k.mismatches)}
        label="Rating mismatches"
        hint="View in explorer →"
        onClick={onMismatch}
      />
    </div>
  )
}

// Stars colour the bar: 1-2★ red, 3★ amber, 4-5★ green. The striped amber cap on a bar is its
// mismatches: comments whose words disagree with the stars (4-5★ but negative, 1-2★ but positive).
const MISMATCH = '#d97706'
const MISMATCH_STRIPES = `repeating-linear-gradient(45deg, ${MISMATCH} 0 2px, #fde68a 2px 4px)`
const ratingColor = (r) =>
  r == null ? '#cbd5e1' : SENTIMENT_STYLES[r <= 2 ? 'negative' : r === 3 ? 'mixed' : 'positive'].color

function RatingChart({ ratings }) {
  const rows = ratings.map((r) => ({ ...r, mismatches: r.mismatches ?? 0, agrees: r.count - (r.mismatches ?? 0) }))
  const total = rows.reduce((sum, r) => sum + r.mismatches, 0)
  return (
    <>
      <div className="h-52">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 20, right: 4, left: -16, bottom: 0 }}>
            <defs>
              <pattern id="mismatch-stripes" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                <rect width="6" height="6" fill="#fde68a" />
                <rect width="3" height="6" fill={MISMATCH} />
              </pattern>
            </defs>
            <CartesianGrid vertical={false} stroke="#f1f5f9" />
            <XAxis dataKey="label" tick={AXIS_TICK} tickLine={false} axisLine={false} />
            <YAxis allowDecimals={false} tick={AXIS_TICK} tickLine={false} axisLine={false} width={40} />
            <Tooltip cursor={{ fill: '#f8fafc' }} content={<RatingTooltip />} />
            <Bar dataKey="agrees" stackId="r" maxBarSize={48} isAnimationActive={false}>
              {rows.map((r) => (
                <Cell key={r.label} fill={ratingColor(r.rating)} radius={r.mismatches ? 0 : [6, 6, 0, 0]} />
              ))}
            </Bar>
            <Bar dataKey="mismatches" stackId="r" fill="url(#mismatch-stripes)" radius={[6, 6, 0, 0]} maxBarSize={48} isAnimationActive={false}>
              <LabelList dataKey="mismatches" content={MismatchLabel} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500">
        {[['1–2★', 1], ['3★', 3], ['4–5★', 5]].map(([label, r]) => (
          <span key={label} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: ratingColor(r) }} />
            {label}
          </span>
        ))}
        {total > 0 && (
          <span className="flex items-center gap-1.5 font-medium text-amber-700">
            <span className="size-2.5 rounded-sm" style={{ background: MISMATCH_STRIPES }} />
            {total} mismatch{total === 1 ? '' : 'es'}: the words disagree with the stars
          </span>
        )}
      </div>
    </>
  )
}

function MismatchLabel({ x, y, width, value }) {
  if (!value) return null
  return (
    <text x={x + width / 2} y={y - 6} textAnchor="middle" fontSize={11} fontWeight={600} fill="#b45309">
      ⚠ {value}
    </text>
  )
}

function RatingTooltip({ active, payload }) {
  const r = active && payload?.[0]?.payload
  if (!r) return null
  return (
    <div className="max-w-56 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-semibold text-slate-900">{r.label}</p>
      <p className="flex items-center gap-2 text-slate-600">
        <span className="size-2 rounded-full" style={{ background: ratingColor(r.rating) }} />
        Comments
        <span className="ml-auto pl-3 font-semibold tabular-nums text-slate-900">{r.count}</span>
      </p>
      {r.mismatches > 0 && (
        <p className="mt-1 text-amber-700">
          ⚠ {r.mismatches} mismatch{r.mismatches === 1 ? '' : 'es'}: rated {r.label} but the comment sounds{' '}
          {r.rating >= 4 ? 'negative' : 'positive'}
        </p>
      )}
    </div>
  )
}

function SentimentDonut({ data }) {
  const positive = data.find((d) => d.label === 'positive')
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <div className="relative size-44 shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="count"
              nameKey="label"
              innerRadius="68%"
              outerRadius="100%"
              paddingAngle={2}
              startAngle={90}
              endAngle={-270}
              stroke="none"
              isAnimationActive={false}
            >
              {data.map((d) => (
                <Cell key={d.label} fill={SENTIMENT_STYLES[d.label].color} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
          <div>
            <p className="text-2xl font-bold text-slate-900">{fmtPct(positive?.pct)}</p>
            <p className="text-xs text-slate-500">Positive</p>
          </div>
        </div>
      </div>
      <ul className="w-full space-y-3">
        {data.map((d) => (
          <li key={d.label} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex items-center gap-2 text-slate-700">
              <span className={`size-2.5 rounded-full ${SENTIMENT_STYLES[d.label].dot}`} />
              {SENTIMENT_STYLES[d.label].label}
            </span>
            <span className="tabular-nums text-slate-500">
              <span className="font-semibold text-slate-900">{fmtPct(d.pct)}</span> · {d.count}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function BreakdownList({ items, iconFor, active, onSelect }) {
  return (
    <ul className="-mx-2 space-y-0.5">
      {items.map((item) => {
        const Icon = iconFor?.(item.name)
        return (
          <li key={item.name}>
            <button
              onClick={() => onSelect(item.name)}
              className={`w-full rounded-lg px-2 py-2 text-left transition-colors ${active === item.name ? 'bg-brand-50' : 'hover:bg-slate-50'}`}
            >
              <div className="mb-1.5 flex items-center justify-between gap-2 text-sm">
                <span className="flex min-w-0 items-center gap-2 font-medium text-slate-700">
                  {Icon && <Icon className="size-4 shrink-0 text-slate-400" />}
                  <span className="truncate">{item.name}</span>
                </span>
                <span className="shrink-0 text-xs tabular-nums text-slate-500">
                  <span className="font-semibold text-slate-900">{fmtPct(item.pct)}</span> · {item.total}
                </span>
              </div>
              <SentimentBar positive={item.positive} mixed={item.mixed} negative={item.negative} />
            </button>
          </li>
        )
      })}
    </ul>
  )
}
