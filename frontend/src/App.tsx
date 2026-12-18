import { lazy, Suspense } from 'react'
import { Link, NavLink, Route, Routes } from 'react-router-dom'
import { useSettings } from './lib/settings'
import { Analyze } from './pages/Analyze'
import { Landing } from './pages/Landing'
import { ReportPage } from './pages/Report'
import { Inspect } from './pages/Inspect'

const Collect = lazy(() => import('./pages/Collect'))
const Compare = lazy(() => import('./pages/Compare'))
const Rankings = lazy(() => import('./pages/Rankings'))
const Upgrade = lazy(() => import('./pages/Upgrade'))
const Builder = lazy(() => import('./pages/Builder'))
const History = lazy(() => import('./pages/History'))
const Watchlist = lazy(() => import('./pages/Watchlist'))
const Portfolio = lazy(() => import('./pages/Portfolio'))
const Selling = lazy(() => import('./pages/Selling'))
const Operations = lazy(() => import('./pages/Operations'))
const Settings = lazy(() => import('./pages/Settings'))

const LINKS = [
  ['/analyze', 'Analyze'], ['/collect', 'Add prices'], ['/compare', 'Compare'], ['/rankings', 'Best value'], ['/upgrade', 'Upgrade'], ['/builder', 'PC builder'],
  ['/history', 'Prices'], ['/watchlist', 'Watchlist'], ['/portfolio', 'Portfolio'], ['/selling', 'Sell'],
  ['/operations', 'Monitoring'], ['/settings', 'Settings'],
]

export function App() {
  const { dataset, dark, setDark } = useSettings()
  return (
    <div className="min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:p-3">Skip to content</a>
      <nav aria-label="Main" className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <Link to="/" className="flex items-center gap-2 text-lg font-bold tracking-tight">
            <span aria-hidden="true" className="grid size-7 place-items-center rounded-lg bg-brand-700 text-sm text-white">✓</span>
            SecondLife
          </Link>
          <div className="order-last flex w-full gap-1 overflow-x-auto md:order-none md:w-auto md:flex-1 md:flex-wrap">
            {LINKS.map(([to, label]) => (
              <NavLink key={to} to={to} className={({ isActive }) =>
                `whitespace-nowrap rounded-lg px-2.5 py-1.5 text-sm ${isActive ? 'bg-brand-100 font-semibold text-brand-900 dark:bg-brand-900 dark:text-brand-100' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}>
                {label}
              </NavLink>
            ))}
          </div>
          <button type="button" onClick={() => setDark(!dark)} className="ml-auto rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700">
            {dark ? 'Light mode' : 'Dark mode'}
          </button>
        </div>
      </nav>
      {dataset === 'DEMO' && (
        <div role="status" className="bg-amber-200 px-4 py-1.5 text-center text-sm font-medium text-amber-950">
          Demo mode: prices are synthetic and are not real market data. <Link to="/settings" className="underline">Change</Link>
        </div>
      )}
      <main id="main" className="mx-auto max-w-6xl px-4 py-8">
        <Suspense fallback={<p role="status">Loading…</p>}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/analyze" element={<Analyze />} />
            <Route path="/reports/:id" element={<ReportPage />} />
            <Route path="/reports/:id/inspect" element={<Inspect />} />
            <Route path="/collect" element={<Collect />} />
            <Route path="/compare" element={<Compare />} />
            <Route path="/rankings" element={<Rankings />} />
            <Route path="/upgrade" element={<Upgrade />} />
            <Route path="/builder" element={<Builder />} />
            <Route path="/history" element={<History />} />
            <Route path="/watchlist" element={<Watchlist />} />
            <Route path="/portfolio" element={<Portfolio />} />
            <Route path="/selling" element={<Selling />} />
            <Route path="/operations" element={<Operations />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<p>Page not found. <Link to="/" className="underline">Go home</Link></p>} />
          </Routes>
        </Suspense>
      </main>
    </div>
  )
}
