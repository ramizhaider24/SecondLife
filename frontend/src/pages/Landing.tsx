import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ProductSearch } from '../components/ProductSearch'
import { Badge, Button, ProductVisual } from '../components/ui'
import { api } from '../lib/api'
import { money } from '../lib/format'
import type { Report } from '../lib/types'

interface Summary { id: string; product: string; score: number | null; verdict: string; askingCad: number | null; dataset: string }

/** What a finished report looks like, from the newest real report on this computer, or a labelled sample. */
function Preview({ report }: { report: Report | undefined }) {
  const v = report?.valuation
  const rows: [string, string][] = report && v?.status === 'OK'
    ? [['Asking', money(report.askingCad)], ['Fair value', money(v.fairValueCad)], ['Pay at most', money(v.maxRecommendedCad)]]
    : [['Asking', '$420'], ['Fair value', '$384'], ['Pay at most', '$342']]
  return (
    <aside aria-label="Example report" className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-3 flex items-center justify-between">
        <span className="eyebrow">What you get</span>
        <Badge tone="warn">{report ? (report.listing.dataset === 'DEMO' ? 'Demo data' : 'Your latest report') : 'Sample, invented numbers'}</Badge>
      </div>
      <div className="flex items-center gap-4">
        <ProductVisual category={report?.product.category ?? 'GPU'} className="w-24 shrink-0" />
        <div className="min-w-0">
          <p className="truncate font-semibold">{report ? `${report.product.brand} ${report.product.model}` : 'NVIDIA GeForce RTX 3080 10 GB'}</p>
          <p className="text-sm text-slate-600 dark:text-slate-400">{report?.deal.verdict ?? 'Fair deal'}{report?.deal.score != null || !report ? ` · ${report?.deal.score ?? 66}/100` : ''}</p>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-200 pt-3 dark:border-slate-800">
        {rows.map(([k, val]) => <div key={k}><dt className="eyebrow">{k}</dt><dd className="num text-xl font-semibold">{val}</dd></div>)}
      </dl>
      <ul className="mt-3 space-y-1 border-t border-slate-200 pt-3 text-sm dark:border-slate-800">
        {(v?.adjustments.length ? v.adjustments.slice(0, 3).map((a) => [a.label, `${a.amountCad > 0 ? '+' : '−'}${money(Math.abs(a.amountCad))}`]) : [['Overall condition: like new', '+$27'], ['6 months warranty', '+$7'], ['Original box', '+$8']]).map(([k, val]) => (
          <li key={k} className="flex justify-between gap-3"><span className="text-slate-600 dark:text-slate-400">{k}</span><span className="num">{val}</span></li>
        ))}
      </ul>
      {report && <Link to={`/reports/${report.id}`} className="mt-3 inline-block text-sm underline underline-offset-2">Open this report</Link>}
    </aside>
  )
}

export function Landing() {
  const navigate = useNavigate()
  const [text, setText] = useState('')
  const [product, setProduct] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const reports = useQuery({ queryKey: ['reports'], queryFn: () => api<{ items: Summary[] }>('/reports?limit=6') })
  const latest = reports.data?.items[0]
  const preview = useQuery({ queryKey: ['report', latest?.id], enabled: !!latest, queryFn: () => api<Report>(`/reports/${latest!.id}`) })
  return (
    <div className="space-y-12">
      <section className="grid items-start gap-8 lg:grid-cols-[1.35fr_1fr] lg:gap-12">
        <div>
          <h1 className="max-w-xl text-3xl font-semibold tracking-tight sm:text-4xl">Is this used listing worth the asking price?</h1>
          <p className="mt-2 max-w-xl text-slate-600 dark:text-slate-400">Paste it below. You get a fair price from sales and listings you can inspect, what to check in person, and what to offer.</p>
          <form className="mt-5" onSubmit={(e) => { e.preventDefault(); if (text.trim()) navigate('/analyze', { state: { text } }) }}>
            <label htmlFor="paste" className="sr-only">Paste a listing</label>
            <textarea id="paste" className="input min-h-36 text-base" value={text} maxLength={20000} onChange={(e) => setText(e.target.value)}
              placeholder={'ASUS TUF RTX 3080 10GB, like new, 6 months warranty, original box. Asking $420.'} />
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button variant="accent" type="submit" disabled={!text.trim()}>Analyze listing</Button>
              <input ref={file} type="file" hidden accept="image/jpeg,image/png,image/webp" aria-label="Upload a screenshot"
                onChange={(e) => e.target.files?.[0] && navigate('/analyze', { state: { file: e.target.files[0] } })} />
              <Button variant="secondary" onClick={() => file.current?.click()}>Upload a screenshot</Button>
              <Link to="/analyze" className="text-sm underline underline-offset-2">Enter details by hand</Link>
            </div>
          </form>
          <div className="mt-6 border-t border-slate-200 pt-4 dark:border-slate-800">
            <p className="eyebrow mb-2">Or look up a product</p>
            <div className="max-w-md"><ProductSearch label="Product" value={product} onChange={(id) => { setProduct(id); if (id) navigate('/analyze', { state: { productId: id } }) }} /></div>
          </div>
        </div>
        <Preview report={preview.data} />
      </section>

      <section aria-labelledby="how" className="grid gap-x-12 gap-y-6 border-t border-slate-300 pt-6 dark:border-slate-700 lg:grid-cols-[1fr_2fr]">
        <h2 id="how" className="text-sm font-semibold">How the price is worked out</h2>
        <dl className="grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
          <div><dt className="font-medium">Evidence you can see</dt><dd className="text-slate-600 dark:text-slate-400">Sold and asking prices, with dates. Canadian government auction results through 2025 are included; most are historical, and the report says so. Add what you find on the Add prices page.</dd></div>
          <div><dt className="font-medium">Condition, adjusted line by line</dt><dd className="text-slate-600 dark:text-slate-400">Each change to the value is listed. Anything you have not checked lowers confidence instead of being assumed fine.</dd></div>
          <div><dt className="font-medium">No guess when data is thin</dt><dd className="text-slate-600 dark:text-slate-400">With fewer than three comparable prices you are told so, and no number is made up.</dd></div>
          <div><dt className="font-medium">Private</dt><dd className="text-slate-600 dark:text-slate-400">Everything runs on this computer. Listings can be exported or deleted in Settings.</dd></div>
        </dl>
      </section>

      {!!reports.data?.items.length && (
        <section aria-labelledby="recent">
          <h2 id="recent" className="mb-2 border-t border-slate-300 pt-3 text-sm font-semibold dark:border-slate-700">Recent reports</h2>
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
        </section>
      )}
    </div>
  )
}
