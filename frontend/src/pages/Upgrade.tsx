import { useMutation } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { FitSummary, type Fit } from '../components/Compatibility'
import { ProductSearch } from '../components/ProductSearch'
import { Button, Card, ErrorNotice, Field, Notice, PageHeader } from '../components/ui'
import { api } from '../lib/api'
import { money } from '../lib/format'
import { useSettings } from '../lib/settings'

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
  const text = (key: string, label: string, type = 'text', hint?: string) => (
    <Field label={label} hint={hint}>{(id) => <input id={id} className="input" type={type} value={pc[key] ?? ''} onChange={(e) => set(key, e.target.value.trim())} />}</Field>
  )
  return (
    <>
      <PageHeader title="Upgrade advisor" lead="Describe your PC once. It is stored in this browser." />
      <form className="space-y-5" onSubmit={(e: FormEvent) => { e.preventDefault(); search.mutate() }}>
        <Card title="Your computer">
          <div className="grid gap-4 sm:grid-cols-2">
            <ProductSearch label="Current GPU" category="GPU" value={pc.gpu ?? ''} onChange={(v) => set('gpu', v)} />
            <ProductSearch label="Current CPU" category="CPU" value={pc.cpu ?? ''} onChange={(v) => set('cpu', v)} />
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {text('socket', 'Motherboard socket', 'text', 'e.g. AM4, LGA1700')}
            {text('chipset', 'Chipset', 'text', 'e.g. B550')}
            {text('ramType', 'RAM type', 'text', 'DDR4 or DDR5')}
            {text('psu', 'Power supply (W)', 'number')}
            {text('caseLength', 'Case GPU clearance (mm)', 'number')}
          </div>
        </Card>
        <Card title="Upgrade goal">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Replace">{(id) => <select id={id} className="input" value={part} onChange={(e) => setPart(e.target.value as 'gpu' | 'cpu')}><option value="gpu">Graphics card</option><option value="cpu">Processor</option></select>}</Field>
            <Field label="Budget (CAD)">{(id) => <input id={id} className="input" type="number" min="1" required value={budget} onChange={(e) => setBudget(e.target.value)} />}</Field>
            <Field label="Workload">{(id) => <select id={id} className="input" value={workload} onChange={(e) => setWorkload(e.target.value)}><option value="GAMING">Gaming</option><option value="PRODUCTIVITY">Productivity</option><option value="COMPUTE">Compute</option><option value="MACHINE_LEARNING">Machine learning</option></select>}</Field>
          </div>
          <Button type="submit" className="mt-4" disabled={!pc[part] || search.isPending}>Find upgrades</Button>
        </Card>
      </form>
      <div className="mt-5 space-y-3">
        <ErrorNotice error={search.error} />
        {search.data?.notes.map((n) => <Notice key={n}>{n}</Notice>)}
        {search.data?.options.map((o) => (
          <Card key={o.productId}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><h2 className="font-semibold">{o.name}</h2><p className="text-sm">+{o.upliftPercent}% for {money(o.priceCad)} <span className="text-xs text-slate-500">({o.priceBasis})</span></p></div>
              <FitSummary fit={o.compatibility} />
            </div>
          </Card>
        ))}
      </div>
    </>
  )
}
