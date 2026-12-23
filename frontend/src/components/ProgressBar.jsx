export default function ProgressBar({ value, tone = 'brand' }) {
  const v = Math.min(100, Math.max(0, value))
  return (
    <div
      className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
      role="progressbar"
      aria-valuenow={Math.round(v)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={`h-full rounded-full transition-[width] duration-300 ease-out ${tone === 'green' ? 'bg-emerald-500' : 'bg-brand-600'}`}
        style={{ width: `${v}%` }}
      />
    </div>
  )
}
