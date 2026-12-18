import { useQuery } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Icon } from '../components/icons'
import { ProductTile } from '../components/Illustration'
import { Button, Card, ErrorNotice, Field, Notice, PageHeader } from '../components/ui'
import { api } from '../lib/api'
import { money, titleCase } from '../lib/format'
import { useSettings } from '../lib/settings'
import type { Workload } from '../lib/types'

interface Item { productId: string; name: string; index: number; priceCad: number; indexPerHundredDollars: number }
interface Ranking { notice: string; items: Item[] }

const WORKLOADS: Workload[] = ['GAMING', 'PRODUCTIVITY', 'COMPUTE', 'MACHINE_LEARNING']
type Sort = 'value' | 'index' | 'price'

export default function Rankings() {
  const { dataset } = useSettings()
  const nav = useNavigate()
  const [category, setCategory] = useState('GPU')
  const [workload, setWorkload] = useState<Workload>('GAMING')
  const [budget, setBudget] = useState('')
  const [sort, setSort] = useState<Sort>('value')
  const [picked, setPicked] = useState<string[]>([])
  const ranking = useQuery({
    queryKey: ['rankings', category, workload, dataset],
    queryFn: () => api<Ranking>(`/rankings?category=${category}&workload=${workload}&dataset=${dataset}`),
  })
  const all = ranking.data?.items ?? []
  const items = useMemo(() => {
    const cap = Number(budget)
    const list = all.filter((i) => !budget || (cap > 0 && i.priceCad <= cap))
    const key = { value: (i: Item) => -i.indexPerHundredDollars, index: (i: Item) => -i.index, price: (i: Item) => i.priceCad }[sort]
    return [...list].sort((a, b) => key(a) - key(b))
  }, [all, budget, sort])
  const best = Math.max(1, ...items.map((i) => i.indexPerHundredDollars))
  const bestIndex = Math.max(1, ...items.map((i) => i.index))
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < 4 ? [...p, id] : p))
  const podium = sort === 'value' ? items.slice(0, 3) : []
  const rest = sort === 'value' ? items.slice(3, 25) : items.slice(0, 25)
  return (
    <>
      <PageHeader eyebrow="Buying guide" title="Best value used hardware" lead="Graphics cards and processors ranked by theoretical performance per dollar of their current used prices." />
      <div className="surface mb-5 grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-[auto_1fr_1fr_1fr_1fr] lg:items-end">
        <div role="tablist" aria-label="Kind of part" className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
          {([['GPU', 'Graphics cards'], ['CPU', 'Processors']] as const).map(([v, label]) => (
            <button key={v} role="tab" aria-selected={category === v} onClick={() => setCategory(v)} className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${category === v ? 'bg-white shadow-sm dark:bg-slate-700' : 'text-slate-600 dark:text-slate-400'}`}>{label}</button>
          ))}
        </div>
        <Field label="Workload">{(id) => <select id={id} className="input" value={workload} onChange={(e) => setWorkload(e.target.value as Workload)}>{WORKLOADS.map((w) => <option key={w} value={w}>{titleCase(w)}</option>)}</select>}</Field>
        <Field label="Budget (CAD)" hint="Leave empty for no limit">{(id) => <input id={id} className="input num" type="number" min="0" inputMode="numeric" placeholder="e.g. 400" value={budget} onChange={(e) => setBudget(e.target.value)} />}</Field>
        <Field label="Sort by">{(id) => <select id={id} className="input" value={sort} onChange={(e) => setSort(e.target.value as Sort)}><option value="value">Performance per dollar</option><option value="index">Highest index</option><option value="price">Lowest price</option></select>}</Field>
        <Button variant="accent" icon="compare" disabled={picked.length < 2} onClick={() => nav(`/compare?ids=${picked.join(',')}&workload=${workload}`)}>{picked.length < 2 ? 'Pick 2 to compare' : `Compare ${picked.length}`}</Button>
      </div>
      <div className="space-y-5" aria-live="polite">
        <ErrorNotice error={ranking.error} />
        {ranking.data && <Notice tone="warn">{ranking.data.notice} {dataset === 'DEMO' ? 'Demo prices are invented.' : 'Only products with at least three recent prices appear.'} The index is a specification calculation, not a measured benchmark.</Notice>}
        {ranking.data && all.length === 0 && <Notice>No product has enough recent {dataset} prices yet. <Link className="underline" to="/collect">Add prices you have found</Link> and they will appear here.</Notice>}
        {ranking.data && all.length > 0 && items.length === 0 && <Notice>Nothing under ${budget}. The cheapest ranked product costs {money(Math.min(...all.map((a) => a.priceCad)))}.</Notice>}
        {podium.length > 0 && (
          <ol className="grid gap-4 md:grid-cols-3" aria-label="Top three by value">
            {podium.map((r, i) => (
              <li key={r.productId} className={`surface lift relative overflow-hidden p-4 ${i === 0 ? 'border-brand-300 bg-gradient-to-br from-white to-brand-50 dark:border-brand-900 dark:from-slate-900 dark:to-brand-900/25' : ''}`}>
                <span className={`absolute right-3 top-3 grid size-7 place-items-center rounded-full text-xs font-bold ${i === 0 ? 'bg-brand-600 text-white dark:bg-brand-500 dark:text-slate-950' : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'}`}>{i + 1}</span>
                <ProductTile category={category} className="mb-3 h-24" />
                <Link to={`/compare?ids=${r.productId}&workload=${workload}`} className="block truncate font-semibold tracking-tight hover:underline">{r.name}</Link>
                <p className="num mt-0.5 text-2xl font-semibold tracking-tight">{money(r.priceCad)}</p>
                <p className="text-xs text-slate-500">typical used price</p>
                <div className="mt-3 flex items-baseline justify-between text-sm"><span className="text-slate-600 dark:text-slate-400">Index per $100</span><span className="num font-semibold">{r.indexPerHundredDollars}</span></div>
                <div className="mt-1 h-1.5 overflow-hidden rounded bg-slate-200 dark:bg-slate-800" aria-hidden="true"><div className="h-full rounded bg-brand-600" style={{ width: `${(r.indexPerHundredDollars / best) * 100}%` }} /></div>
              </li>
            ))}
          </ol>
        )}
        {rest.length > 0 && (
          <Card flat className="p-0 sm:p-0">
            <div className="overflow-x-auto px-4">
              <table className="spec-table">
                <caption className="sr-only">Products by performance index per $100</caption>
                <thead><tr><th scope="col" className="w-10"><span className="sr-only">Compare</span></th><th scope="col" className="w-8">#</th><th scope="col">Product</th><th scope="col" className="text-right">Typical price</th><th scope="col" className="text-right">Index</th><th scope="col" className="w-56 text-right">Index per $100</th></tr></thead>
                <tbody>
                  {rest.map((r, k) => {
                    const rank = items.indexOf(r) + 1
                    return (
                      <tr key={r.productId} className={picked.includes(r.productId) ? 'bg-brand-50/70 dark:bg-slate-800/60' : ''}>
                        <td><input type="checkbox" className="size-4" aria-label={`Select ${r.name} to compare`} checked={picked.includes(r.productId)} onChange={() => toggle(r.productId)} /></td>
                        <td className="num text-slate-500">{rank || k + 1}</td>
                        <th scope="row"><Link className="flex items-center gap-3 font-medium text-slate-900 hover:underline dark:text-slate-100" to={`/compare?ids=${r.productId}&workload=${workload}`}><ProductTile category={category} className="hidden size-9 shrink-0 rounded-lg sm:grid" />{r.name}</Link></th>
                        <td className="num text-right">{money(r.priceCad)}</td>
                        <td className="num text-right"><span className="inline-flex items-center gap-2"><span className="hidden h-1 w-14 overflow-hidden rounded bg-slate-200 sm:inline-block dark:bg-slate-700" aria-hidden="true"><span className="block h-full bg-slate-500" style={{ width: `${(r.index / bestIndex) * 100}%` }} /></span>{r.index}</span></td>
                        <td className="text-right"><span className="inline-flex items-center justify-end gap-2"><span aria-hidden="true" className="hidden h-2 rounded-sm bg-brand-600 sm:inline-block" style={{ width: `${Math.round((r.indexPerHundredDollars / best) * 120)}px` }} /><span className="num w-10 font-semibold">{r.indexPerHundredDollars}</span></span></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <p className="flex items-center gap-1.5 border-t border-slate-200 px-4 py-2.5 text-xs text-slate-500 dark:border-slate-800"><Icon name="info" size={13} />Showing {podium.length + rest.length} of {items.length}{picked.length > 0 && ` · ${picked.length} selected`}. Prices are medians of recent used listings and sales.</p>
          </Card>
        )}
      </div>
    </>
  )
}
