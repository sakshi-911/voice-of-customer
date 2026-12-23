import { ChevronDown, RotateCcw, Search } from 'lucide-react'

const toOption = (o) => (typeof o === 'object' ? o : { value: String(o), label: String(o) })

export function Select({ label, value, options = [], onChange, allLabel = 'All' }) {
  return (
    <label className="relative block">
      <span className="sr-only">{label}</span>
      <select
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        className={`h-9 w-full appearance-none truncate rounded-lg border bg-white pl-3 pr-8 text-sm transition focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100 ${
          value ? 'border-brand-300 font-medium text-slate-900' : 'border-slate-200 text-slate-600'
        }`}
      >
        <option value="">
          {label}: {allLabel}
        </option>
        {options.map(toOption).map((o) => (
          <option key={o.value} value={o.value}>
            {label}: {o.label}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
    </label>
  )
}

export function SearchInput({ value, onChange, placeholder = 'Search…', className = '' }) {
  return (
    <label className={`relative block ${className}`}>
      <span className="sr-only">Search</span>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 text-sm text-slate-800 placeholder:text-slate-400 focus:border-brand-400 focus:outline-none focus:ring-2 focus:ring-brand-100"
      />
    </label>
  )
}

export function Toggle({ checked, onChange, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="inline-flex select-none items-center gap-2 text-sm font-medium text-slate-700"
    >
      <span className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${checked ? 'bg-brand-600' : 'bg-slate-200'}`}>
        <span className={`inline-block size-4 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-4.5' : 'translate-x-0.5'}`} />
      </span>
      {label}
    </button>
  )
}

/** Row of dropdown filters plus Reset. `values` holds every filter, including non-dropdown ones. */
export default function FilterBar({ fields, values, onChange, onReset, extraActive = false }) {
  const hasActive = extraActive || Object.values(values).some((v) => v !== '' && v !== false && v != null)
  return (
    <div className="mb-5 flex flex-wrap items-center gap-2">
      {fields.map((f) => (
        <div key={f.key} className="w-[calc(50%-0.25rem)] sm:w-44">
          <Select
            label={f.label}
            value={values[f.key]}
            options={f.options}
            allLabel={f.allLabel}
            onChange={(v) => onChange({ ...values, [f.key]: v })}
          />
        </div>
      ))}
      <button
        type="button"
        onClick={onReset}
        disabled={!hasActive}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-brand-600 transition hover:bg-brand-50 disabled:pointer-events-none disabled:text-slate-300"
      >
        <RotateCcw className="size-3.5" />
        Reset
      </button>
    </div>
  )
}
