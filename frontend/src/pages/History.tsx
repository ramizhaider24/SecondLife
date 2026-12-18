import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Scatter, ComposedChart, Area, Tooltip, XAxis, YAxis } from 'recharts'
import { ProductSearch } from '../components/ProductSearch'
import { Button, Card, ErrorNotice, Field, Notice, PageHeader } from '../components/ui'
import { api, waitForJob } from '../lib/api'
import { money } from '../lib/format'
import { useSettings } from '../lib/settings'

interface Data {
  points: { date: string; priceCad: number; kind: string }[]
  forecastUnavailable: string | null
  forecast: null | {
    available: boolean; reason: string | null; method: string | null; seasonality: string; anomalyIndexes: number[]
    scenarios: { monthsAhead: number; expectedCad: number; lowCad: number; highCad: number }[]
    backtest: null | { folds: number; trend: { maeCad: number; mapePercent: number }; naive: { maeCad: number; mapePercent: number } }
  }
}

const TOOLTIP = { color: '#1c1b19', borderRadius: 6, border: '1px solid #cbc7be', boxShadow: 'none', fontSize: 12 }

export default function History() {
  const { dataset } = useSettings()
  const [params, setParams] = useSearchParams()
  const product = params.get('product') ?? ''
  const client = useQueryClient()
  const data = useQuery({ queryKey: ['history', product, dataset], enabled: !!product, queryFn: () => api<Data>(`/products/${product}/history?dataset=${dataset}&months=6`) })
  const [price, setPrice] = useState('')
  const [condition, setCondition] = useState('GOOD')
  const [kind, setKind] = useState('ASKING')
  const [date, setDate] = useState('')
  const [csv, setCsv] = useState('')
  const refresh = () => client.invalidateQueries({ queryKey: ['history'] })
  const add = useMutation({
    mutationFn: () => api<{ added: boolean }>(`/products/${product}/observations`, { method: 'POST', json: { price: Number(price), condition, kind, date: date || null } }),
    onSuccess: () => { setPrice(''); refresh() },
  })
  const bulk = useMutation({
    mutationFn: async () => {
      const sent = await api<{ jobId: string; id: string }>('/imports/comparables', { method: 'POST', json: { content: csv } })
      await waitForJob(sent.jobId)
      return api<{ added: number; accepted: number; rejected: { row: number; reason: string }[] }>(`/imports/comparables/${sent.id}`)
    },
    onSuccess: refresh,
  })
  const forecast = data.data?.forecast
  return (
    <>
      <PageHeader title="Price history and forecast" lead="Comparable prices, normalised to Good condition." />
      <div className="space-y-5">
        <Card><ProductSearch value={product} onChange={(v) => setParams(v ? { product: v } : {})} /></Card>
        <ErrorNotice error={data.error} />
        {data.data && data.data.points.length === 0 && <Notice tone="warn">No {dataset} prices for this product yet. Add some below.</Notice>}
        {data.data && data.data.points.length > 0 && (
          <Card title={`${data.data.points.length} observations`}>
            <div className="h-72" role="img" aria-label="Price history chart">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.data.points}>
                  <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.12} />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'currentColor' }} minTickGap={48} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fontSize: 11, fill: 'currentColor' }} domain={['auto', 'auto']} axisLine={false} tickLine={false} width={40} tickFormatter={(v) => `$${v}`} />
                  <Tooltip contentStyle={TOOLTIP} formatter={(v) => money(Number(v))} />
                  <Line dataKey="priceCad" name="Price" stroke="#bb4f1d" strokeWidth={1.5} dot={{ r: 2, fill: '#bb4f1d', strokeWidth: 0 }} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
        )}
        {data.data?.forecastUnavailable && data.data.points.length > 0 && <Notice tone="warn">{data.data.forecastUnavailable}</Notice>}
        {forecast && (
          <Card title="Resale forecast">
            {!forecast.available ? <Notice tone="warn">{forecast.reason}</Notice> : (
              <>
                <div className="h-60" role="img" aria-label="Forecast chart with uncertainty range">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={forecast.scenarios.map((s) => ({ ...s, range: [s.lowCad, s.highCad] }))}>
                      <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.12} />
                      <XAxis dataKey="monthsAhead" tickFormatter={(m) => `+${m} mo`} tick={{ fontSize: 11, fill: 'currentColor' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: 'currentColor' }} domain={['auto', 'auto']} axisLine={false} tickLine={false} width={40} tickFormatter={(v) => `$${v}`} />
                      <Tooltip contentStyle={TOOLTIP} />
                      <Area dataKey="range" name="Range" fill="#bb4f1d" fillOpacity={0.14} stroke="none" />
                      <Scatter dataKey="expectedCad" name="Expected" fill="#bb4f1d" />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
                <table className="spec-table mt-3 max-w-lg">
                  <thead><tr><th scope="col">Months ahead</th><th scope="col" className="text-right">Expected</th><th scope="col" className="text-right">Range</th></tr></thead>
                  <tbody>{forecast.scenarios.map((s) => <tr key={s.monthsAhead}><td className="num">{s.monthsAhead}</td><td className="num text-right">{money(s.expectedCad)}</td><td className="num text-right">{money(s.lowCad)} – {money(s.highCad)}</td></tr>)}</tbody>
                </table>
                <p className="mt-2 text-xs text-slate-500">{forecast.method}. {forecast.backtest && `Backtest over ${forecast.backtest.folds} steps: trend error ${money(forecast.backtest.trend.maeCad)}, naive error ${money(forecast.backtest.naive.maeCad)}.`} Seasonality: {forecast.seasonality}</p>
              </>
            )}
            {forecast.anomalyIndexes.length > 0 && <Notice tone="warn">{forecast.anomalyIndexes.length} unusual price(s) detected: {forecast.anomalyIndexes.map((i) => money(data.data!.points[i].priceCad)).join(', ')}</Notice>}
          </Card>
        )}
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title="Add a comparable">
            <form className="space-y-3" onSubmit={(e: FormEvent) => { e.preventDefault(); add.mutate() }}>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Price (CAD)">{(id) => <input id={id} className="input" type="number" min="1" required value={price} onChange={(e) => setPrice(e.target.value)} />}</Field>
                <Field label="Date seen">{(id) => <input id={id} className="input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
                <Field label="Condition">{(id) => <select id={id} className="input" value={condition} onChange={(e) => setCondition(e.target.value)}>{['LIKE_NEW', 'GOOD', 'FAIR', 'POOR', 'UNKNOWN'].map((g) => <option key={g}>{g}</option>)}</select>}</Field>
                <Field label="Type">{(id) => <select id={id} className="input" value={kind} onChange={(e) => setKind(e.target.value)}><option value="ASKING">Asking price</option><option value="SOLD">Sold price</option></select>}</Field>
              </div>
              <Button type="submit" disabled={!product || add.isPending}>Add</Button>
              {add.isSuccess && <Notice tone="good">{add.data.added ? 'Added.' : 'That comparable was already recorded.'}</Notice>}
              <ErrorNotice error={add.error} />
            </form>
          </Card>
          <Card title="Import many (CSV or JSON)">
            <Field label="Rows" hint="Header: title or productId, price, currency, condition, kind, date, source">
              {(id) => <textarea id={id} className="input min-h-32 font-mono text-xs" value={csv} onChange={(e) => setCsv(e.target.value)} placeholder={'title,price,condition,kind,date\nRTX 3080 10GB,420,good,sold,2026-11-02'} />}
            </Field>
            <Button className="mt-3" disabled={!csv.trim() || bulk.isPending} onClick={() => bulk.mutate()}>{bulk.isPending ? 'Importing…' : 'Import'}</Button>
            {bulk.data && <Notice tone="good">Accepted {bulk.data.accepted}, new {bulk.data.added}, rejected {bulk.data.rejected.length}.{bulk.data.rejected.slice(0, 5).map((r) => <span className="block" key={r.row}>Row {r.row}: {r.reason}</span>)}</Notice>}
            <ErrorNotice error={bulk.error} />
          </Card>
        </div>
      </div>
    </>
  )
}
