import { SENTIMENT_STYLES } from '../lib/ui'

export default function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg">
      {label != null && label !== '' && <p className="mb-1 font-semibold text-slate-900">{label}</p>}
      {payload.map((p, i) => {
        const style = SENTIMENT_STYLES[p.name]
        const color = style?.color ?? p.color ?? p.payload?.fill
        return (
          <p key={i} className="flex items-center gap-2 text-slate-600">
            <span className="size-2 rounded-full" style={{ background: color }} />
            {style?.label ?? p.name}
            <span className="ml-auto pl-3 font-semibold tabular-nums text-slate-900">{p.value}</span>
          </p>
        )
      })}
    </div>
  )
}
