import { Dialog, DropdownMenu } from 'radix-ui'
import { lazy, Suspense, useState } from 'react'
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { Icon } from './components/icons'
import { Loading, Wordmark } from './components/ui'
import { useSettings } from './lib/settings'
import { Analyze } from './pages/Analyze'
import { Landing } from './pages/Landing'
import { ReportPage } from './pages/Report'
import { Inspect } from './pages/Inspect'

const Collect = lazy(() => import('./pages/Collect'))
const Compare = lazy(() => import('./pages/Compare'))
const Shortlist = lazy(() => import('./pages/Shortlist'))
const Ownership = lazy(() => import('./pages/Ownership'))
const Rankings = lazy(() => import('./pages/Rankings'))
const Upgrade = lazy(() => import('./pages/Upgrade'))
const Builder = lazy(() => import('./pages/Builder'))
const History = lazy(() => import('./pages/History'))
const Watchlist = lazy(() => import('./pages/Watchlist'))
const Portfolio = lazy(() => import('./pages/Portfolio'))
const Selling = lazy(() => import('./pages/Selling'))
const Operations = lazy(() => import('./pages/Operations'))
const Settings = lazy(() => import('./pages/Settings'))

const PRIMARY: [string, string][] = [['/analyze', 'Analyze'], ['/compare', 'Compare'], ['/rankings', 'Best value'], ['/builder', 'PC builder'], ['/ownership', 'Used vs new']]
const MORE: [string, string][] = [['/shortlist', 'Compare listings'], ['/collect', 'Add prices'], ['/upgrade', 'Upgrade advisor'], ['/history', 'Price history'], ['/watchlist', 'Watchlist'], ['/portfolio', 'Portfolio'], ['/selling', 'Selling advisor'], ['/settings', 'Settings and data']]

const linkClass = ({ isActive }: { isActive: boolean }) =>
  `whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${isActive ? 'bg-white text-slate-900 shadow-sm ring-1 ring-slate-200 dark:bg-slate-800 dark:text-white dark:ring-slate-700' : 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-white'}`

function ThemeToggle() {
  const { dark, setDark } = useSettings()
  return (
    <button type="button" onClick={() => setDark(!dark)} aria-label={dark ? 'Light mode' : 'Dark mode'} title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="grid size-9 place-items-center rounded-lg border border-slate-300 bg-white text-slate-700 shadow-sm transition-colors hover:border-slate-400 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:text-white">
      <Icon name={dark ? 'sun' : 'moon'} size={17} />
    </button>
  )
}

export function App() {
  const { dataset } = useSettings()
  const here = useLocation()
  const [sheet, setSheet] = useState(false)
  const moreActive = MORE.some(([to]) => here.pathname.startsWith(to))
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:rounded-md focus:bg-white focus:p-3 focus:text-slate-900">Skip to content</a>
      {dataset === 'DEMO' && (
        <div role="status" className="bg-slate-900 px-4 py-1.5 text-center text-xs text-slate-100 dark:bg-slate-800">
          <strong className="mr-2 rounded bg-brand-500 px-1.5 py-0.5 text-[0.6875rem] font-bold uppercase tracking-wide text-slate-950">Demo data</strong>
          Prices are synthetic, not market data. <Link to="/settings" className="underline underline-offset-2">Change</Link>
        </div>
      )}
      <header className="site sticky top-0 z-30 border-b border-slate-200/80 bg-slate-50/85 shadow-[0_1px_0_rgb(255_255_255/0.6)_inset] backdrop-blur-md dark:border-slate-800 dark:bg-slate-950/85 dark:shadow-none">
        <nav aria-label="Main" className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 xl:max-w-7xl">
          <Link to="/" aria-label="SecondLife home" className="mr-3 rounded-lg"><Wordmark /></Link>
          <div className="hidden items-center gap-1 lg:flex">
            {PRIMARY.map(([to, label]) => <NavLink key={to} to={to} className={linkClass}>{label}</NavLink>)}
            <DropdownMenu.Root>
              <DropdownMenu.Trigger className={`inline-flex items-center gap-1 ${linkClass({ isActive: moreActive })} data-[state=open]:bg-slate-200/60 dark:data-[state=open]:bg-slate-800`}>More<Icon name="chevron" size={14} /></DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content align="start" sideOffset={8} className="surface z-50 min-w-52 animate-pop p-1.5 shadow-lg">
                  {MORE.map(([to, label]) => (
                    <DropdownMenu.Item key={to} asChild>
                      <Link to={to} className="flex cursor-pointer items-center justify-between rounded-md px-3 py-2 text-sm outline-none data-[highlighted]:bg-brand-50 dark:data-[highlighted]:bg-slate-800">{label}{here.pathname.startsWith(to) && <Icon name="check" size={14} />}</Link>
                    </DropdownMenu.Item>
                  ))}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Link to="/analyze" className="hidden items-center gap-1.5 rounded-lg bg-brand-600 px-3.5 py-2 text-sm font-medium text-white shadow-[0_1px_0_rgb(255_255_255/0.18)_inset,0_1px_2px_rgb(92_38_16/0.4)] transition-colors hover:bg-brand-700 sm:inline-flex dark:bg-brand-500 dark:text-slate-950 dark:hover:bg-brand-300">
              <Icon name="plus" size={15} />New analysis
            </Link>
            <ThemeToggle />
            <Dialog.Root open={sheet} onOpenChange={setSheet}>
              <Dialog.Trigger aria-label="Menu" className="grid size-9 place-items-center rounded-lg border border-slate-300 bg-white text-slate-700 shadow-sm lg:hidden dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"><Icon name="menu" size={18} /></Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[2px] data-[state=open]:animate-rise" />
                <Dialog.Content aria-describedby={undefined} className="fixed inset-y-0 right-0 z-50 flex w-[min(20rem,88vw)] flex-col bg-white p-5 shadow-lg data-[state=open]:animate-rise dark:bg-slate-900">
                  <div className="mb-4 flex items-center justify-between">
                    <Dialog.Title className="text-xs font-semibold uppercase tracking-widest text-slate-500">Menu</Dialog.Title>
                    <Dialog.Close aria-label="Close menu" className="grid size-9 place-items-center rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"><Icon name="x" size={18} /></Dialog.Close>
                  </div>
                  <ul className="-mx-1 flex-1 space-y-0.5 overflow-auto">
                    {[...PRIMARY, ...MORE].map(([to, label]) => (
                      <li key={to}><NavLink to={to} onClick={() => setSheet(false)} className={({ isActive }) => `block rounded-lg px-3 py-3 text-base ${isActive ? 'bg-brand-50 font-semibold text-brand-900 dark:bg-slate-800 dark:text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'}`}>{label}</NavLink></li>
                    ))}
                  </ul>
                  <Link to="/operations" onClick={() => setSheet(false)} className="mt-3 border-t border-slate-200 pt-3 text-sm text-slate-500 dark:border-slate-800">System status</Link>
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
          </div>
        </nav>
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 xl:max-w-7xl">
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/" element={<Landing />} />
            <Route path="/analyze" element={<Analyze />} />
            <Route path="/reports/:id" element={<ReportPage />} />
            <Route path="/reports/:id/inspect" element={<Inspect />} />
            <Route path="/collect" element={<Collect />} />
            <Route path="/compare" element={<Compare />} />
            <Route path="/rankings" element={<Rankings />} />
            <Route path="/ownership" element={<Ownership />} />
            <Route path="/shortlist" element={<Shortlist />} />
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
      <footer className="border-t border-slate-200 bg-white/60 dark:border-slate-800 dark:bg-slate-900/40">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-xs text-slate-500 xl:max-w-7xl dark:text-slate-400">
          <div className="max-w-md space-y-1"><Wordmark /><p>Runs on this computer; nothing is sent anywhere. Specifications: Wikipedia. Sales: GCSurplus. Demo parts are invented.</p></div>
          <span className="flex gap-5"><Link to="/operations" className="underline-offset-2 hover:underline">System status</Link><Link to="/settings" className="underline-offset-2 hover:underline">Data sources</Link></span>
        </div>
      </footer>
    </div>
  )
}
