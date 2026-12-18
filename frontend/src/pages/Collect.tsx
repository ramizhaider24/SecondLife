import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ProductSearch } from '../components/ProductSearch'
import { Button, Card, ErrorNotice, Field, Notice, PageHeader } from '../components/ui'
import { api, waitForJob } from '../lib/api'
import { decodeCollection, titleCase } from '../lib/format'
import type { Match } from '../lib/types'

interface Preview { title: string; price: number; currency: string; condition: string; kind: string; matches: Match[] }
interface Row extends Preview { productId: string; use: boolean; url?: string }

const GRADES = ['UNKNOWN', 'NEW_SEALED', 'LIKE_NEW', 'GOOD', 'FAIR', 'POOR', 'FOR_PARTS']

export default function Collect() {
  const [params] = useSearchParams()
  const wanted = params.get('product') ?? ''
  const client = useQueryClient()
  const [handed] = useState(() => decodeCollection(window.location.hash))
  const [text, setText] = useState(() => handed.map((h) => `${h.title.replace(/\n/g, ' ')} $${h.price}`).join('\n'))
  const [rows, setRows] = useState<Row[]>([])
  const [saved, setSaved] = useState('')
  const [target, setTarget] = useState('')

  const read = useMutation({
    mutationFn: () => api<Preview[]>('/comparables/preview', { method: 'POST', json: { text } }),
    onSuccess: (found) => {
      setSaved('')
      setRows(found.map((row) => {
        const best = row.matches[0] && row.matches[0].confidence >= 0.75 ? row.matches[0].productId : ''
        const url = handed.find((h) => row.title === h.title)?.url
        // With a product in mind, rows that look like something else start unticked.
        return { ...row, url, productId: best || wanted, use: wanted ? best === wanted : !!best }
      }))
    },
  })

  const screenshot = useMutation({
    mutationFn: async (file: File) => {
      const body = new FormData()
      body.append('file', file)
      const sent = await api<{ jobId: string; id: string }>('/images', { method: 'POST', body })
      await waitForJob(sent.jobId)
      return (await api<{ analysis: { ocrText: string } | null }>(`/images/${sent.id}`)).analysis?.ocrText ?? ''
    },
    onSuccess: (ocr) => setText((current) => [current, ocr].filter(Boolean).join('\n')),
  })

  const update = (index: number, change: Partial<Row>) => setRows((all) => all.map((r, i) => (i === index ? { ...r, ...change } : r)))
  const chosen = rows.filter((r) => r.use && r.productId)

  const save = useMutation({
    mutationFn: async () => {
      let added = 0
      for (const row of chosen) {
        const result = await api<{ added: boolean }>(`/products/${row.productId}/observations`, {
          method: 'POST',
          json: { price: row.price, currency: row.currency, condition: row.condition, kind: row.kind, source: 'collected by you', url: row.url },
        })
        if (result.added) added++
      }
      return added
    },
    onSuccess: (added) => {
      setSaved(`Saved ${added} new price${added === 1 ? '' : 's'}. ${chosen.length - added} were already saved.`)
      setRows([])
      void client.invalidateQueries()
    },
  })

  return (
    <>
      <PageHeader title="Add prices" lead="Copy a page of search results, paste it here, and check the rows. Valuations use what you save." />
      <Card>
        <Field label="Pasted listings (titles and prices)">{(id) => (
          <textarea id={id} className="input" rows={8} maxLength={50000} value={text} onChange={(e) => setText(e.target.value)}
            placeholder={'RTX 3080 10GB - $420\niPhone 13 128GB\n$300'} />
        )}</Field>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button onClick={() => read.mutate()} disabled={!text.trim() || read.isPending}>Read prices</Button>
          <label className="text-sm">Or add a screenshot{' '}
            <input type="file" className="file:mr-3 file:rounded-md file:border file:border-slate-300 file:bg-transparent file:px-3 file:py-1.5 file:text-sm file:font-medium dark:file:border-slate-700" accept="image/png,image/jpeg,image/webp" onChange={(e) => e.target.files?.[0] && screenshot.mutate(e.target.files[0])} />
          </label>
          {screenshot.isPending && <span role="status" className="text-sm">Reading the image…</span>}
        </div>
      </Card>
      <div className="mt-5 space-y-4" aria-live="polite">
        <ErrorNotice error={read.error ?? screenshot.error ?? save.error} />
        {saved && <Notice>{saved}</Notice>}
        {read.data && read.data.length === 0 && <Notice tone="warn">No title with a price was found. Each price needs a title beside, above or below it.</Notice>}
        {rows.length > 0 && (
          <Card title={`Check ${rows.length} row${rows.length === 1 ? '' : 's'}`}>
            {rows.some((r) => !r.productId) && (
              <ProductSearch label="Product for rows that were not recognised" value={target}
                onChange={(id) => { setTarget(id); setRows((all) => all.map((r) => (r.matches.length === 0 || !r.productId ? { ...r, productId: id, use: !!id } : r))) }} />
            )}
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {rows.map((row, i) => (
                <li key={i} className="flex flex-wrap items-center gap-3 py-2 text-sm">
                  <input type="checkbox" aria-label={`Include ${row.title}`} checked={row.use} disabled={!row.productId} onChange={(e) => update(i, { use: e.target.checked })} />
                  <span className="min-w-48 flex-1">{row.title}<br /><span className="text-xs text-slate-500">
                    {row.matches.find((m) => m.productId === row.productId)?.name ?? (row.productId ? 'your chosen product' : 'not recognised')}</span></span>
                  <span className="font-semibold">{row.currency} {row.price}</span>
                  {row.matches.length > 1 && (
                    <select className="input max-w-56" aria-label={`Product for ${row.title}`} value={row.productId} onChange={(e) => update(i, { productId: e.target.value, use: !!e.target.value })}>
                      <option value="">Skip</option>
                      {row.matches.map((m) => <option key={m.productId} value={m.productId}>{m.name}</option>)}
                    </select>
                  )}
                  <select className="input max-w-36" aria-label={`Condition of ${row.title}`} value={row.condition} onChange={(e) => update(i, { condition: e.target.value })}>
                    {GRADES.map((g) => <option key={g} value={g}>{titleCase(g)}</option>)}
                  </select>
                  <select className="input max-w-28" aria-label={`Price type of ${row.title}`} value={row.kind} onChange={(e) => update(i, { kind: e.target.value })}>
                    <option value="ASKING">Asking</option><option value="SOLD">Sold</option>
                  </select>
                </li>
              ))}
            </ul>
            <Button className="mt-3" onClick={() => save.mutate()} disabled={!chosen.length || save.isPending}>
              {save.isPending ? 'Saving…' : `Save ${chosen.length} price${chosen.length === 1 ? '' : 's'}`}
            </Button>
          </Card>
        )}
      </div>
    </>
  )
}
