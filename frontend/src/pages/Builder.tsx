import { useMutation, useQuery } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { FitSummary, type Fit } from '../components/Compatibility'
import { ProductSearch } from '../components/ProductSearch'
import { Button, Card, ErrorNotice, Field, Notice, PageHeader } from '../components/ui'
import { api } from '../lib/api'
import { money, titleCase } from '../lib/format'
import { useSettings } from '../lib/settings'

interface Part { id: string; category: string; name: string; priceCad: number | null }
interface Result { status: string; solveMillis: number; notes: string[]; builds: { parts: Part[]; totalCad: number; score: number; compatibility: Fit }[] }

export default function Builder() {
  const { dataset } = useSettings()
  const demo = useQuery({ queryKey: ['demo-parts'], queryFn: () => api<{ notice: string; parts: Part[] }>('/builder/parts') })
  const [prices, setPrices] = useState<Record<string, string>>({})
  const [budget, setBudget] = useState('1500')
  const [workload, setWorkload] = useState('GAMING')
  const [minRam, setMinRam] = useState('16')
  const [maxLength, setMaxLength] = useState('')
  const [picked, setPicked] = useState('')
  const [pickedPrice, setPickedPrice] = useState('')
  const [mine, setMine] = useState<Part[]>([])
  const listed = [...(dataset === 'DEMO' ? demo.data?.parts ?? [] : []), ...mine]
  const parts = listed.map((p) => ({ ...p, priceCad: prices[p.id] === undefined ? p.priceCad : prices[p.id] === '' ? null : Number(prices[p.id]) }))
  const addPart = async () => {
    const product = await api<{ id: string; category: string; brand: string; model: string }>(`/products/${picked}`)
    setMine((all) => [...all.filter((p) => p.id !== product.id), { id: product.id, category: product.category, name: `${product.brand} ${product.model}`, priceCad: Number(pickedPrice) }])
    setPicked('')
    setPickedPrice('')
  }
  const build = useMutation({
    mutationFn: () => api<Result>('/builder', { method: 'POST', json: { budgetCad: Number(budget), workload, dataset, parts, minimumRamGb: minRam ? Number(minRam) : null, maxGpuLengthMm: maxLength ? Number(maxLength) : null, alternatives: 3 } }),
  })
  return (
    <>
      <PageHeader title="Budget PC builder" lead="A constraint solver picks compatible parts that maximise estimated performance within your budget." />
      <form className="space-y-5" onSubmit={(e: FormEvent) => { e.preventDefault(); build.mutate() }}>
        <Card>
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Budget (CAD)">{(id) => <input id={id} className="input" type="number" min="1" required value={budget} onChange={(e) => setBudget(e.target.value)} />}</Field>
            <Field label="Workload">{(id) => <select id={id} className="input" value={workload} onChange={(e) => setWorkload(e.target.value)}>{['GAMING', 'PRODUCTIVITY', 'COMPUTE', 'MACHINE_LEARNING'].map((w) => <option key={w} value={w}>{titleCase(w)}</option>)}</select>}</Field>
            <Field label="Minimum RAM (GB)">{(id) => <input id={id} className="input" type="number" value={minRam} onChange={(e) => setMinRam(e.target.value)} />}</Field>
            <Field label="Max GPU length (mm)">{(id) => <input id={id} className="input" type="number" value={maxLength} onChange={(e) => setMaxLength(e.target.value)} />}</Field>
          </div>
          <Button type="submit" className="mt-4" disabled={build.isPending}>{build.isPending ? 'Solving…' : 'Build'}</Button>
        </Card>
        <Card title="Parts you are considering">
          {dataset === 'DEMO' && <Notice tone="warn">{demo.data?.notice}</Notice>}
          <p className="my-2 text-sm">Add each motherboard, memory kit, drive, power supply and case with the price you found. CPUs and GPUs with saved prices are included automatically.</p>
          <div className="grid items-end gap-3 sm:grid-cols-[2fr_1fr_auto]">
            <ProductSearch label="Part" value={picked} onChange={setPicked} />
            <Field label="Price (CAD)">{(id) => <input id={id} className="input" type="number" min="1" value={pickedPrice} onChange={(e) => setPickedPrice(e.target.value)} />}</Field>
            <Button type="button" disabled={!picked || !pickedPrice} onClick={() => void addPart()}>Add part</Button>
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {parts.map((p) => (
              <label key={p.id} className="flex items-center justify-between gap-3 text-sm">
                <span>{p.name}</span>
                <input className="input max-w-28 shrink-0" type="number" min="0" aria-label={`Price of ${p.name}`} value={prices[p.id] ?? String(p.priceCad ?? '')} onChange={(e) => setPrices({ ...prices, [p.id]: e.target.value })} />
              </label>
            ))}
          </div>
        </Card>
      </form>
      <div className="mt-5 space-y-4" aria-live="polite">
        <ErrorNotice error={build.error} />
        {build.data?.notes.map((n) => <Notice key={n}>{n}</Notice>)}
        {build.data && build.data.builds.length === 0 && <Notice tone="warn">No compatible build fits: {build.data.status}</Notice>}
        {build.data?.builds.map((b, i) => (
          <Card key={i} title={`Option ${i + 1}: ${money(b.totalCad)} · performance score ${b.score}`}>
            <ul className="mb-3 space-y-1 text-sm">
              {b.parts.map((p) => <li key={p.id} className="flex justify-between gap-3"><span><span className="mr-2 text-xs text-slate-500">{titleCase(p.category)}</span>{p.name}</span><span>{money(p.priceCad)}</span></li>)}
            </ul>
            <FitSummary fit={b.compatibility} />
          </Card>
        ))}
        {build.data && <p className="text-xs text-slate-500">Solved in {build.data.solveMillis} ms.</p>}
      </div>
    </>
  )
}
