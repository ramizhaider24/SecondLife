import { useQuery } from '@tanstack/react-query'
import { useSearchParams } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ProductSearch } from '../components/ProductSearch'
import { Button, Card, ErrorNotice, Field, Notice, PageHeader } from '../components/ui'
import { api } from '../lib/api'
import { money, titleCase } from '../lib/format'
import { useSettings } from '../lib/settings'
import type { Product, Workload } from '../lib/types'

interface Comparison {
  notice: string
  items: { product: Product; indexes: Record<string, number>; marketPriceCad: number | null; launchPriceCad: number | null; indexPerDollar: number | null }[]
}

const COLOURS = ['#059669', '#2563eb', '#d97706', '#9333ea', '#dc2626', '#0891b2']
const name = (p: Product) => `${p.model}${p.specs.vramGb ? ` ${p.specs.vramGb}GB` : ''}`

export default function Compare() {
  const { dataset } = useSettings()
  const [params, setParams] = useSearchParams()
  const ids = (params.get('ids') ?? '').split(',').filter(Boolean)
  const workload = (params.get('workload') as Workload) || 'GAMING'
  const update = (next: string[], w = workload) => setParams({ ids: next.join(','), workload: w })
  const data = useQuery({
    queryKey: ['compare', ids, workload, dataset],
    enabled: ids.length > 0,
    queryFn: () => api<Comparison>(`/compare?${ids.map((i) => `ids=${i}`).join('&')}&workload=${workload}&dataset=${dataset}`),
  })
  const items = data.data?.items ?? []
  const hasIndex = items.some((i) => Object.keys(i.indexes).length > 0)
  const HIDDEN = new Set(['mpns', 'ref', 'identityOnly', 'generic', 'family', 'launchDate'])
  const specKeys = [...new Set(items.flatMap((i) => Object.keys(i.product.specs)))].filter((k) => !HIDDEN.has(k)).slice(0, 14)
  const show = (value: unknown) => (value == null ? '—' : Array.isArray(value) ? value.join(', ') : String(value))
  const chart = ['GAMING', 'PRODUCTIVITY', 'COMPUTE', 'MACHINE_LEARNING'].map((w) => ({
    workload: titleCase(w), ...Object.fromEntries(items.map((i) => [name(i.product), i.indexes[w]])),
  }))
  return (
    <>
      <PageHeader title="Compare products" lead="Pick up to six of the same kind: graphics cards, processors, phones, laptops and more." />
      <div className="space-y-5">
        <Card>
          <div className="grid gap-4 sm:grid-cols-2">
            <ProductSearch label="Add a product" value="" onChange={(id) => id && !ids.includes(id) && ids.length < 6 && update([...ids, id])} />
            <Field label="Workload for value ranking">
              {(id) => <select id={id} className="input" value={workload} onChange={(e) => update(ids, e.target.value as Workload)}>
                {['GAMING', 'PRODUCTIVITY', 'COMPUTE', 'MACHINE_LEARNING'].map((w) => <option key={w} value={w}>{titleCase(w)}</option>)}
              </select>}
            </Field>
          </div>
        </Card>
        <ErrorNotice error={data.error} />
        {items.length > 0 && (
          <>
            {hasIndex && <Notice tone="warn">{data.data!.notice}</Notice>}
            {hasIndex && <Card title="Theoretical index by workload">
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chart}>
                    <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.2} />
                    <XAxis dataKey="workload" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip contentStyle={{ color: '#0f172a' }} />
                    <Legend />
                    {items.map((i, n) => <Bar key={i.product.id} dataKey={name(i.product)} fill={COLOURS[n]} />)}
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>}
            <Card title="Specifications">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <caption className="sr-only">Specifications side by side</caption>
                  <thead><tr><th scope="col" className="p-2 text-left">Specification</th>{items.map((i) => <th key={i.product.id} scope="col" className="p-2 text-left">{name(i.product)}</th>)}</tr></thead>
                  <tbody>
                    <tr className="border-t border-slate-200 dark:border-slate-800"><th scope="row" className="p-2 text-left font-normal">{dataset} market price</th>{items.map((i) => <td key={i.product.id} className="p-2">{i.marketPriceCad == null ? 'not enough recent prices' : money(i.marketPriceCad)}</td>)}</tr>
                    {specKeys.map((key) => (
                      <tr key={key} className="border-t border-slate-200 dark:border-slate-800">
                        <th scope="row" className="p-2 text-left font-normal">{titleCase(key.replace(/([A-Z])/g, ' $1'))}</th>
                        {items.map((i) => <td key={i.product.id} className="p-2">{show(i.product.specs[key])}</td>)}
                      </tr>
                    ))}
                    <tr className="border-t border-slate-200 dark:border-slate-800"><th scope="row" className="p-2 text-left font-normal">Source</th>{items.map((i) => <td key={i.product.id} className="p-2 text-xs">{i.product.source?.name ?? '—'}{i.product.source?.license ? ` (${i.product.source.license})` : ''}</td>)}</tr>
                  </tbody>
                </table>
              </div>
            </Card>
            {hasIndex && <Card title="Details">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead><tr className="text-left"><th scope="col" className="p-2">Product</th><th scope="col" className="p-2">Index ({titleCase(workload)})</th><th scope="col" className="p-2">{dataset} market price</th><th scope="col" className="p-2">Launch price</th><th scope="col" className="p-2">Index per $</th><th scope="col" className="p-2">Memory</th><th scope="col" className="p-2">Power</th><th scope="col" className="p-2"><span className="sr-only">Remove</span></th></tr></thead>
                  <tbody>
                    {items.map((i) => (
                      <tr key={i.product.id} className="border-t border-slate-200 dark:border-slate-800">
                        <th scope="row" className="p-2 text-left font-medium">{name(i.product)}</th>
                        <td className="p-2">{i.indexes[workload] ?? '—'}</td>
                        <td className="p-2">{money(i.marketPriceCad)}</td>
                        <td className="p-2">{money(i.launchPriceCad)}</td>
                        <td className="p-2">{i.indexPerDollar ?? '—'}</td>
                        <td className="p-2">{i.product.specs.vramGb ? `${i.product.specs.vramGb} GB` : `${i.product.specs.cores} cores`}</td>
                        <td className="p-2">{i.product.specs.tdpWatts ? `${i.product.specs.tdpWatts} W` : '—'}</td>
                        <td className="p-2"><Button variant="secondary" aria-label={`Remove ${name(i.product)}`} onClick={() => update(ids.filter((x) => x !== i.product.id))}>✕</Button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>}
          </>
        )}
      </div>
    </>
  )
}
