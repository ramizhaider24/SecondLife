import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Badge, Button, Card, ErrorNotice, Field, PageHeader, Stat } from '../components/ui'
import { api } from '../lib/api'
import { money } from '../lib/format'

interface Tco { label: string; lines: { label: string; amountCad: number; estimate: boolean }[]; netCostCad: number; worstCaseCad: number }

const FIELDS = { years: '3', hours: '3', kwh: '0.13', usedPrice: '400', usedWatts: '320', usedWarranty: '0', usedFailure: '0.1', newPrice: '800', newWatts: '250', newWarranty: '36', failure: '0.05' }

export default function Ownership() {
  const [v, setV] = useState(FIELDS)
  const n = (x: string) => Number(x)
  const bad = (x: string, min = 0) => x === '' || Number.isNaN(n(x)) || n(x) < min
  const invalid = bad(v.years, 0.1) || bad(v.hours) || bad(v.kwh) || bad(v.usedPrice) || bad(v.newPrice) || bad(v.usedWatts) || bad(v.newWatts)
  const run = useMutation({
    mutationFn: () => api<Tco[]>('/tco', { method: 'POST', json: {
      usage: { years: n(v.years), hoursPerDay: n(v.hours), pricePerKwh: n(v.kwh) },
      options: [
        { label: 'Used', priceCad: n(v.usedPrice), watts: n(v.usedWatts), warrantyMonths: n(v.usedWarranty), annualFailureProbability: n(v.usedFailure), repairCostCad: n(v.usedPrice), monthlyDepreciation: 0.015 },
        { label: 'New', priceCad: n(v.newPrice), watts: n(v.newWatts), warrantyMonths: n(v.newWarranty), annualFailureProbability: n(v.failure), repairCostCad: n(v.newPrice), monthlyDepreciation: 0.02 },
      ] } }),
  })
  const input = (key: keyof typeof v, label: string, hint?: string, min = 0) => (
    <Field label={label} hint={hint} error={bad(v[key], min) ? 'Enter a number' : undefined}>
      {(id) => <input id={id} className="input num" type="number" step="any" min={min} aria-invalid={bad(v[key], min)} value={v[key]} onChange={(e) => setV({ ...v, [key]: e.target.value })} />}
    </Field>
  )
  const results = run.data
  const best = results ? [...results].sort((a, b) => a.netCostCad - b.netCostCad)[0] : null
  const max = results ? Math.max(...results.map((r) => r.worstCaseCad)) : 1
  return (
    <>
      <PageHeader eyebrow="Used vs new" title="What will it really cost to own?" lead="Compare a used and a new option over the years you will keep it: purchase, electricity, expected failures and what you could sell it for. Failure chances are your assumptions, not measured rates." />
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); if (!invalid) run.mutate() }} className="grid gap-5 lg:grid-cols-[1.15fr_1fr]">
        <div className="space-y-5">
          <Card title="How you will use it" icon="bolt">
            <div className="grid gap-4 sm:grid-cols-3">{input('years', 'Years owned', undefined, 0.1)}{input('hours', 'Hours per day')}{input('kwh', 'Electricity ($/kWh)')}</div>
          </Card>
          <div className="grid gap-5 sm:grid-cols-2">
            <Card title="Used option" icon="tag">
              <div className="space-y-4">{input('usedPrice', 'Price (CAD)')}{input('usedWatts', 'Power draw (W)')}{input('usedWarranty', 'Warranty (months)')}{input('usedFailure', 'Yearly failure chance', 'Assumption, 0 to 1')}</div>
            </Card>
            <Card title="New option" icon="box">
              <div className="space-y-4">{input('newPrice', 'Price (CAD)')}{input('newWatts', 'Power draw (W)')}{input('newWarranty', 'Warranty (months)')}{input('failure', 'Yearly failure chance', 'Assumption, 0 to 1')}</div>
            </Card>
          </div>
          <Button type="submit" variant="accent" icon="scale" disabled={invalid || run.isPending}>{run.isPending ? 'Working it out…' : 'Compare cost of ownership'}</Button>
          <ErrorNotice error={run.error} />
        </div>
        <div>
          {!results ? (
            <Card className="h-full" flat>
              <p className="eyebrow">Result</p>
              <p className="mt-2 text-lg font-semibold tracking-tight">Your comparison appears here.</p>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Fill in a used and a new price for the same kind of product. A cheaper price often loses to higher power use or no warranty; this shows by how much.</p>
            </Card>
          ) : (
            <div className="space-y-4" aria-live="polite">
              {best && <div className="surface animate-rise border-brand-300 bg-brand-50/60 p-5 dark:border-brand-900 dark:bg-brand-900/20"><p className="eyebrow">Lower net cost over {v.years} years</p><p className="mt-1 text-2xl font-semibold tracking-tight">{best.label} <span className="num">{money(best.netCostCad)}</span></p></div>}
              {results.map((o) => (
                <Card key={o.label} title={o.label}>
                  <div className="mb-3 flex items-end justify-between gap-3">
                    <Stat label="Net cost" value={money(o.netCostCad)} />
                    <div className="text-right"><p className="eyebrow">If it fails and is replaced</p><p className="num text-lg font-semibold">{money(o.worstCaseCad)}</p></div>
                  </div>
                  <div className="mb-3 h-1.5 overflow-hidden rounded bg-slate-200 dark:bg-slate-800" aria-hidden="true"><div className="h-full bg-brand-600" style={{ width: `${(o.netCostCad / max) * 100}%` }} /></div>
                  <table className="spec-table">
                    <caption className="sr-only">{o.label} cost breakdown</caption>
                    <tbody>
                      {o.lines.map((l) => <tr key={l.label}><th scope="row">{l.label} {l.estimate ? <Badge>Estimate</Badge> : <Badge tone="good">Known</Badge>}</th><td className="num text-right">{money(l.amountCad)}</td></tr>)}
                    </tbody>
                  </table>
                </Card>
              ))}
            </div>
          )}
        </div>
      </form>
    </>
  )
}
