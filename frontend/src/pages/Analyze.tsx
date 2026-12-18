import { useMutation, useQuery } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ConditionForm, emptyCondition } from '../components/ConditionForm'
import { ProductSearch } from '../components/ProductSearch'
import { Badge, Button, Card, ErrorNotice, Field, Notice, PageHeader } from '../components/ui'
import { api, waitForJob } from '../lib/api'
import { decodeImport, money } from '../lib/format'
import { useSettings } from '../lib/settings'
import type { Check, Condition, Match, Parsed, Product } from '../lib/types'

const STEPS = ['Import listing', 'Verify product', 'Assess condition']

interface ImageResult {
  status: string
  analysis: { ocrText: string; quality: { issues: string[] } } | null
  matches: Match[]
  duplicates: { imageId: string }[]
}

export function Analyze() {
  const { dataset } = useSettings()
  const navigate = useNavigate()
  const [imported] = useState(() => decodeImport(window.location.hash))
  const { hash } = useLocation()
  const draft = useLocation().state as { text?: string; productId?: string; file?: File } | null
  const [step, setStep] = useState(draft?.productId ? 1 : 0)
  const [title, setTitle] = useState(imported?.title ?? '')
  const [text, setText] = useState(imported?.text ?? draft?.text ?? '')
  const [url, setUrl] = useState(imported?.url ?? '')
  const [price, setPrice] = useState(imported?.price ?? '')
  const [currency, setCurrency] = useState('CAD')
  const [productId, setProductId] = useState(draft?.productId ?? '')
  const [matches, setMatches] = useState<Match[]>([])
  const [condition, setCondition] = useState<Condition>(emptyCondition)
  const [workload, setWorkload] = useState('GAMING')
  const [budget, setBudget] = useState('')
  const [imageIds, setImageIds] = useState<string[]>(imported?.imageId ? [imported.imageId] : [])
  const [imageNotes, setImageNotes] = useState<string[]>([])

  const product = useQuery({ queryKey: ['product', productId], enabled: !!productId, queryFn: () => api<Product>(`/products/${productId}`) })
  const categories = useQuery({ queryKey: ['categories'], queryFn: () => api<{ category: string; checks: Check[] }[]>('/categories') })
  const checks = categories.data?.find((c) => c.category === product.data?.category)?.checks ?? []

  const parse = useMutation({
    mutationFn: () => api<{ extracted: Parsed; matches: Match[] }>('/listings/parse', { method: 'POST', json: { title: title || null, text } }),
    onSuccess: ({ extracted, matches: found }) => {
      setMatches(found)
      if (found[0] && found[0].confidence >= 0.75) setProductId(found[0].productId)
      if (!price && extracted.price != null) {
        setPrice(String(extracted.price))
        setCurrency(extracted.currency)
      }
      setCondition((current) => ({
        ...current,
        grade: current.grade === 'UNKNOWN' ? extracted.grade : current.grade,
        warrantyMonths: current.warrantyMonths ?? extracted.warrantyMonths,
        accessories: current.accessories.length ? current.accessories : extracted.accessories.filter((a) => a === 'original box'),
        batteryHealthPct: current.batteryHealthPct ?? extracted.batteryHealthPct,
        findings: { ...extracted.findings, ...current.findings },
      }))
      setStep(1)
    },
  })

  const upload = useMutation({
    mutationFn: async (file: File) => {
      const body = new FormData()
      body.append('file', file)
      const sent = await api<{ jobId: string; id: string }>('/images', { method: 'POST', body })
      await waitForJob(sent.jobId)
      return { id: sent.id, result: await api<ImageResult>(`/images/${sent.id}`) }
    },
    onSuccess: ({ id, result }) => {
      setImageIds((ids) => [...ids, id])
      const ocr = result.analysis?.ocrText ?? ''
      if (ocr && !text) setText(ocr)
      if (result.matches[0]) {
        setMatches(result.matches)
        if (result.matches[0].confidence >= 0.75) setProductId((current) => current || result.matches[0].productId)
      }
      setImageNotes([
        ...(result.analysis?.quality.issues ?? []),
        ...(ocr ? ['Text was read from the image. Check it for mistakes.'] : ['No text could be read from the image.']),
        ...(result.duplicates.length ? ['This photo closely matches one uploaded for another listing.'] : []),
      ])
    },
  })

  const started = useRef(false)
  useEffect(() => {
    // A screenshot chosen on the home page is read once, here.
    if (draft?.file && !started.current) {
      started.current = true
      upload.mutate(draft.file)
    }
  }, [draft, upload])

  const analyse = useMutation({
    mutationFn: async () => {
      const accepted = await api<{ jobId: string; reportId: string }>('/analyses', {
        method: 'POST',
        headers: { 'Idempotency-Key': crypto.randomUUID() },
        json: {
          productId, title: title || null, description: text || null,
          askingPrice: price ? Number(price) : null, currency, url: url || null,
          source: hash.includes('import=') ? 'browser-extension' : 'manual', region: null, dataset, condition,
          workload, budgetCad: budget ? Number(budget) : null, imageIds,
        },
      })
      await waitForJob(accepted.jobId)
      return accepted.reportId
    },
    onSuccess: (id) => navigate(`/reports/${id}`),
  })

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Analyze a listing" />
      <ol className="mb-6 flex gap-2 text-sm" aria-label="Progress">
        {STEPS.map((label, i) => (
          <li key={label} aria-current={i === step ? 'step' : undefined}
            className={`flex-1 rounded-lg border px-3 py-2 ${i === step ? 'border-brand-600 font-semibold' : 'border-slate-200 text-slate-500 dark:border-slate-800'}`}>
            {i + 1}. {label}
          </li>
        ))}
      </ol>

      {step === 0 && (
        <Card>
          <div className="space-y-4">
            {imported && <Notice tone="good">Imported from the browser extension. Check the details below.</Notice>}
            <Field label="Listing title">{(id) => <input id={id} className="input" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="ASUS TUF RTX 3080 10GB" />}</Field>
            <Field label="Listing description" hint="Paste the seller's text. It stays on this computer.">
              {(id) => <textarea id={id} className="input min-h-32" maxLength={20000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Like new, 6 months warranty, asking $420…" />}
            </Field>
            <Field label="Listing link (optional)" hint="Saved for reference only. SecondLife does not fetch marketplace pages.">
              {(id) => <input id={id} className="input" type="url" value={url} onChange={(e) => setUrl(e.target.value)} />}
            </Field>
            <Field label="Screenshot or photo (optional)" hint="JPEG, PNG or WebP, up to 8 MB.">
              {(id) => <input id={id} type="file" accept="image/jpeg,image/png,image/webp" className="block text-sm file:mr-3 file:rounded-md file:border file:border-slate-300 file:bg-transparent file:px-3 file:py-1.5 file:text-sm file:font-medium hover:file:bg-slate-100 dark:file:border-slate-700 dark:hover:file:bg-slate-800"
                onChange={(e) => e.target.files?.[0] && upload.mutate(e.target.files[0])} />}
            </Field>
            {upload.isPending && <Notice>Analyzing the image…</Notice>}
            {imageNotes.length > 0 && <Notice tone="warn"><ul>{imageNotes.map((n) => <li key={n}>{n}</li>)}</ul></Notice>}
            <ErrorNotice error={upload.error ?? parse.error} />
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => parse.mutate()} disabled={(!title && !text) || parse.isPending}>{parse.isPending ? 'Reading…' : 'Continue'}</Button>
              <Button variant="secondary" onClick={() => setStep(1)}>Enter details manually</Button>
            </div>
          </div>
        </Card>
      )}

      {step === 1 && (
        <Card>
          <div className="space-y-4">
            {matches.length > 0 && (
              <fieldset>
                <legend className="mb-2 text-sm font-medium">Suggested matches</legend>
                <div className="space-y-2">
                  {matches.map((m) => (
                    <label key={m.productId} className={`flex cursor-pointer items-center justify-between gap-3 rounded-lg border p-3 ${productId === m.productId ? 'border-brand-600' : 'border-slate-200 dark:border-slate-800'}`}>
                      <span className="flex items-center gap-3">
                        <input type="radio" name="match" checked={productId === m.productId} onChange={() => setProductId(m.productId)} />
                        <span><span className="block text-sm font-medium">{m.name}</span><span className="text-xs text-slate-500">{m.reasons.join('; ')}</span></span>
                      </span>
                      <Badge tone={m.confidence >= 0.75 ? 'good' : 'warn'}>{Math.round(m.confidence * 100)}% match</Badge>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <ProductSearch label={matches.length ? 'Or pick another product' : 'Product'} value={productId} onChange={setProductId} />
            <div className="grid gap-3 sm:grid-cols-[2fr_1fr]">
              <Field label="Asking price">{(id) => <input id={id} className="input" type="number" min="1" value={price} onChange={(e) => setPrice(e.target.value)} />}</Field>
              <Field label="Currency">{(id) => <select id={id} className="input" value={currency} onChange={(e) => setCurrency(e.target.value)}>{['CAD', 'USD', 'EUR', 'GBP'].map((c) => <option key={c}>{c}</option>)}</select>}</Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="What will you use it for?">
                {(id) => <select id={id} className="input" value={workload} onChange={(e) => setWorkload(e.target.value)}>
                  <option value="GAMING">Gaming</option><option value="PRODUCTIVITY">Productivity</option>
                  <option value="COMPUTE">Compute</option><option value="MACHINE_LEARNING">Machine learning</option>
                </select>}
              </Field>
              <Field label="Your budget (CAD, optional)">{(id) => <input id={id} className="input" type="number" min="1" value={budget} onChange={(e) => setBudget(e.target.value)} />}</Field>
            </div>
            {price === '' && <Notice tone="warn">Without an asking price there is no deal score.</Notice>}
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => setStep(0)}>Back</Button>
              <Button onClick={() => setStep(2)} disabled={!productId}>Confirm product</Button>
            </div>
          </div>
        </Card>
      )}

      {step === 2 && (
        <Card title={product.data ? `${product.data.brand} ${product.data.model}` : 'Condition'}>
          <p className="mb-4 text-sm text-slate-600 dark:text-slate-400">Record what the seller says. Leave anything you do not know as Unknown; you can verify it in person later.</p>
          <ConditionForm condition={condition} checks={checks} onChange={setCondition} provenance="SELLER_REPORTED" />
          <ErrorNotice error={analyse.error} />
          <div className="mt-4 flex gap-2">
            <Button variant="secondary" onClick={() => setStep(1)}>Back</Button>
            <Button onClick={() => analyse.mutate()} disabled={analyse.isPending}>{analyse.isPending ? 'Analyzing…' : `Get analysis${price ? ` for ${money(Number(price))}` : ''}`}</Button>
          </div>
        </Card>
      )}
    </div>
  )
}
