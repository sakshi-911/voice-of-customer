import { useState } from 'react'
import { TriangleAlert } from 'lucide-react'
import { api } from '../api'
import CommentTable, { Pagination } from '../components/CommentTable'
import FilterBar, { SearchInput, Toggle } from '../components/FilterBar'
import PageHeader from '../components/PageHeader'
import { Loading, NeedsAnalysis } from '../components/EmptyState'
import { useApi } from '../lib/useApi'
import { ratingOptions, sentimentOptions } from '../lib/ui'

const TITLE = 'Comment Explorer'
const SUBTITLE = 'Explore individual feedback with powerful filters.'
const PAGE_SIZE = 20
const EMPTY = { sentiment: '', theme: '', city: '', channel: '', rating: '', month: '', mismatch: false }
const PARAM_KEYS = ['sentiment', 'theme', 'city', 'channel', 'rating', 'month']

export default function ExplorerPage({ overview, version, params, navigate }) {
  const [filters, setFilters] = useState(() => ({
    ...EMPTY,
    ...Object.fromEntries(PARAM_KEYS.filter((k) => params[k]).map((k) => [k, params[k]])),
    mismatch: params.mismatch === '1' || params.mismatch === 'true',
  }))
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)

  const options = useApi(() => api.getFilterOptions(), [version])
  const { data } = useApi(
    () => api.getComments({ ...filters, search }, { page, page_size: PAGE_SIZE }),
    [JSON.stringify(filters), search, page, version],
  )

  if (!overview.analysed) return <NeedsAnalysis title={TITLE} subtitle={SUBTITLE} navigate={navigate} />

  const update = (next) => {
    setFilters(next)
    setPage(1)
  }
  const opts = options.data
  const fields = opts
    ? [
        { key: 'sentiment', label: 'Sentiment', options: sentimentOptions },
        { key: 'theme', label: 'Theme', options: opts.themes },
        { key: 'city', label: 'City', options: opts.cities },
        { key: 'channel', label: 'Channel', options: opts.channels },
        { key: 'rating', label: 'Rating', options: ratingOptions },
        { key: 'month', label: 'Period', allLabel: 'All time', options: opts.months },
      ]
    : []

  const from = data?.count ? (data.page - 1) * data.page_size + 1 : 0
  const to = data ? Math.min(data.page * data.page_size, data.count) : 0

  return (
    <>
      <PageHeader title={TITLE} subtitle={SUBTITLE} />

      <div className="mb-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <SearchInput
          value={search}
          onChange={(v) => {
            setSearch(v)
            setPage(1)
          }}
          placeholder="Search comments, IDs, cities, themes…"
          className="lg:w-96"
        />
        <Toggle checked={filters.mismatch} onChange={(v) => update({ ...filters, mismatch: v })} label="Rating-sentiment mismatch only" />
      </div>

      <FilterBar
        fields={fields}
        values={filters}
        onChange={update}
        extraActive={Boolean(search)}
        onReset={() => {
          update(EMPTY)
          setSearch('')
        }}
      />

      {!data ? (
        <Loading />
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-sm">
            <p className="text-slate-500">
              Showing{' '}
              <span className="font-medium text-slate-800">
                {from}–{to}
              </span>{' '}
              of <span className="font-medium text-slate-800">{data.count}</span> comments
              {data.count !== data.analysed && <> (filtered from {data.analysed})</>}
            </p>
            <button
              onClick={() => update({ ...filters, mismatch: !filters.mismatch })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800 transition-colors hover:bg-amber-100"
            >
              <TriangleAlert className="size-3.5" />
              {data.mismatch_count} mismatch{data.mismatch_count === 1 ? '' : 'es'} · {filters.mismatch ? 'show all' : 'show only these'}
            </button>
          </div>
          <CommentTable
            rows={data.rows}
            footer={<Pagination page={data.page} pageCount={data.page_count} onPage={setPage} />}
          />
        </>
      )}
    </>
  )
}
