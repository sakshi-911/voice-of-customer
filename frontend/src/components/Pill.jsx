import { TriangleAlert } from 'lucide-react'
import { SENTIMENT_STYLES } from '../lib/ui'

export function Pill({ className = '', children }) {
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium ${className}`}>
      {children}
    </span>
  )
}

export function SentimentPill({ sentiment }) {
  const s = SENTIMENT_STYLES[sentiment] ?? SENTIMENT_STYLES.mixed
  return <Pill className={s.pill}>{s.label}</Pill>
}

export function ThemePill({ theme }) {
  return <Pill className="bg-brand-50 text-brand-700">{theme}</Pill>
}

export function MismatchBadge() {
  return (
    <Pill className="bg-amber-100 text-amber-800">
      <TriangleAlert className="size-3" />
      Mismatch
    </Pill>
  )
}
