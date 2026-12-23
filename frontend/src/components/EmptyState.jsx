import { Inbox, LoaderCircle, Sparkles } from 'lucide-react'
import Button from './Button'
import PageHeader from './PageHeader'

export function EmptyState({ icon: Icon = Inbox, title, text, action }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-white px-6 py-16 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-brand-50 text-brand-600">
        <Icon className="size-6" />
      </span>
      <p className="mt-4 font-semibold text-slate-900">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-slate-500">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function Loading({ text = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center gap-2 py-20 text-sm text-slate-500">
      <LoaderCircle className="size-4 animate-spin text-brand-600" />
      {text}
    </div>
  )
}

/** Shown on analysis screens when the current file has not been analysed yet. */
export function NeedsAnalysis({ title, subtitle, navigate }) {
  return (
    <>
      <PageHeader title={title} subtitle={subtitle} />
      <EmptyState
        icon={Sparkles}
        title="No analysed data yet"
        text="Upload a CSV and run the AI analysis first. This screen fills in as soon as it finishes."
        action={<Button onClick={() => navigate('upload')}>Go to Upload & Analyse</Button>}
      />
    </>
  )
}
