const TONES = {
  brand: 'bg-brand-50 text-brand-600',
  green: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-500',
  red: 'bg-red-50 text-red-500',
  yellow: 'bg-yellow-50 text-yellow-500',
  slate: 'bg-slate-100 text-slate-500',
}

export default function StatCard({ icon: Icon, value, label, hint, tone = 'brand', onClick, highlight = false }) {
  const Comp = onClick ? 'button' : 'div'
  return (
    <Comp
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`flex w-full items-center gap-3 rounded-xl border p-3.5 text-left shadow-[0_1px_2px_rgba(15,23,42,0.04)] ${
        highlight ? 'border-amber-300 bg-amber-50/60 ring-1 ring-amber-200' : 'border-slate-200/80 bg-white'
      } ${
        onClick ? 'cursor-pointer transition hover:border-brand-200 hover:shadow-md' : ''
      }`}
    >
      <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${TONES[tone]}`}>
        <Icon className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-xl font-bold leading-tight tabular-nums text-slate-900">{value}</p>
        <p className="truncate text-xs font-medium text-slate-500">{label}</p>
        {hint && <p className="truncate text-[11px] text-slate-400">{hint}</p>}
      </div>
    </Comp>
  )
}
