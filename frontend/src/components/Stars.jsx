import { Star } from 'lucide-react'

export default function Stars({ rating, size = 'size-3.5' }) {
  if (rating == null) return <span className="text-xs text-slate-400">No rating</span>
  return (
    <span className="inline-flex items-center gap-0.5" title={`${rating} out of 5`} aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={`${size} ${i <= rating ? 'fill-amber-400 text-amber-400' : 'fill-slate-200 text-slate-200'}`} />
      ))}
    </span>
  )
}
