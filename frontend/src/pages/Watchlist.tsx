import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ProductSearch } from '../components/ProductSearch'
import { Badge, Button, Card, ErrorNotice, Field, Notice, PageHeader } from '../components/ui'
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
  return (
    <>
      <PageHeader title="Watchlist" lead="Prices are checked against your comparables every 15 minutes. Alerts appear here; nothing is emailed." />
      <div className="space-y-5">
        <Card title="Alerts">
          {!notes.data?.length && <p className="text-sm">No alerts.</p>}
          <ul className="space-y-2">{notes.data?.map((n) => <li key={n.id} className="flex items-center justify-between gap-3 text-sm"><span>{n.message}</span><Button variant="secondary" onClick={() => remove.mutate(`/notifications/${n.id}`)}>Dismiss</Button></li>)}</ul>
        </Card>
        <Card title="Watch a product">
          <form className="grid items-end gap-3 sm:grid-cols-[2fr_1fr_auto]" onSubmit={(e: FormEvent) => { e.preventDefault(); add.mutate() }}>
            <ProductSearch value={product} onChange={setProduct} />
            <Field label="Target price (CAD)">{(id) => <input id={id} className="input" type="number" min="1" value={target} onChange={(e) => setTarget(e.target.value)} />}</Field>
            <Button type="submit" disabled={!product}>Watch</Button>
          </form>
          <ErrorNotice error={add.error ?? refresh.error ?? remove.error} />
        </Card>
        <Card title="Watching" actions={<Button variant="secondary" onClick={() => refresh.mutate()} disabled={refresh.isPending}>Check now</Button>}>
          {refresh.data && <Notice>{refresh.data.notifications} new alert(s).</Notice>}
          {!watches.data?.length && <p className="text-sm">Nothing watched yet.</p>}
          <ul className="divide-y divide-slate-200 dark:divide-slate-800">
            {watches.data?.map((w) => (
              <li key={w.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span><Link className="font-medium underline" to={w.reportId ? `/reports/${w.reportId}` : `/history?product=${w.productId}`}>{w.productId.replace(/^(gpu|cpu)-/, '')}</Link> {w.dataset === 'DEMO' && <Badge tone="warn">Demo</Badge>}</span>
                <span>Now {money(w.lastPriceCad)} · target {money(w.targetPriceCad)}{w.lastScore != null && ` · score ${w.lastScore}`}</span>
                <Button variant="secondary" onClick={() => remove.mutate(`/watchlist/${w.id}`)}>Remove</Button>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  )
}
