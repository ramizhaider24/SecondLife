import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ProductSearch } from '../components/ProductSearch'
import { ProductTile } from '../components/Illustration'
import { Badge, Button, Card, Empty, ErrorNotice, Field, Notice, PageHeader, Stat } from '../components/ui'
import { api } from '../lib/api'
import { money } from '../lib/format'
import { useSettings } from '../lib/settings'

interface Watch { id: string; productId: string; reportId: string | null; targetPriceCad: number | null; lastPriceCad: number | null; lastScore: number | null; dataset: string; history: { date: string; valueCad: number }[] }
interface Note { id: string; message: string; productId: string; createdAt: string }

export default function Watchlist() {
  const { dataset } = useSettings()
  const client = useQueryClient()
  const watches = useQuery({ queryKey: ['watchlist'], queryFn: () => api<Watch[]>('/watchlist') })
  const notes = useQuery({ queryKey: ['notifications'], queryFn: () => api<Note[]>('/notifications'), refetchInterval: 15_000 })
  const reload = () => { client.invalidateQueries({ queryKey: ['watchlist'] }); client.invalidateQueries({ queryKey: ['notifications'] }) }
  const [product, setProduct] = useState('')
  const [target, setTarget] = useState('')
  const add = useMutation({ mutationFn: () => api('/watchlist', { method: 'POST', json: { productId: product, targetPriceCad: target ? Number(target) : null, dataset } }), onSuccess: reload })
  const remove = useMutation({ mutationFn: (path: string) => api(path, { method: 'DELETE' }), onSuccess: reload })
  const refresh = useMutation({ mutationFn: () => api<{ notifications: number }>('/watchlist/refresh', { method: 'POST' }), onSuccess: reload })
  const list = watches.data ?? []
  const alerts = notes.data ?? []
  const form = (
    <form className="grid items-end gap-4 sm:grid-cols-[1fr_auto]" onSubmit={(e: FormEvent) => { e.preventDefault(); add.mutate(undefined, { onSuccess: () => { setProduct(''); setTarget('') } }) }}>
      <div className="sm:col-span-2"><ProductSearch value={product} onChange={setProduct} label="Product to watch" /></div>
      <Field label="Target price (CAD)" optional hint="Alert me at or below this price">{(id) => <input id={id} className="input num" type="number" min="1" placeholder="e.g. 350" value={target} onChange={(e) => setTarget(e.target.value)} />}</Field>
      <Button type="submit" variant="accent" icon="plus" disabled={!product || add.isPending}>Watch</Button>
    </form>
  )
  return (
    <>
      <PageHeader eyebrow="Price alerts" title="Watchlist" lead="Pick products you might buy. Their prices are re-checked against your comparables every 15 minutes, and alerts show up here. Nothing is emailed."
        actions={list.length > 0 ? <Button variant="secondary" icon="trend" onClick={() => refresh.mutate()} disabled={refresh.isPending}>{refresh.isPending ? 'Checking…' : 'Check now'}</Button> : undefined} />
      <ErrorNotice error={add.error ?? refresh.error ?? remove.error ?? watches.error} />
      {refresh.data && <div className="mb-4"><Notice>{refresh.data.notifications} new alert(s).</Notice></div>}
      {watches.isSuccess && list.length === 0 ? (
        <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
          <Empty icon="bell" title="Nothing on your watchlist yet" action={<span className="text-sm text-slate-500">Choose a product on the right to start.</span>}>
            When a watched product’s price falls to your target, or its fair value moves, you get an alert here. Prices come from the comparables you have added, so the more you add, the better the alerts.
          </Empty>
          <Card title="Watch your first product" icon="plus">{form}
            <ol className="mt-5 space-y-2 text-sm text-slate-600 dark:text-slate-400">
              <li className="flex gap-2"><span className="num font-semibold text-brand-600">1</span>Search for a model and optionally set the price you would pay.</li>
              <li className="flex gap-2"><span className="num font-semibold text-brand-600">2</span>Add the prices you find on the <Link to="/collect" className="underline">Add prices</Link> page.</li>
              <li className="flex gap-2"><span className="num font-semibold text-brand-600">3</span>Come back here for alerts.</li>
            </ol>
          </Card>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <div className="space-y-4">
            <ul className="space-y-3">
              {list.map((w) => {
                const gap = w.lastPriceCad != null && w.targetPriceCad != null ? w.lastPriceCad - w.targetPriceCad : null
                const hist = w.history
                const change = hist.length >= 2 ? hist[hist.length - 1].valueCad - hist[0].valueCad : null
                return (
                  <li key={w.id} className="surface lift p-4">
                    <div className="flex items-start gap-3">
                      <ProductTile category={w.productId.split('-')[0].toUpperCase()} className="size-14 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <Link className="font-semibold tracking-tight hover:underline" to={w.reportId ? `/reports/${w.reportId}` : `/history?product=${w.productId}`}>{w.productId.replace(/^(gpu|cpu)-/, '').replace(/-/g, ' ')}</Link>
                        {w.dataset === 'DEMO' && <> <Badge tone="warn">Demo</Badge></>}
                        <dl className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-4">
                          <Stat label="Now" value={money(w.lastPriceCad)} />
                          <Stat label="Your target" value={w.targetPriceCad == null ? 'None set' : money(w.targetPriceCad)} />
                          <Stat label="Gap to target" value={gap == null ? 'n/a' : gap <= 0 ? 'Reached' : money(gap)} />
                          <Stat label="Deal score" value={w.lastScore ?? 'n/a'} />
                        </dl>
                        {change != null && <p className="mt-2 text-xs text-slate-500">{change === 0 ? 'No change' : `${change > 0 ? 'Up' : 'Down'} ${money(Math.abs(change))}`} across {hist.length} recorded values.</p>}
                        {hist.length < 3 && <p className="mt-2 text-xs text-slate-500">A price chart appears once at least 3 values have been recorded.</p>}
                      </div>
                      <Button variant="ghost" icon="trash" aria-label={`Stop watching ${w.productId}`} onClick={() => remove.mutate(`/watchlist/${w.id}`)} />
                    </div>
                  </li>
                )
              })}
            </ul>
            <Card title="Add another" icon="plus">{form}</Card>
          </div>
          <Card title={`Alerts${alerts.length ? ` (${alerts.length})` : ''}`} icon="bell" className="lg:sticky lg:top-24 lg:self-start">
            {alerts.length === 0 ? <p className="text-sm text-slate-600 dark:text-slate-400">No alerts. You will see one here when a watched price reaches your target.</p> : (
              <ul className="space-y-2">{alerts.map((n) => <li key={n.id} className="flex items-start justify-between gap-3 rounded-lg bg-brand-50 p-3 text-sm dark:bg-slate-800"><span>{n.message}</span><Button variant="ghost" aria-label="Dismiss alert" icon="x" onClick={() => remove.mutate(`/notifications/${n.id}`)} /></li>)}</ul>
            )}
          </Card>
        </div>
      )}
    </>
  )
}
