import {
  CircleHelp,
  CreditCard,
  Globe,
  Headphones,
  Mail,
  MessageSquare,
  PackageX,
  Phone,
  Play,
  Smartphone,
  Tag,
  Truck,
  UtensilsCrossed,
} from 'lucide-react'

export const BRAND = '#dc3a2b'
export const SENTIMENTS = ['positive', 'neutral', 'negative']

export const SENTIMENT_STYLES = {
  positive: { label: 'Positive', color: '#16a34a', pill: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  neutral: { label: 'Neutral', color: '#f59e0b', pill: 'bg-amber-50 text-amber-700', dot: 'bg-amber-400' },
  negative: { label: 'Negative', color: '#ef4444', pill: 'bg-red-50 text-red-600', dot: 'bg-red-500' },
  mixed: { label: 'Mixed', color: '#f59e0b', pill: 'bg-amber-50 text-amber-700', dot: 'bg-amber-400' },
}

export const sentimentOptions = SENTIMENTS.map((s) => ({ value: s, label: SENTIMENT_STYLES[s].label }))
export const ratingOptions = [5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} star${n > 1 ? 's' : ''}` }))

const THEME_ICON_RULES = [
  [/deliver|rider|eta|late/i, Truck],
  [/food|quality|taste|portion/i, UtensilsCrossed],
  [/accura|missing|wrong|order/i, PackageX],
  [/pay|refund|billing|charge/i, CreditCard],
  [/support|service|help/i, Headphones],
  [/app|website|login|tech/i, Smartphone],
  [/pric|fee|offer|coupon|discount/i, Tag],
]

/** Icon for a theme name; works for AI-discovered names too (keyword match). */
export function themeIcon(name = '') {
  if (name === 'Other') return CircleHelp
  return THEME_ICON_RULES.find(([re]) => re.test(name))?.[1] ?? Tag
}

export function channelIcon(name = '') {
  const n = name.toLowerCase()
  if (n.includes('mail')) return Mail
  if (n.includes('call') || n.includes('phone')) return Phone
  if (n.includes('in-app') || n.includes('in app') || n.includes('chat')) return MessageSquare
  if (n.includes('play')) return Play
  if (n.includes('app')) return Smartphone
  return Globe
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export const fmtNum = (n) => (n == null ? '—' : Number(n).toLocaleString('en-IN'))
export const fmtPct = (n) => (n == null ? '—' : `${n}%`)

export function fmtDate(value) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value || '')
  return m ? `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}` : value || '—'
}

export function fmtDateTime(iso) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export function fmtBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`
}
