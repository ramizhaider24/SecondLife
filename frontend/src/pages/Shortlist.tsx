import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { emptyCondition } from '../components/ConditionForm'
import { Badge, Button, Card, Empty, PageHeader } from '../components/ui'
import { api, waitForJob } from '../lib/api'
import { money } from '../lib/format'
import { useSettings } from '../lib/settings'
import type { Match, Parsed, Report } from '../lib/types'

interface Row { text: string; status: 'ok' | 'unclear' | 'no-price' | 'failed'; note?: string; report?: Report }

/** Listings are separated by a blank line or a line of dashes. */
export const splitListings = (raw: string) => raw.split(/\n\s*\n|\n-{3,}\n/).map((s) => s.trim()).filter((s) => s.length > 10).slice(0, 8)

const verdictRank = (r: Row) => (r.report ? (r.report.askingCad != null && r.report.valuation.maxRecommendedCad != null ? r.report.askingCad - r.report.valuation.maxRecommendedCad : 1e9) : 2e9)

export default function Shortlist() {
  const { dataset } = useSettings()
  const [raw, setRaw] = useState('')
  const listings = splitListings(raw)
  const run = useMutation({
    mutationFn: async () => {
      const rows: Row[] = []
      for (const text of listings) {
        try {
          const { extracted, matches } = await api<{ extracted: Parsed; matches: Match[] }>('/listings/parse', { method: 'POST', json: { title: null, text } })
          const best = matches[0]
          if (!best || best.confidence < 0.75) { rows.push({ text, status: 'unclear', note: 'Could not identify the product with confidence. Analyze it on its own to pick the model.' }); continue }
          if (extracted.price == null) { rows.push({ text, status: 'no-price', note: 'No asking price found in the text.' }); continue }
          const accepted = await api<{ jobId: string; reportId: string }>('/analyses', {
            method: 'POST', headers: { 'Idempotency-Key': crypto.randomUUID() },
            json: { productId: best.productId, title: null, description: text, askingPrice: extracted.price, currency: extracted.currency, url: null, source: 'manual', region: null, dataset,
              condition: { ...emptyCondition, grade: extracted.grade, warrantyMonths: extracted.warrantyMonths, accessories: extracted.accessories.filter((a) => a === 'original box'), batteryHealthPct: extracted.batteryHealthPct, findings: extracted.findings },
              workload: 'GAMING', budgetCad: null, imageIds: [] },
          })
          await waitForJob(accepted.jobId)
          rows.push({ text, status: 'ok', report: await api<Report>(`/reports/${accepted.reportId}`) })
        } catch (e) {
          rows.push({ text, status: 'failed', note: e instanceof Error ? e.message : 'Failed' })
        }
      }
      return rows.sort((a, b) => verdictRank(a) - verdictRank(b))
    },
  })
  const rows = run.data ?? []
  return (
    <>
      <PageHeader eyebrow="Shortlist" title="Compare several listings" lead="Paste up to eight listings you are considering, separated by a blank line. They are ranked by how far each asking price is from the most you should pay. Everything runs on this computer; nothing is fetched from any marketplace." />
      <form className="surface p-4" onSubmit={(e) => { e.preventDefault(); run.mutate() }}>
        <label htmlFor="shortlist" className="sr-only">Listings</label>
        <textarea id="shortlist" className="input min-h-48" value={raw} onChange={(e) => setRaw(e.target.value)} placeholder={'ASUS TUF RTX 3080 10GB, like new, 6 months warranty. $420\n\nMSI RTX 3070 8GB, good condition, no box. $310\n\nRX 6800 XT 16GB, used, works great. $380'} />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button type="submit" variant="accent" icon="scale" disabled={listings.length === 0 || run.isPending}>{run.isPending ? 'Analyzing…' : `Rank ${listings.length || ''} listing${listings.length === 1 ? '' : 's'}`}</Button>
          <span className="text-sm text-slate-500">{listings.length} found{listings.length === 8 ? ' (limit)' : ''}</span>
        </div>
      </form>
      <div className="mt-6" aria-live="polite">
        {run.isSuccess && rows.length === 0 && <Empty title="No listings found">Separate listings with a blank line.</Empty>}
        {rows.length > 0 && (
          <Card flat className="p-0 sm:p-0">
            <div className="overflow-x-auto px-4">
              <table className="spec-table">
                <caption className="sr-only">Listings ranked by asking price against the most you should pay</caption>
                <thead><tr><th scope="col" className="w-8">#</th><th scope="col">Listing</th><th scope="col" className="text-right">Asking</th><th scope="col" className="text-right">Pay at most</th><th scope="col" className="text-right">Score</th><th scope="col">Verdict</th></tr></thead>
                <tbody>
                  {rows.map((r, i) => r.report ? (
                    <tr key={i}>
                      <td className="num text-slate-500">{i + 1}</td>
                      <th scope="row"><Link className="font-medium text-slate-900 hover:underline dark:text-slate-100" to={`/reports/${r.report.id}`}>{r.report.product.brand} {r.report.product.model}</Link>{r.report.listing.dataset === 'DEMO' && <> <Badge tone="warn">Demo</Badge></>}</th>
                      <td className="num text-right">{money(r.report.askingCad)}</td>
                      <td className="num text-right">{r.report.valuation.status === 'OK' ? money(r.report.valuation.maxRecommendedCad) : 'no data'}</td>
                      <td className="num text-right">{r.report.deal.score ?? '–'}</td>
                      <td>{r.report.deal.verdict}</td>
                    </tr>
                  ) : (
                    <tr key={i}><td className="num text-slate-500">{i + 1}</td><th scope="row" className="font-normal"><span className="line-clamp-1">{r.text}</span></th><td colSpan={4} className="text-sm text-slate-600 dark:text-slate-400">{r.note}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="border-t border-slate-200 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800">Condition is read from each listing's text only. Open a report to inspect and refine it: unverified checks lower the maximum price.</p>
          </Card>
        )}
      </div>
    </>
  )
}
