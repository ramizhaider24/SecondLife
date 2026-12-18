import { lazy, Suspense } from 'react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Loading, Wordmark } from './components/ui'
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

const PRIMARY = [['/analyze', 'Analyze'], ['/collect', 'Add prices'], ['/compare', 'Compare'], ['/rankings', 'Best value'], ['/builder', 'PC builder']]
const MORE = [['/upgrade', 'Upgrade'], ['/history', 'Prices'], ['/watchlist', 'Watchlist'], ['/portfolio', 'Portfolio'], ['/selling', 'Sell'], ['/settings', 'Settings']]

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `whitespace-nowrap border-b-2 px-0.5 py-4 text-sm transition-colors ${isActive ? 'border-brand-600 font-medium text-slate-900 dark:border-brand-500 dark:text-white' : 'border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'}`

export function App() {
  const { dataset, dark, setDark } = useSettings()
  const here = useLocation()
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3 focus:text-slate-900">Skip to content</a>
      {dataset === 'DEMO' && (
        <div role="status" className="bg-slate-900 px-4 py-1 text-center text-xs text-slate-100 dark:bg-slate-800">
          <strong className="mr-2 rounded-sm bg-brand-500 px-1.5 py-px text-[0.6875rem] font-bold uppercase tracking-wide text-slate-950">Demo data</strong>
          Prices are synthetic, not market data. <Link to="/settings" className="underline underline-offset-2">Change</Link>
        </div>
      )}
      <header className="site sticky top-0 z-30 border-b border-slate-200 bg-slate-50/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
        <nav aria-label="Main" className="mx-auto flex max-w-6xl items-center gap-x-4 px-4 md:gap-x-6">
          <Link to="/" className="py-3" aria-label="SecondLife home"><Wordmark /></Link>
          <div className="hidden flex-1 gap-x-5 md:flex">
            {PRIMARY.map(([to, label]) => <NavLink key={to} to={to} className={linkClass}>{label}</NavLink>)}
            <details key={here.pathname} className="group relative">
              <summary className="cursor-pointer list-none border-b-2 border-transparent px-0.5 py-4 text-sm text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white">More</summary>
              <ul className="absolute left-0 top-full z-40 min-w-40 rounded-lg border border-slate-200 bg-white py-1 shadow-md dark:border-slate-700 dark:bg-slate-900">
                {MORE.map(([to, label]) => (
                  <li key={to}><NavLink to={to} className={({ isActive }) => `block px-3 py-1.5 text-sm hover:bg-slate-100 dark:hover:bg-slate-800 ${isActive ? 'font-semibold' : ''}`}>{label}</NavLink></li>
                ))}
              </ul>
            </details>
          </div>
          <details key={`m-${here.pathname}`} className="relative ml-auto md:hidden">
            <summary className="cursor-pointer list-none rounded-md border border-slate-300 px-2.5 py-1 text-xs dark:border-slate-700">Menu</summary>
            <ul className="absolute right-0 top-full z-40 mt-1 min-w-44 rounded-lg border border-slate-200 bg-white py-1 shadow-md dark:border-slate-700 dark:bg-slate-900">
              {[...PRIMARY, ...MORE].map(([to, label]) => (
                <li key={to}><NavLink to={to} className={({ isActive }) => `block px-3 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800 ${isActive ? 'font-semibold' : ''}`}>{label}</NavLink></li>
              ))}
            </ul>
          </details>
          <button type="button" onClick={() => setDark(!dark)} className="rounded-md border border-slate-300 px-2.5 py-1 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800 md:ml-0">
            {dark ? 'Light mode' : 'Dark mode'}
          </button>
        </nav>
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <Suspense fallback={<Loading />}>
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
      <footer className="border-t border-slate-200 dark:border-slate-800">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-slate-500 dark:text-slate-400">
          <span>Runs on this computer. Nothing is sent anywhere. Specifications: Wikipedia, BuildCores OpenDB; sales: GCSurplus.</span>
          <span className="flex gap-4"><Link to="/operations" className="underline-offset-2 hover:underline">System status</Link><Link to="/settings" className="underline-offset-2 hover:underline">Data sources</Link></span>
        </div>
      </footer>
    </div>
  )
}
