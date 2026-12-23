import { SENTIMENT_STYLES, SENTIMENTS } from '../lib/ui'

/** Thin stacked bar: green / amber / red share of a group's comments. */
export default function SentimentBar({ positive = 0, neutral = 0, negative = 0, className = 'h-1.5' }) {
  const total = positive + neutral + negative
  const width = (n) => `${total ? (n / total) * 100 : 0}%`
  return (
    <div
      className={`flex w-full overflow-hidden rounded-full bg-slate-100 ${className}`}
      title={`Positive ${positive} · Neutral ${neutral} · Negative ${negative}`}
    >
      <div className="bg-emerald-500" style={{ width: width(positive) }} />
      <div className="bg-amber-400" style={{ width: width(neutral) }} />
      <div className="bg-red-500" style={{ width: width(negative) }} />
    </div>
  )
}

export function SentimentLegend() {
  return (
    <div className="flex items-center gap-3 text-xs text-slate-500">
      {SENTIMENTS.map((s) => (
        <span key={s} className="flex items-center gap-1.5">
          <span className={`size-2 rounded-full ${SENTIMENT_STYLES[s].dot}`} />
          {SENTIMENT_STYLES[s].label}
        </span>
      ))}
    </div>
  )
}
