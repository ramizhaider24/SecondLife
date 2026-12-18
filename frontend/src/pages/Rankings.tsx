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
              <table className="w-full text-sm">
                <caption className="sr-only">Products by performance index per $100</caption>
                <thead><tr className="text-left"><th scope="col" className="p-2">#</th><th scope="col" className="p-2">Product</th><th scope="col" className="p-2">Typical price</th><th scope="col" className="p-2">Index</th><th scope="col" className="p-2">Index per $100</th></tr></thead>
                <tbody>
                  {items.slice(0, 20).map((r, i) => (
                    <tr key={r.productId} className="border-t border-slate-200 dark:border-slate-800">
                      <td className="p-2">{i + 1}</td>
                      <th scope="row" className="p-2 text-left font-medium"><Link className="underline" to={`/compare?ids=${r.productId}&workload=${workload}`}>{r.name}</Link></th>
                      <td className="p-2">{money(r.priceCad)}</td><td className="p-2">{r.index}</td><td className="p-2">{r.indexPerHundredDollars}</td>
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
