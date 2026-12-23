import { Activity, CloudUpload, Database, FileText, LayoutDashboard, MessagesSquare, Tags, X } from 'lucide-react'
import { apiMode } from '../api'

export const NAV_ITEMS = [
  { id: 'upload', label: 'Upload & Analyse', icon: CloudUpload },
  { id: 'dashboard', label: 'Insights Dashboard', icon: LayoutDashboard },
  { id: 'themes', label: 'Themes', icon: Tags },
  { id: 'explorer', label: 'Comment Explorer', icon: MessagesSquare },
  { id: 'summary', label: 'Executive Summary', icon: FileText },
]

export function Logo() {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-9 place-items-center rounded-xl bg-brand-600 text-white shadow-sm shadow-brand-600/30">
        <Activity className="size-5" strokeWidth={2.5} />
      </span>
      <div className="leading-tight">
        <p className="text-[15px] font-bold tracking-tight text-slate-900">Voice of Customers</p>
        <p className="text-[11px] font-medium text-slate-400">Feedback analytics</p>
      </div>
    </div>
  )
}

function SidebarContent({ current, onNavigate, overview, onClose }) {
  const file = overview?.file
  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden p-4">
      <div className="flex items-center justify-between px-1 py-1">
        <Logo />
        {onClose && (
          <button onClick={onClose} className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100" aria-label="Close menu">
            <X className="size-5" />
          </button>
        )}
      </div>

      <nav className="mt-8 space-y-1">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = current === id
          return (
            <button
              key={id}
              onClick={() => onNavigate(id)}
              aria-current={active ? 'page' : undefined}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                active ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
              }`}
            >
              <Icon className={`size-[18px] ${active ? 'text-brand-600' : 'text-slate-400'}`} />
              {label}
            </button>
          )
        })}
      </nav>

      <div className="flex-1" />

      {file && (
        <div className="relative z-10 mb-16 rounded-xl border border-slate-200 bg-white/90 p-3 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 font-medium text-slate-700">
              <Database className="size-3.5 text-brand-600" />
              Current dataset
            </span>
            {apiMode !== 'live' && <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">{apiMode === 'mock' ? 'Mock API' : 'Screens 1–2 live'}</span>}
          </div>
          <p className="mt-1.5 truncate text-slate-600" title={file.name}>
            {file.name}
          </p>
          <p className="mt-0.5 text-slate-400">
            {overview.analysed ? `${overview.info.analysable_comments} comments analysed` : 'Not analysed yet'}
          </p>
        </div>
      )}

      <svg
        className="pointer-events-none absolute inset-x-0 bottom-0 h-24 w-full"
        viewBox="0 0 256 96"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M0 44 C 64 16, 128 76, 256 32 L256 96 L0 96 Z" fill="#fff4f2" />
        <path d="M0 70 C 80 48, 160 96, 256 62 L256 96 L0 96 Z" fill="#ffe5e1" />
      </svg>
    </div>
  )
}

export default function Sidebar({ current, onNavigate, overview, open, onClose }) {
  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-slate-200/80 bg-white lg:flex">
        <SidebarContent current={current} onNavigate={onNavigate} overview={overview} />
      </aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/30" onClick={onClose} />
          <aside className="relative flex h-full w-64 bg-white shadow-xl">
            <SidebarContent current={current} onNavigate={onNavigate} overview={overview} onClose={onClose} />
          </aside>
        </div>
      )}
    </>
  )
}
