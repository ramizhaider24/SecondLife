import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, ErrorNotice, Field, Notice, PageHeader } from '../components/ui'
import { api } from '../lib/api'
import { money, titleCase } from '../lib/format'
import { useSettings } from '../lib/settings'
import type { Workload } from '../lib/types'

interface Ranking { notice: string; items: { productId: string; name: string; index: number; priceCad: number; indexPerHundredDollars: number }[] }

const WORKLOADS: Workload[] = ['GAMING', 'PRODUCTIVITY', 'COMPUTE', 'MACHINE_LEARNING']

export default function Rankings() {
  const { dataset } = useSettings()
  const [category, setCategory] = useState('GPU')
  const [workload, setWorkload] = useState<Workload>('GAMING')
  const ranking = useQuery({
    queryKey: ['rankings', category, workload, dataset],
    queryFn: () => api<Ranking>(`/rankings?category=${category}&workload=${workload}&dataset=${dataset}`),
  })
  const items = ranking.data?.items ?? []
  return (
    <>
      <PageHeader title="Best value" lead="Graphics cards and processors ranked by theoretical performance per dollar of their current used prices." />
      <Card>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Kind of part">{(id) => (
            <select id={id} className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="GPU">Graphics cards</option><option value="CPU">Processors</option>
            </select>)}
          </Field>
          <Field label="Workload">{(id) => (
            <select id={id} className="input" value={workload} onChange={(e) => setWorkload(e.target.value as Workload)}>
              {WORKLOADS.map((w) => <option key={w} value={w}>{titleCase(w)}</option>)}
            </select>)}
          </Field>
        </div>
      </Card>
      <div className="mt-5 space-y-4" aria-live="polite">
        <ErrorNotice error={ranking.error} />
        {ranking.data && <Notice tone="warn">{ranking.data.notice} {dataset === 'DEMO' ? 'Demo prices are invented.' : 'Only products with at least three recent prices appear.'}</Notice>}
        {ranking.data && items.length === 0 && (
          <Notice>No product has enough recent {dataset} prices yet. <Link className="underline" to="/collect">Add prices you have found</Link> and they will appear here.</Notice>
        )}
        {items.length > 0 && (
          <Card title={`Top ${Math.min(items.length, 20)} of ${items.length}`}>
            <div className="overflow-x-auto">
              <table className="spec-table">
                <caption className="sr-only">Products by performance index per $100</caption>
                <thead><tr><th scope="col" className="w-8">#</th><th scope="col">Product</th><th scope="col" className="text-right">Typical price</th><th scope="col" className="text-right">Index</th><th scope="col" className="w-48 text-right">Index per $100</th></tr></thead>
                <tbody>
                  {items.slice(0, 20).map((r, i) => (
                    <tr key={r.productId}>
                      <td className="num text-slate-500">{i + 1}</td>
                      <th scope="row" className="text-slate-900 dark:text-slate-100"><Link className="underline-offset-2 hover:underline" to={`/compare?ids=${r.productId}&workload=${workload}`}>{r.name}</Link></th>
                      <td className="num text-right">{money(r.priceCad)}</td><td className="num text-right">{r.index}</td>
                      <td className="text-right"><span className="inline-flex items-center justify-end gap-2"><span aria-hidden="true" className="hidden h-1.5 rounded-sm bg-brand-600 sm:inline-block" style={{ width: `${Math.round((r.indexPerHundredDollars / items[0].indexPerHundredDollars) * 90)}px` }} /><span className="num w-10">{r.indexPerHundredDollars}</span></span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </>
  )
}
