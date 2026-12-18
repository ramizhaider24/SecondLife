import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ProductTile } from '../components/Illustration'
import { ProductSearch } from '../components/ProductSearch'
import { useState } from 'react'
import { Card, Empty, ErrorNotice, Field, Notice, PageHeader } from '../components/ui'
import { api } from '../lib/api'
import { money, specLabel, titleCase } from '../lib/format'
import { useSettings } from '../lib/settings'
import type { Product, Workload } from '../lib/types'

interface Comparison {
  notice: string
  items: { product: Product; indexes: Record<string, number>; marketPriceCad: number | null; launchPriceCad: number | null; indexPerDollar: number | null }[]
}

const COLOURS = ['#bb4f1d', '#2f6f8f', '#6c8a2b', '#8f6200', '#7a5a8a', '#9c978c']
const name = (p: Product) => `${p.brand === p.model.split(' ')[0] ? '' : `${p.brand} `}${p.model}${p.specs.vramGb ? ` ${p.specs.vramGb}GB` : ''}`
/** Which direction is better for a specification. Anything not listed is shown without highlighting. */
const BETTER: Record<string, 'high' | 'low'> = { vramGb: 'high', cores: 'high', threads: 'high', boostClockMhz: 'high', baseClockMhz: 'high', fp32Tflops: 'high', bandwidthGbps: 'high', busWidthBit: 'high', cacheMb: 'high', capacityGb: 'high', tdpWatts: 'low', memoryGb: 'high', refreshHz: 'high', wattage: 'high' }
type Sort = 'chosen' | 'value' | 'price' | 'performance'

export default function Compare() {
  const { dataset } = useSettings()
  const [params, setParams] = useSearchParams()
  const [sort, setSort] = useState<Sort>('chosen')
  const ids = (params.get('ids') ?? '').split(',').filter(Boolean)
  const workload = (params.get('workload') as Workload) || 'GAMING'
  const update = (next: string[], w = workload) => setParams({ ids: next.join(','), workload: w })
  const data = useQuery({
    queryKey: ['compare', ids, workload, dataset],
    enabled: ids.length > 0,
    queryFn: () => api<Comparison>(`/compare?${ids.map((i) => `ids=${i}`).join('&')}&workload=${workload}&dataset=${dataset}`),
  })
  const raw = data.data?.items ?? []
  const key: Record<Sort, (i: Comparison['items'][number]) => number> = {
    chosen: () => 0, value: (i) => -(i.indexPerDollar ?? -1), price: (i) => i.marketPriceCad ?? Infinity, performance: (i) => -(i.indexes[workload] ?? -1),
  }
  const items = [...raw].sort((a, b) => key[sort](a) - key[sort](b))
  const hasIndex = items.some((i) => Object.keys(i.indexes).length > 0)
  const HIDDEN = new Set(['mpns', 'ref', 'identityOnly', 'generic', 'family', 'launchDate'])
  const specKeys = [...new Set(items.flatMap((i) => Object.keys(i.product.specs)))].filter((k) => !HIDDEN.has(k)).slice(0, 16)
  const show = (value: unknown) => (value == null ? '—' : Array.isArray(value) ? value.join(', ') : String(value))
  const best = (values: (number | null)[], dir: 'high' | 'low') => {
    const nums = values.filter((v): v is number => v != null)
    if (nums.length < 2 || new Set(nums).size < 2) return null
    return dir === 'high' ? Math.max(...nums) : Math.min(...nums)
  }
  const chart = ['GAMING', 'PRODUCTIVITY', 'COMPUTE', 'MACHINE_LEARNING'].map((w) => ({
    workload: titleCase(w), ...Object.fromEntries(items.map((i) => [name(i.product), i.indexes[w]])),
  }))
  const cell = (flag: boolean) => `num whitespace-nowrap ${flag ? 'font-semibold text-good dark:text-[#7fd3a1]' : ''}`
  const rows: { label: string; values: (string | number | null)[]; dir?: 'high' | 'low'; fmt?: (v: string | number | null) => string }[] = [
    { label: `${dataset} market price`, values: items.map((i) => i.marketPriceCad), dir: 'low', fmt: (v) => (v == null ? 'not enough prices' : money(v as number)) },
    { label: 'Launch price', values: items.map((i) => i.launchPriceCad), fmt: (v) => money(v as number | null) },
    ...(hasIndex ? [
      { label: `Performance index (${titleCase(workload)})`, values: items.map((i) => i.indexes[workload] ?? null), dir: 'high' as const },
      { label: 'Index per $100', values: items.map((i) => (i.indexPerDollar == null ? null : Math.round(i.indexPerDollar * 1000) / 10)), dir: 'high' as const },
    ] : []),
    ...specKeys.map((k) => ({ label: specLabel(k), values: items.map((i) => (i.product.specs[k] as string | number | undefined) ?? null), dir: BETTER[k] })),
  ]
  return (
    <>
      <PageHeader title="Compare products" lead="Pick up to six of the same kind: graphics cards, processors, phones, laptops and more. Green marks the best value in a row where more or less is clearly better." />
      <div className="space-y-6">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr]">
          <div className="sm:col-span-2 lg:col-span-1"><ProductSearch label="Add a product" value="" onChange={(id) => id && !ids.includes(id) && ids.length < 6 && update([...ids, id])} /></div>
          <Field label="Workload for value ranking">
            {(id) => <select id={id} className="input" value={workload} onChange={(e) => update(ids, e.target.value as Workload)}>
              {['GAMING', 'PRODUCTIVITY', 'COMPUTE', 'MACHINE_LEARNING'].map((w) => <option key={w} value={w}>{titleCase(w)}</option>)}
            </select>}
          </Field>
          <Field label="Sort columns by">
            {(id) => <select id={id} className="input" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="chosen">Order added</option><option value="value">Best value</option><option value="price">Lowest price</option><option value="performance">Highest performance</option>
            </select>}
          </Field>
        </div>
        <ErrorNotice error={data.error} />
        {ids.length === 0 && <Empty title="Nothing to compare yet">Add two or more products above. From a report, “Faster for similar money” links here with both already chosen.</Empty>}
        {items.length > 0 && (
          <>
            {hasIndex && <Notice tone="warn">{data.data!.notice}</Notice>}
            {items.length > 1 && <p className="text-xs text-slate-500 md:hidden">Scroll sideways to see every product; the specification names stay in place.</p>}
            <div className="overflow-x-auto">
              <table className="spec-table min-w-[32rem]">
                <caption className="sr-only">Side-by-side comparison</caption>
                <thead>
                  <tr>
                    <th scope="col" className="sticky-col w-24 align-bottom text-[0.625rem] sm:w-40 sm:text-xs">Specification</th>
                    {items.map((i) => (
                      <th key={i.product.id} scope="col" className="min-w-36 align-bottom normal-case tracking-normal">
                        <ProductTile category={i.product.category} className="mb-1.5 h-14 w-20" />
                        <span className="block text-sm font-semibold normal-case tracking-normal text-slate-900 dark:text-slate-100">{name(i.product)}</span>
                        <button type="button" className="mt-0.5 text-xs font-normal normal-case tracking-normal text-slate-500 underline underline-offset-2 hover:text-slate-900 dark:hover:text-white" aria-label={`Remove ${name(i.product)}`} onClick={() => update(ids.filter((x) => x !== i.product.id))}>Remove</button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const nums = r.values.map((v) => (typeof v === 'number' ? v : null))
                    const top = r.dir ? best(nums, r.dir) : null
                    return (
                      <tr key={r.label}>
                        <th scope="row" className="sticky-col text-xs sm:text-sm">{r.label}</th>
                        {r.values.map((v, n) => <td key={items[n].product.id} className={cell(top != null && v === top)}>{r.fmt ? r.fmt(v) : show(v)}</td>)}
                      </tr>
                    )
                  })}
                  <tr><th scope="row">Source</th>{items.map((i) => <td key={i.product.id} className="text-xs text-slate-500">{i.product.source?.name ?? '—'}{i.product.source?.license ? ` (${i.product.source.license})` : ''}</td>)}</tr>
                </tbody>
              </table>
            </div>
            {hasIndex && (
              <Card title="Theoretical index by workload">
                <div className="h-72" role="img" aria-label={`Bar chart of the theoretical performance index of ${items.map((i) => name(i.product)).join(', ')} for gaming, productivity, compute and machine learning`}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chart} barCategoryGap="22%">
                      <CartesianGrid vertical={false} stroke="currentColor" strokeOpacity={0.12} />
                      <XAxis interval={0} dataKey="workload" tick={{ fontSize: 11, fill: 'currentColor' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 12, fill: 'currentColor' }} axisLine={false} tickLine={false} width={36} />
                      <Tooltip contentStyle={{ color: '#1c1b19', borderRadius: 6, border: '1px solid #cbc7be', boxShadow: 'none', fontSize: 12 }} cursor={{ fill: 'currentColor', fillOpacity: 0.06 }} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      {items.map((i, n) => <Bar key={i.product.id} dataKey={name(i.product)} fill={COLOURS[n]} radius={[2, 2, 0, 0]} />)}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            )}
          </>
        )}
      </div>
    </>
  )
}
