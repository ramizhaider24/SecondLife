import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Dialog } from 'radix-ui'
import { useState, type FormEvent } from 'react'
import { Button, Card, ErrorNotice, Field, Notice, PageHeader } from '../components/ui'
import { api } from '../lib/api'
import { money } from '../lib/format'
import { useSettings } from '../lib/settings'

interface Sources {
  registry: { name: string; url: string; license: string; access: string; refresh: string; fields: string; limitations: string; freshness: string }[]
  catalogQuality: { products: number; byCategoryBrand: Record<string, number> }
  fx: { date: string; source: string }
}
interface Tco { label: string; lines: { label: string; amountCad: number; estimate: boolean }[]; netCostCad: number; worstCaseCad: number }

function UsedVersusNew() {
  const [v, setV] = useState({ years: '3', hours: '3', kwh: '0.13', usedPrice: '400', usedWatts: '320', usedWarranty: '0', newPrice: '800', newWatts: '250', newWarranty: '36', failure: '0.05', usedFailure: '0.1' })
  const n = (x: string) => Number(x)
  const run = useMutation({
    mutationFn: () => api<Tco[]>('/tco', { method: 'POST', json: {
      usage: { years: n(v.years), hoursPerDay: n(v.hours), pricePerKwh: n(v.kwh) },
      options: [
        { label: 'Used', priceCad: n(v.usedPrice), watts: n(v.usedWatts), warrantyMonths: n(v.usedWarranty), annualFailureProbability: n(v.usedFailure), repairCostCad: n(v.usedPrice), monthlyDepreciation: 0.015 },
        { label: 'New', priceCad: n(v.newPrice), watts: n(v.newWatts), warrantyMonths: n(v.newWarranty), annualFailureProbability: n(v.failure), repairCostCad: n(v.newPrice), monthlyDepreciation: 0.02 },
      ] } }),
  })
  const input = (key: keyof typeof v, label: string) => (
    <Field label={label}>{(id) => <input id={id} className="input" type="number" step="any" min="0" value={v[key]} onChange={(e) => setV({ ...v, [key]: e.target.value })} />}</Field>
  )
  return (
    <Card title="Used versus new: cost of ownership">
      <form onSubmit={(e: FormEvent) => { e.preventDefault(); run.mutate() }} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">{input('years', 'Years owned')}{input('hours', 'Hours used per day')}{input('kwh', 'Electricity $/kWh')}
          {input('usedPrice', 'Used price')}{input('usedWatts', 'Used power (W)')}{input('usedWarranty', 'Used warranty (months)')}
          {input('newPrice', 'New price')}{input('newWatts', 'New power (W)')}{input('newWarranty', 'New warranty (months)')}
          {input('usedFailure', 'Used yearly failure chance (assumed)')}{input('failure', 'New yearly failure chance (assumed)')}
        </div>
        <Button type="submit">Compare</Button>
      </form>
      <ErrorNotice error={run.error} />
      {run.data && (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {run.data.map((o) => (
            <table key={o.label} className="text-sm"><caption className="text-left font-semibold">{o.label}</caption><tbody>
              {o.lines.map((l) => <tr key={l.label}><th scope="row" className="text-left font-normal">{l.label} <span className="text-xs text-slate-500">{l.estimate ? 'estimate' : 'known'}</span></th><td className="text-right">{money(l.amountCad)}</td></tr>)}
              <tr className="border-t border-slate-300 font-semibold"><th scope="row" className="text-left">Net cost</th><td className="text-right">{money(o.netCostCad)}</td></tr>
              <tr><th scope="row" className="text-left font-normal">If it fails and is replaced</th><td className="text-right">{money(o.worstCaseCad)}</td></tr>
            </tbody></table>
          ))}
        </div>
      )}
    </Card>
  )
}

export default function Settings() {
  const { dataset, setDataset } = useSettings()
  const client = useQueryClient()
  const total = useQuery({ queryKey: ['catalog-total'], queryFn: () => api<{ total: number }>('/products?limit=1') })
  const sources = useQuery({ queryKey: ['sources'], queryFn: () => api<Sources>('/datasources') })
  const seed = useMutation({ mutationFn: () => api<{ added: number; notice: string }>('/demo/seed', { method: 'POST' }), onSuccess: () => { setDataset('DEMO'); client.invalidateQueries() } })
  const erase = useMutation({ mutationFn: () => api<{ records: number; files: number }>('/data?confirm=DELETE', { method: 'DELETE' }), onSuccess: () => client.invalidateQueries() })
  const [confirm, setConfirm] = useState('')
  return (
    <>
      <PageHeader title="Settings and data" />
      <div className="space-y-5">
        <Card title="Price data">
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-1" checked={dataset === 'DEMO'} onChange={(e) => setDataset(e.target.checked ? 'DEMO' : 'REAL')} />
            <span>Use demonstration data. Synthetic prices, kept separate from anything you import.</span>
          </label>
          <Button className="mt-3" variant="secondary" onClick={() => seed.mutate()} disabled={seed.isPending}>{seed.isPending ? 'Loading…' : 'Load demonstration data'}</Button>
          {seed.data && <Notice tone="good">Added {seed.data.added} synthetic observations.</Notice>}
          <ErrorNotice error={seed.error} />
        </Card>
        <UsedVersusNew />
        <Card title="Your data">
          <div className="flex flex-wrap items-center gap-3">
            <a className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium dark:border-slate-700" href="/api/v1/data/export" download="secondlife-export.json">Export everything</a>
            <Dialog.Root onOpenChange={() => setConfirm('')}>
              <Dialog.Trigger asChild><Button variant="danger">Delete all local data</Button></Dialog.Trigger>
              <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 bg-black/50" />
                <Dialog.Content className="fixed top-1/2 left-1/2 w-[90vw] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white p-6 text-slate-900 dark:bg-slate-900 dark:text-slate-100">
                  <Dialog.Title className="text-lg font-semibold">Delete all local data?</Dialog.Title>
                  <Dialog.Description className="my-2 text-sm">Reports, comparables, watchlist, portfolio and uploads are permanently removed.</Dialog.Description>
                  <Field label="Type DELETE to confirm">{(id) => <input id={id} className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} />}</Field>
                  <div className="mt-4 flex justify-end gap-2">
                    <Dialog.Close asChild><Button variant="secondary">Cancel</Button></Dialog.Close>
                    <Dialog.Close asChild><Button variant="danger" disabled={confirm !== 'DELETE'} onClick={() => erase.mutate()}>Delete</Button></Dialog.Close>
                  </div>
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
          </div>
          {erase.data && <Notice tone="good">Deleted {erase.data.records} records and {erase.data.files} files.</Notice>}
          <ErrorNotice error={erase.error} />
        </Card>
        <Card title="Data sources">
          <ErrorNotice error={sources.error} />
          {sources.data && <p className="mb-3 text-sm">{total.data?.total ?? '…'} catalog products ({sources.data.catalogQuality.products} GPUs and CPUs from Wikipedia; the rest from OpenDB and device pages). Exchange rates from {sources.data.fx.source}, {sources.data.fx.date}.</p>}
          <ul className="space-y-3">{sources.data?.registry.map((s) => <li key={s.name} className="text-sm"><strong>{s.name}</strong> — {s.license}. {s.fields}. <span className="text-slate-500">Limitations: {s.limitations}.</span></li>)}</ul>
        </Card>
      </div>
    </>
  )
}
