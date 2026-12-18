import { useMutation, useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { Icon } from '../components/icons'
import { ProductTile } from '../components/Illustration'
import { useState, type FormEvent } from 'react'
import { FitSummary, type Fit } from '../components/Compatibility'
import { ProductSearch } from '../components/ProductSearch'
import { Button, Card, ErrorNotice, Field, Notice, PageHeader } from '../components/ui'
import { api } from '../lib/api'
import { money } from '../lib/format'
import { useSettings } from '../lib/settings'

interface ProductFull { brand: string; model: string; specs: Record<string, number | string> }
interface Result {
  currentIndex: number
  notes: string[]
  options: { productId: string; name: string; upliftPercent: number; priceCad: number; priceBasis: string; compatibility: Fit }[]
}

const stored = () => {
  try {
    return JSON.parse(localStorage.getItem('pc') ?? '{}') as Record<string, string>
  } catch {
    return {}
  }
}

export default function Upgrade() {
  const { dataset } = useSettings()
  const [pc, setPc] = useState<Record<string, string>>(stored)
  const [part, setPart] = useState<'gpu' | 'cpu'>('gpu')
  const [budget, setBudget] = useState('500')
  const [workload, setWorkload] = useState('GAMING')
  const set = (key: string, value: string) => {
    const next = { ...pc, [key]: value }
    setPc(next)
    try {
      localStorage.setItem('pc', JSON.stringify(next))
    } catch { /* storage unavailable */ }
  }
  const number = (v?: string) => (v ? Number(v) : null)
  const system = () => {
    const parts: Record<string, unknown>[] = []
    if (part !== 'cpu' && pc.cpu) parts.push({ id: pc.cpu, category: 'CPU', name: 'CPU' })
    if (part !== 'gpu' && pc.gpu) parts.push({ id: pc.gpu, category: 'GPU', name: 'GPU' })
    if (pc.socket || pc.ramType || pc.chipset) parts.push({ id: 'board', category: 'MOTHERBOARD', name: 'Your motherboard', socket: pc.socket || null, chipset: pc.chipset || null, ramType: pc.ramType || null })
    if (pc.psu) parts.push({ id: 'psu', category: 'PSU', name: 'Your power supply', watts: number(pc.psu) })
    if (pc.caseLength) parts.push({ id: 'case', category: 'CASE', name: 'Your case', maxGpuLengthMm: number(pc.caseLength) })
    return parts
  }
  const search = useMutation({
    mutationFn: () => api<Result>('/advisor/upgrade', { method: 'POST', json: { currentProductId: pc[part], workload, budgetCad: Number(budget), dataset, system: system() } }),
  })
  const text = (key: string, label: string, type = 'text', hint?: string, optional = true) => (
    <Field label={label} hint={hint} optional={optional}>{(id) => <input id={id} className="input" type={type} value={pc[key] ?? ''} onChange={(e) => set(key, e.target.value.trim())} />}</Field>
  )
  const useSpec = (id?: string) => useQuery({ queryKey: ['product-full', id], enabled: !!id, queryFn: () => api<ProductFull>(`/products/${id}`), staleTime: 300_000 })
  const gpu = useSpec(pc.gpu)
  const cpu = useSpec(pc.cpu)
  const need = part === 'gpu' ? !pc.gpu : !pc.cpu
  const gpuTdp = Number(gpu.data?.specs.tdpWatts) || null
  const cpuTdp = Number(cpu.data?.specs.tdpWatts) || null
  const draw = gpuTdp && cpuTdp ? gpuTdp + cpuTdp : null
  const steps = ['Current computer', 'Compatibility', 'Goal and budget', 'Recommendations']
  const maxUplift = Math.max(1, ...(search.data?.options.map((o) => o.upliftPercent) ?? [1]))
  return (
    <>
      <PageHeader eyebrow="Upgrade advisor" title="Find the upgrade worth paying for" lead="Tell us what is in your PC, what you want it to do and what you can spend. Your answers stay in this browser." />
      <ol className="mb-6 flex flex-wrap gap-x-6 gap-y-2 text-sm" aria-label="Steps">
        {steps.map((t, i) => <li key={t} className="flex items-center gap-2"><span className="grid size-6 place-items-center rounded-full bg-slate-900 text-xs font-semibold text-white dark:bg-slate-100 dark:text-slate-900">{i + 1}</span><span className="text-slate-700 dark:text-slate-300">{t}</span></li>)}
      </ol>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <form className="space-y-5" onSubmit={(e: FormEvent) => { e.preventDefault(); search.mutate() }}>
          <Card title="1. Your current computer" icon="box">
            <p className="mb-3 text-xs text-slate-500">Pick the part you want to replace. The other one helps check what will fit.</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <ProductSearch label="Current graphics card" category="GPU" value={pc.gpu ?? ''} onChange={(v) => set('gpu', v)} optional={part !== 'gpu'} />
              <ProductSearch label="Current processor" category="CPU" value={pc.cpu ?? ''} onChange={(v) => set('cpu', v)} optional={part !== 'cpu'} />
            </div>
          </Card>
          <Card title="2. Hardware compatibility" icon="wrench">
            <p className="mb-3 text-xs text-slate-500">All optional. Each answer removes a “could not check” warning from your results. The catalog does not list sockets or case sizes, so these come from you.</p>
            <div className="grid gap-4 sm:grid-cols-3">
              {text('socket', 'Motherboard socket', 'text', 'e.g. AM4, LGA1700')}
              {text('chipset', 'Chipset', 'text', 'e.g. B550')}
              {text('ramType', 'RAM type', 'text', 'DDR4 or DDR5')}
              {text('psu', 'Power supply (W)', 'number', draw ? `Your parts draw about ${draw} W at most` : undefined)}
              {text('caseLength', 'Case GPU clearance (mm)', 'number')}
            </div>
          </Card>
          <Card title="3. Goal and budget" icon="dollar">
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Replace">{(id) => <select id={id} className="input" value={part} onChange={(e) => setPart(e.target.value as 'gpu' | 'cpu')}><option value="gpu">Graphics card</option><option value="cpu">Processor</option></select>}</Field>
              <Field label="Budget (CAD)" error={!budget || Number(budget) < 1 ? 'Enter at least $1' : undefined}>{(id) => <input id={id} className="input num" type="number" min="1" required aria-invalid={!budget || Number(budget) < 1} value={budget} onChange={(e) => setBudget(e.target.value)} />}</Field>
              <Field label="Main use">{(id) => <select id={id} className="input" value={workload} onChange={(e) => setWorkload(e.target.value)}><option value="GAMING">Gaming</option><option value="PRODUCTIVITY">Productivity</option><option value="COMPUTE">Compute</option><option value="MACHINE_LEARNING">Machine learning</option></select>}</Field>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-3">
              <Button type="submit" variant="accent" icon="search" disabled={need || !budget || Number(budget) < 1 || search.isPending}>{search.isPending ? 'Searching…' : 'Find upgrades'}</Button>
              {need && <span className="text-sm text-slate-500">Choose your current {part === 'gpu' ? 'graphics card' : 'processor'} first.</span>}
            </div>
          </Card>
        </form>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start" aria-label="Your hardware">
          <Card title="Your hardware" flat>
            {([['GPU', gpu.data, 'Graphics card'], ['CPU', cpu.data, 'Processor']] as const).map(([cat, d, label]) => (
              <div key={cat} className="flex items-center gap-3 border-b border-slate-200 py-3 first:pt-0 last:border-0 last:pb-0 dark:border-slate-800">
                <ProductTile category={cat} className="size-14 shrink-0" />
                <div className="min-w-0">
                  <p className="eyebrow">{label}</p>
                  {d ? (<><p className="truncate text-sm font-semibold">{d.brand} {d.model}</p>
                    <p className="num text-xs text-slate-500">{[d.specs.vramGb && `${d.specs.vramGb} GB`, d.specs.cores && `${d.specs.cores} cores`, d.specs.tdpWatts && `${d.specs.tdpWatts} W`].filter(Boolean).join(' · ')}</p></>)
                    : <p className="text-sm text-slate-500">Not chosen yet</p>}
                </div>
              </div>
            ))}
            <p className="mt-3 text-xs text-slate-500">Specifications come from the catalog (Wikipedia, CC BY-SA). Sockets and case sizes are not in it.</p>
          </Card>
        </aside>
      </div>
      <div className="mt-8 space-y-4" aria-live="polite">
        <ErrorNotice error={search.error} />
        {search.data && (
          <>
            <h2 className="text-2xl font-semibold tracking-tight">4. Recommended upgrades</h2>
            {search.data.notes.map((n) => <Notice key={n}>{n}</Notice>)}
            {search.data.options.length === 0 && <Notice>Nothing faster than your current part fits this budget with enough price data.</Notice>}
            <ul className="grid gap-4 md:grid-cols-2">
              {search.data.options.map((o, i) => (
                <li key={o.productId} className={`surface lift p-4 ${i === 0 ? 'border-brand-300 dark:border-brand-900' : ''}`}>
                  <div className="flex items-start gap-3">
                    <ProductTile category={part.toUpperCase()} className="size-16 shrink-0" />
                    <div className="min-w-0 flex-1">
                      {i === 0 && <p className="eyebrow">Biggest step up</p>}
                      <h3 className="font-semibold tracking-tight">{o.name}</h3>
                      <p className="num text-xl font-semibold">{money(o.priceCad)}</p>
                      <p className="text-xs text-slate-500">{o.priceBasis}</p>
                    </div>
                  </div>
                  <div className="mt-3">
                    <div className="mb-1 flex justify-between text-sm"><span>Theoretical speed vs yours</span><span className="num font-semibold text-good dark:text-[#7fd3a1]">+{o.upliftPercent}%</span></div>
                    <div className="grid grid-cols-[3.5rem_1fr] items-center gap-2 text-xs text-slate-500"><span>Yours</span><span className="h-2 rounded bg-slate-300 dark:bg-slate-600" style={{ width: `${(100 / (100 + maxUplift)) * 100}%` }} /></div>
                    <div className="mt-1 grid grid-cols-[3.5rem_1fr] items-center gap-2 text-xs text-slate-500"><span>This</span><span className="h-2 rounded bg-brand-600" style={{ width: `${((100 + o.upliftPercent) / (100 + maxUplift)) * 100}%` }} /></div>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-200 pt-3 text-sm dark:border-slate-800">
                    <div><dt className="text-xs text-slate-500">Cost per +1% speed</dt><dd className="num font-medium">{o.upliftPercent > 0 ? money(o.priceCad / o.upliftPercent) : 'n/a'}</dd></div>
                    <div><dt className="text-xs text-slate-500">Left in budget</dt><dd className="num font-medium">{money(Math.max(0, Number(budget) - o.priceCad))}</dd></div>
                  </dl>
                  <div className="mt-3"><FitSummary fit={o.compatibility} /></div>
                  <Link to={`/compare?ids=${pc[part]},${o.productId}&workload=${workload}`} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:underline dark:text-brand-300">Compare in detail<Icon name="arrow" size={14} /></Link>
                </li>
              ))}
            </ul>
            <p className="text-xs text-slate-500">Speed is a theoretical specification index, not a benchmark.</p>
          </>
        )}
      </div>
    </>
  )
}
