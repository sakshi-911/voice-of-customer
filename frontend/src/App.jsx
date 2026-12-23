import { useCallback, useEffect, useState } from 'react'
import { Menu } from 'lucide-react'
import { api } from './api'
import Sidebar, { Logo } from './components/Sidebar'
import { Loading } from './components/EmptyState'
import UploadPage from './pages/UploadPage'
import DashboardPage from './pages/DashboardPage'
import ThemesPage from './pages/ThemesPage'
import ExplorerPage from './pages/ExplorerPage'
import SummaryPage from './pages/SummaryPage'

const PAGES = {
  upload: UploadPage,
  dashboard: DashboardPage,
  themes: ThemesPage,
  explorer: ExplorerPage,
  summary: SummaryPage,
}

// Tiny hash router: #/explorer?theme=Delivery  -> { page: 'explorer', params: { theme: 'Delivery' } }
function readHash() {
  const [name = '', query = ''] = window.location.hash.replace(/^#\/?/, '').split('?')
  return { page: PAGES[name] ? name : 'upload', params: Object.fromEntries(new URLSearchParams(query)) }
}

export default function App() {
  const [route, setRoute] = useState(readHash)
  const [overview, setOverview] = useState(null)
  const [version, setVersion] = useState(0) // bumps when data changes, so pages reload
  const [menuOpen, setMenuOpen] = useState(false)

  useEffect(() => {
    const onHash = () => {
      setRoute(readHash())
      setMenuOpen(false)
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  const refresh = useCallback(async () => {
    const data = await api.getStatus()
    setOverview(data)
    setVersion((v) => v + 1)
    return data
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const navigate = useCallback((page, params = {}) => {
    const query = new URLSearchParams(
      Object.entries(params).filter(([, v]) => v !== '' && v != null && v !== false),
    ).toString()
    window.location.hash = `/${page}${query ? `?${query}` : ''}`
  }, [])

  const Page = PAGES[route.page]
  const pageKey = `${route.page}?${new URLSearchParams(route.params)}`

  return (
    <div className="min-h-screen bg-slate-50/40">
      <Sidebar
        current={route.page}
        onNavigate={(page) => navigate(page)}
        overview={overview}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
      />
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 py-3 backdrop-blur lg:hidden">
          <Logo />
          <button onClick={() => setMenuOpen(true)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100" aria-label="Open menu">
            <Menu className="size-5" />
          </button>
        </header>
        <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {overview ? (
            <Page
              key={pageKey}
              overview={overview}
              version={version}
              params={route.params}
              navigate={navigate}
              onDataChanged={refresh}
            />
          ) : (
            <Loading />
          )}
        </main>
      </div>
    </div>
  )
}
