import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Icon } from '../components/icons'
import { ProductTile } from '../components/Illustration'
import { ProductSearch } from '../components/ProductSearch'
import { Badge, Button, Card, Empty, ErrorNotice, Field, PageHeader, Stat } from '../components/ui'
import { api } from '../lib/api'
import { money, titleCase } from '../lib/format'
import { useSettings } from '../lib/settings'
import type { Grade, Valuation } from '../lib/types'

export interface Holding {
  asset: { id: string; productId: string; purchasePriceCad: number; purchaseDate: string; dataset: string; history: { date: string; valueCad: number }[] }
  name: string
  valuation: Valuation
  selling: { listPriceCad: number | null; minimumCad: number | null; title: string; description: string; tips: string[] }
}

export const useHoldings = () => useQuery({ queryKey: ['portfolio'], queryFn: () => api<Holding[]>('/portfolio') })

export function AddItemForm({ onAdded }: { onAdded?: () => void }) {
  const { dataset } = useSettings()
  const client = useQueryClient()
  const [product, setProduct] = useState('')
  const [paid, setPaid] = useState('')
  const [date, setDate] = useState('')
  const [grade, setGrade] = useState<Grade>('GOOD')
  const add = useMutation({
    mutationFn: () => api('/portfolio', { method: 'POST', json: { productId: product, purchasePriceCad: Number(paid), purchaseDate: date || null, dataset, condition: { grade, findings: {}, accessories: [], warrantyMonths: null, batteryHealthPct: null } } }),
    onSuccess: () => { client.invalidateQueries({ queryKey: ['portfolio'] }); setProduct(''); setPaid(''); setDate(''); onAdded?.() },
  })
  return (
    <form className="grid items-end gap-4 sm:grid-cols-2" onSubmit={(e: FormEvent) => { e.preventDefault(); add.mutate() }}>
      <div className="sm:col-span-2"><ProductSearch value={product} onChange={setProduct} label="Product you own" /></div>
      <Field label="What you paid (CAD)" error={paid !== '' && Number(paid) < 1 ? 'Enter at least $1' : undefined}>{(id) => <input id={id} className="input num" type="number" min="1" required value={paid} onChange={(e) => setPaid(e.target.value)} />}</Field>
      <Field label="Bought on" optional>{(id) => <input id={id} className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
      <Field label="Condition now">{(id) => <select id={id} className="input" value={grade} onChange={(e) => setGrade(e.target.value as Grade)}>{(['LIKE_NEW', 'GOOD', 'FAIR', 'POOR'] as Grade[]).map((g) => <option key={g} value={g}>{titleCase(g)}</option>)}</select>}</Field>
      <Button type="submit" variant="accent" icon="plus" disabled={!product || !paid || Number(paid) < 1 || add.isPending}>{add.isPending ? 'Adding…' : 'Add item'}</Button>
      <div className="sm:col-span-2"><ErrorNotice error={add.error} /></div>
    </form>
  )
}

export default function Portfolio() {
  const client = useQueryClient()
  const holdings = useHoldings()
  const remove = useMutation({ mutationFn: (id: string) => api(`/portfolio/${id}`, { method: 'DELETE' }), onSuccess: () => client.invalidateQueries({ queryKey: ['portfolio'] }) })
  const items = holdings.data ?? []
  const valued = items.filter((h) => h.valuation.fairValueCad != null)
  const total = valued.reduce((sum, h) => sum + h.valuation.fairValueCad!, 0)
  const paidForValued = valued.reduce((sum, h) => sum + h.asset.purchasePriceCad, 0)
  const diff = total - paidForValued
  return (
    <>
      <PageHeader eyebrow="Portfolio" title="Your electronics" lead="Keep a list of what you own, what you paid and what it might sell for today, using the same condition-adjusted valuation as the reports." />
      <ErrorNotice error={holdings.error ?? remove.error} />
      {holdings.isSuccess && items.length === 0 ? (
        <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
          <Empty icon="box" title="Add the first thing you own">
            Your computer, console or phone. You will see what it is worth now compared with what you paid, and can prepare a listing in one click when you decide to sell. Nothing is shown until you add something: no sample portfolio is made up.
          </Empty>
          <Card title="Add an item" icon="plus"><AddItemForm /></Card>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <div className="space-y-4">
            {valued.length > 0 && (
              <div className="surface bg-gradient-to-br from-white to-brand-50/60 p-5 dark:from-slate-900 dark:to-brand-900/20">
                <dl className="grid grid-cols-3 gap-4">
                  <Stat label="Estimated value" value={money(total)} />
                  <Stat label="Paid" value={money(paidForValued)} />
                  <Stat label={diff >= 0 ? 'Up' : 'Down'} value={money(Math.abs(diff))} note={`${valued.length} of ${items.length} items priced`} />
                </dl>
                <div className="mt-4 h-52" role="img" aria-label="Paid versus current estimated value for each item">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={valued.map((h) => ({ name: h.name.replace(/^\w+ (GeForce |Radeon )?/, ''), Paid: h.asset.purchasePriceCad, 'Value now': h.valuation.fairValueCad }))}>
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} width={44} />
                      <Tooltip contentStyle={{ color: '#0f172a', borderRadius: 10 }} /><Legend />
                      <Bar dataKey="Paid" fill="#a8a29e" radius={[4, 4, 0, 0]} /><Bar dataKey="Value now" fill="#b45f24" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
            <ul className="space-y-3">
              {items.map((h) => {
                const fair = h.valuation.fairValueCad
                const delta = fair == null ? null : fair - h.asset.purchasePriceCad
                return (
                  <li key={h.asset.id} className="surface lift flex items-start gap-3 p-4">
                    <ProductTile category={h.asset.productId.split('-')[0].toUpperCase()} className="size-16 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <h2 className="font-semibold tracking-tight">{h.name} {h.asset.dataset === 'DEMO' && <Badge tone="warn">Demo</Badge>}</h2>
                      <dl className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <Stat label="Paid" value={money(h.asset.purchasePriceCad)} note={h.asset.purchaseDate} />
                        <Stat label="Worth now" value={fair == null ? 'Unknown' : money(fair)} note={fair == null ? 'not enough price data' : `${titleCase(h.valuation.confidenceLevel)} confidence`} />
                        <Stat label="Change" value={delta == null ? 'n/a' : `${delta >= 0 ? '+' : '−'}${money(Math.abs(delta))}`} />
                        <Stat label="Recorded" value={h.asset.history.length} note="value snapshots" />
                      </dl>
                      <div className="mt-3 flex flex-wrap gap-2"><Link to="/selling" className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white dark:bg-slate-100 dark:text-slate-900">Prepare to sell<Icon name="arrow" size={13} /></Link><Button variant="ghost" icon="trash" onClick={() => remove.mutate(h.asset.id)} aria-label={`Remove ${h.name}`}>Remove</Button></div>
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
          <Card title="Add an item" icon="plus" className="lg:sticky lg:top-24 lg:self-start"><AddItemForm /></Card>
        </div>
      )}
    </>
  )
}
