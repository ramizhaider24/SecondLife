import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ProductSearch } from '../components/ProductSearch'
import { Icon } from '../components/icons'
import { ProductTile } from '../components/Illustration'
import { Badge, Button } from '../components/ui'
import { api } from '../lib/api'
import { money } from '../lib/format'
import type { Report } from '../lib/types'

interface Summary { id: string; product: string; score: number | null; verdict: string; askingCad: number | null; dataset: string }

/** What a finished report looks like, from the newest real report on this computer, or a labelled sample. */
function Preview({ report }: { report: Report | undefined }) {
  const v = report?.valuation
  const real = report && v?.status === 'OK'
  const rows: [string, string][] = real
    ? [['Asking', money(report.askingCad)], ['Fair value', money(v.fairValueCad)], ['Pay at most', money(v.maxRecommendedCad)]]
    : [['Asking', '$420'], ['Fair value', '$384'], ['Pay at most', '$342']]
  const steps: [string, string][] = v?.adjustments.length ? v.adjustments.slice(0, 3).map((a) => [a.label.replace(/^Overall condition: /, 'Condition: ').replace(/_/g, ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase()), `${a.amountCad > 0 ? '+' : '−'}${money(Math.abs(a.amountCad))}`]) : [['Condition: like new', '+$27'], ['6 months warranty', '+$7'], ['Original box', '+$8']]
  return (
    <aside aria-label="Example report" className="surface animate-rise overflow-hidden shadow-lg lg:rotate-[0.6deg]">
      <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2 dark:border-slate-800 dark:bg-slate-800/40">
        <span className="eyebrow">What you get</span>
        <Badge tone="warn">{report ? (report.listing.dataset === 'DEMO' ? 'Demo data' : 'Your latest report') : 'Sample, invented numbers'}</Badge>
      </div>
      <div className="p-5">
        <div className="flex items-center gap-4">
          <ProductTile category={report?.product.category ?? 'GPU'} className="size-20 shrink-0" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-semibold tracking-tight">{report ? `${report.product.brand} ${report.product.model}` : 'NVIDIA GeForce RTX 3080 10 GB'}</p>
            <p className="text-sm text-slate-600 dark:text-slate-400">{report?.deal.verdict ?? 'Fair deal'}</p>
          </div>
          <div className="num text-right"><p className="text-3xl font-semibold leading-none">{report ? report.deal.score ?? '–' : 66}</p><p className="text-xs text-slate-500">of 100</p></div>
        </div>
        <dl className="mt-4 grid grid-cols-3 gap-3 rounded-xl bg-slate-100 p-3 dark:bg-slate-800/60">
          {rows.map(([k, val], i) => <div key={k}><dt className="eyebrow">{k}</dt><dd className={`num text-lg font-semibold ${i === 2 ? 'text-brand-700 dark:text-brand-300' : ''}`}>{val}</dd></div>)}
        </dl>
        <ul className="mt-3 space-y-1.5 text-sm">
          {steps.map(([k, val]) => <li key={k} className="flex justify-between gap-3"><span className="text-slate-600 dark:text-slate-400">{k}</span><span className="num font-medium text-good dark:text-[#7fd3a1]">{val}</span></li>)}
        </ul>
        {report && <Link to={`/reports/${report.id}`} className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline dark:text-brand-300">Open this report<Icon name="arrow" size={14} /></Link>}
      </div>
    </aside>
  )
}

const TOOLS = [
  ['compare', '/compare', 'Compare', 'Specs, speed and price side by side'],
  ['trend', '/rankings', 'Best value', 'Performance per dollar, used GPUs and CPUs'],
  ['wrench', '/builder', 'PC builder', 'Parts that fit together, within a budget'],
  ['scale', '/ownership', 'Used vs new', 'What each really costs to own'],
] as const

export function Landing() {
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [product, setProduct] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const reports = useQuery({ queryKey: ['reports'], queryFn: () => api<{ items: Summary[] }>('/reports?limit=6') })
  const latest = reports.data?.items[0]
  const preview = useQuery({ queryKey: ['report', latest?.id], enabled: !!latest, queryFn: () => api<Report>(`/reports/${latest!.id}`) })
  return (
    <div className="space-y-14 overflow-x-clip">
      <section className="relative grid items-center gap-10 lg:grid-cols-[1.25fr_1fr] lg:gap-14">
        <div aria-hidden="true" className="pointer-events-none absolute -left-24 -top-16 -z-10 h-72 w-[36rem] rounded-full bg-brand-100/50 blur-3xl dark:bg-brand-900/20" />
        <div>
          <p className="eyebrow mb-3">Used electronics, priced honestly</p>
          <h1 className="max-w-xl text-4xl font-semibold leading-[1.05] tracking-[-0.04em] sm:text-5xl">Is this listing worth <span className="text-brand-600 dark:text-brand-500">the asking price?</span></h1>
          <p className="mt-3 max-w-lg text-lg text-slate-600 dark:text-slate-400">Paste it. Get a fair price from sales you can inspect, what to check in person, and what to offer.</p>
          <form className="surface mt-6 p-3 focus-within:border-brand-500 focus-within:ring-4 focus-within:ring-brand-500/15" onSubmit={(e) => { e.preventDefault(); if (text.trim()) navigate('/analyze', { state: { text } }) }}>
            <label htmlFor="paste" className="sr-only">Paste a listing</label>
            <textarea id="paste" className="w-full resize-none bg-transparent p-2 text-base outline-none placeholder:text-slate-400" rows={4} value={text} maxLength={20000} onChange={(e) => setText(e.target.value)}
              placeholder={'ASUS TUF RTX 3080 10GB, like new, 6 months warranty, original box. Asking $420.'} />
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
              <input ref={file} type="file" hidden accept="image/jpeg,image/png,image/webp" aria-label="Upload a screenshot"
                onChange={(e) => e.target.files?.[0] && navigate('/analyze', { state: { file: e.target.files[0] } })} />
              <Button variant="secondary" icon="camera" onClick={() => file.current?.click()}>Upload a screenshot</Button>
              <Link to="/analyze" className="inline-flex min-h-10 items-center px-2 text-sm text-slate-600 underline-offset-2 hover:underline dark:text-slate-400">Enter by hand</Link>
              <Button variant="accent" type="submit" icon="arrow" className="ml-auto" disabled={!text.trim()}>Analyze listing</Button>
            </div>
          </form>
          <div className="mt-5 max-w-md">
            <ProductSearch label="Or look up a product" placeholder="Search a model, e.g. RTX 3070 or Ryzen 5600" value={product} onChange={(id) => { setProduct(id); if (id) navigate('/analyze', { state: { productId: id } }) }} />
          </div>
        </div>
        <Preview report={preview.data} />
      </section>

      <section aria-label="Tools">
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {TOOLS.map(([icon, to, title, text]) => (
            <li key={to}><Link to={to} className="surface lift group flex h-full items-start gap-3 p-4">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-brand-100 transition-colors group-hover:bg-brand-600 group-hover:text-white dark:bg-brand-900/40 dark:text-brand-300 dark:ring-brand-900"><Icon name={icon} size={18} /></span>
              <span><span className="block font-semibold tracking-tight">{title}</span><span className="block text-sm text-slate-600 dark:text-slate-400">{text}</span></span>
            </Link></li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="how" className="grid gap-8 lg:grid-cols-[1fr_2fr]">
        <div><h2 id="how" className="text-2xl font-semibold tracking-tight">How the price is worked out</h2><p className="mt-2 text-sm text-slate-600 dark:text-slate-400">No black box: every dollar can be traced to a price you can see.</p></div>
        <ol className="grid gap-x-8 gap-y-5 text-sm sm:grid-cols-2">
          {[['Evidence you can see', 'Sold and asking prices, with dates. Canadian government auction results through 2025 are included; most are historical, and the report says so.'], ['Condition, adjusted line by line', 'Each change to the value is listed. Anything you have not checked lowers confidence instead of being assumed fine.'], ['No guess when data is thin', 'With fewer than three comparable prices you are told so, and no number is made up.'], ['Private by design', 'Everything runs on this computer. Export or erase it in Settings.']].map(([t, d], i) => (
            <li key={t} className="flex gap-3"><span className="num grid size-7 shrink-0 place-items-center rounded-full bg-slate-900 text-xs font-semibold text-white dark:bg-slate-100 dark:text-slate-900">{i + 1}</span><div><p className="font-semibold">{t}</p><p className="text-slate-600 dark:text-slate-400">{d}</p></div></li>
          ))}
        </ol>
      </section>

      {!!reports.data?.items.length && (
        <section aria-labelledby="recent">
          <h2 id="recent" className="mb-3 text-xl font-semibold tracking-tight">Recent reports</h2>
          <div className="surface overflow-x-auto">
            <table className="spec-table">
              <thead><tr><th scope="col">Product</th><th scope="col">Verdict</th><th scope="col" className="text-right">Asking</th><th scope="col" className="text-right">Score</th></tr></thead>
              <tbody>
                {reports.data.items.map((r) => (
                  <tr key={r.id}>
                    <th scope="row"><Link to={`/reports/${r.id}`} className="font-medium text-slate-900 underline-offset-2 hover:underline dark:text-slate-100">{r.product}</Link>{r.dataset === 'DEMO' && <> <Badge tone="warn">Demo</Badge></>}</th>
                    <td>{r.verdict}</td><td className="num text-right">{money(r.askingCad)}</td><td className="num text-right">{r.score == null ? '–' : r.score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
