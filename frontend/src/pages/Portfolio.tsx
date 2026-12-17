import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ProductSearch } from '../components/ProductSearch'
import { Badge, Button, Card, ErrorNotice, Field, PageHeader } from '../components/ui'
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

export default function Portfolio() {
  const { dataset } = useSettings()
  const client = useQueryClient()
  const holdings = useHoldings()
  const reload = () => client.invalidateQueries({ queryKey: ['portfolio'] })
  const [product, setProduct] = useState('')
  const [paid, setPaid] = useState('')
  const [date, setDate] = useState('')
  const [grade, setGrade] = useState<Grade>('GOOD')
  const add = useMutation({
    mutationFn: () => api('/portfolio', { method: 'POST', json: { productId: product, purchasePriceCad: Number(paid), purchaseDate: date || null, dataset, condition: { grade, findings: {}, accessories: [], warrantyMonths: null, batteryHealthPct: null } } }),
    onSuccess: reload,
  })
  const remove = useMutation({ mutationFn: (id: string) => api(`/portfolio/${id}`, { method: 'DELETE' }), onSuccess: reload })
  const items = holdings.data ?? []
  const valued = items.filter((h) => h.valuation.fairValueCad != null)
  const total = valued.reduce((sum, h) => sum + h.valuation.fairValueCad!, 0)
  const paidForValued = valued.reduce((sum, h) => sum + h.asset.purchasePriceCad, 0)
  return (
    <>
      <PageHeader title="Your electronics" lead="Track what you own and what it might sell for." />
      <div className="space-y-5">
        {valued.length > 0 && (
          <Card title={`Estimated value ${money(total)} (paid ${money(paidForValued)})`}>
            <div className="h-56" role="img" aria-label="Paid versus current value by item">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={valued.map((h) => ({ name: h.name.replace(/^\w+ (GeForce |Radeon )?/, ''), Paid: h.asset.purchasePriceCad, 'Value now': h.valuation.fairValueCad }))}>
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis tick={{ fontSize: 11 }} />
                  <Tooltip contentStyle={{ color: '#0f172a' }} /><Legend />
                  <Bar dataKey="Paid" fill="#94a3b8" /><Bar dataKey="Value now" fill="#059669" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        )}
        <Card title="Add an item">
          <form className="grid items-end gap-3 sm:grid-cols-5" onSubmit={(e: FormEvent) => { e.preventDefault(); add.mutate() }}>
            <div className="sm:col-span-2"><ProductSearch value={product} onChange={setProduct} /></div>
            <Field label="Paid (CAD)">{(id) => <input id={id} className="input" type="number" min="1" required value={paid} onChange={(e) => setPaid(e.target.value)} />}</Field>
            <Field label="Bought on">{(id) => <input id={id} className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
            <Field label="Condition">{(id) => <select id={id} className="input" value={grade} onChange={(e) => setGrade(e.target.value as Grade)}>{(['LIKE_NEW', 'GOOD', 'FAIR', 'POOR'] as Grade[]).map((g) => <option key={g} value={g}>{titleCase(g)}</option>)}</select>}</Field>
            <Button type="submit" disabled={!product || !paid}>Add item</Button>
          </form>
          <ErrorNotice error={add.error ?? holdings.error} />
        </Card>
        {items.map((h) => (
          <Card key={h.asset.id} title={h.name} actions={<Button variant="secondary" onClick={() => remove.mutate(h.asset.id)}>Remove</Button>}>
            <p className="text-sm">Paid {money(h.asset.purchasePriceCad)} on {h.asset.purchaseDate}. Value now {h.valuation.fairValueCad == null ? 'unknown: not enough price data' : `${money(h.valuation.fairValueCad)} (${titleCase(h.valuation.confidenceLevel)} confidence)`}. {h.asset.dataset === 'DEMO' && <Badge tone="warn">Demo</Badge>}</p>
            {h.asset.history.length > 0 && <p className="mt-1 text-xs text-slate-500">Recorded values: {h.asset.history.map((s) => `${s.date} ${money(s.valueCad)}`).join(' · ')}</p>}
            <Link className="mt-2 inline-block text-sm underline" to="/selling">Prepare to sell</Link>
          </Card>
        ))}
      </div>
    </>
  )
}
