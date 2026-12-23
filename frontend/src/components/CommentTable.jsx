import { ChevronLeft, ChevronRight } from 'lucide-react'
import { fmtDate } from '../lib/ui'
import Button from './Button'
import { MismatchBadge, SentimentPill, ThemePill } from './Pill'
import Stars from './Stars'

export default function CommentTable({ rows, emptyText = 'No comments match these filters.', footer }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/70 text-left text-xs font-semibold text-slate-500">
              <th className="w-32 px-4 py-3">Rating</th>
              <th className="px-4 py-3">Comment</th>
              <th className="w-44 px-4 py-3">Theme</th>
              <th className="w-48 px-4 py-3">Sentiment</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((r) => (
              <tr key={r.id} className={r.mismatch ? 'bg-amber-50/60' : 'hover:bg-slate-50/60'}>
                <td className={`border-l-2 px-4 py-3 align-top ${r.mismatch ? 'border-amber-400' : 'border-transparent'}`}>
                  <Stars rating={r.rating} />
                </td>
                <td className="px-4 py-3 align-top">
                  <p className="text-slate-800">{r.comment}</p>
                  <p className="mt-1 text-xs text-slate-400">
                    {r.id} · {fmtDate(r.date)} · {r.city} · {r.channel}
                  </p>
                </td>
                <td className="px-4 py-3 align-top">
                  <ThemePill theme={r.theme} />
                </td>
                <td className="px-4 py-3 align-top">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <SentimentPill sentiment={r.sentiment} />
                    {r.mismatch && <MismatchBadge />}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p className="px-4 py-12 text-center text-sm text-slate-500">{emptyText}</p>}
      {footer}
    </div>
  )
}

export function Pagination({ page, pageCount, onPage }) {
  if (pageCount <= 1) return null
  return (
    <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm">
      <span className="text-slate-500">
        Page {page} of {pageCount}
      </span>
      <div className="flex gap-2">
        <Button variant="secondary" icon={ChevronLeft} disabled={page <= 1} onClick={() => onPage(page - 1)}>
          Previous
        </Button>
        <Button variant="secondary" iconRight={ChevronRight} disabled={page >= pageCount} onClick={() => onPage(page + 1)}>
          Next
        </Button>
      </div>
    </div>
  )
}
