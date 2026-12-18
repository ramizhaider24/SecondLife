import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Dialog } from 'radix-ui'
import { useState } from 'react'
import { Icon } from '../components/icons'
import { Badge, Button, Card, ErrorNotice, Field, Notice, PageHeader } from '../components/ui'
import { api } from '../lib/api'
import { useSettings } from '../lib/settings'

interface Sources {
  registry: { name: string; url: string; license: string; access: string; refresh: string; fields: string; limitations: string; freshness: string }[]
  catalogQuality: { products: number; byCategoryBrand: Record<string, number> }
  fx: { date: string; source: string }
}
export default function Settings() {
  const { dataset, setDataset } = useSettings()
  const client = useQueryClient()
  const total = useQuery({ queryKey: ['catalog-total'], queryFn: () => api<{ total: number }>('/products?limit=1') })
  const sources = useQuery({ queryKey: ['sources'], queryFn: () => api<Sources>('/datasources') })
  const seed = useMutation({ mutationFn: () => api<{ added: number; notice: string }>('/demo/seed', { method: 'POST' }), onSuccess: () => { setDataset('DEMO'); client.invalidateQueries() } })
  const erase = useMutation({ mutationFn: () => api<{ records: number; files: number }>('/data?confirm=DELETE', { method: 'DELETE' }), onSuccess: () => client.invalidateQueries() })
  const [confirm, setConfirm] = useState('')
  const SECTIONS = [['preferences', 'Preferences'], ['data', 'Data management'], ['sources', 'Sources and licensing'], ['privacy', 'Privacy']]
  return (
    <>
      <PageHeader eyebrow="Settings" title="Settings and data" lead="How the app behaves, what it stores, and where its numbers come from." />
      <div className="grid gap-8 lg:grid-cols-[13rem_1fr]">
        <nav aria-label="Settings sections" className="min-w-0 lg:sticky lg:top-24 lg:self-start">
          <ul className="flex gap-1 overflow-x-auto lg:flex-col">
            {SECTIONS.map(([id, label]) => <li key={id}><a href={`#${id}`} className="block whitespace-nowrap rounded-lg px-3 py-2 text-sm text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white">{label}</a></li>)}
          </ul>
        </nav>
        <div className="min-w-0 space-y-6">
          <section id="preferences" className="scroll-mt-24 space-y-4" aria-labelledby="h-pref">
            <h2 id="h-pref" className="text-xl font-semibold tracking-tight">Preferences</h2>
            <Card title="Price data" icon="tag">
              <label className="flex cursor-pointer items-start gap-3">
                <input type="checkbox" className="mt-1 size-4" checked={dataset === 'DEMO'} onChange={(e) => setDataset(e.target.checked ? 'DEMO' : 'REAL')} />
                <span className="text-sm"><span className="font-medium">Use demonstration data</span><br /><span className="text-slate-600 dark:text-slate-400">Synthetic prices for trying the app, kept separate from anything you import. Everything shown is labelled Demo.</span></span>
              </label>
              <Button className="mt-4" variant="secondary" icon="upload" onClick={() => seed.mutate()} disabled={seed.isPending}>{seed.isPending ? 'Loading…' : 'Load demonstration data'}</Button>
              {seed.data && <div className="mt-3"><Notice tone="good">Added {seed.data.added} synthetic observations.</Notice></div>}
              <ErrorNotice error={seed.error} />
            </Card>
          </section>

          <section id="data" className="scroll-mt-24 space-y-4" aria-labelledby="h-data">
            <h2 id="h-data" className="text-xl font-semibold tracking-tight">Data management</h2>
            <Card title="Export or erase" icon="box">
              <p className="mb-4 text-sm text-slate-600 dark:text-slate-400">Reports, comparables you added, watchlist, portfolio and uploaded images live on this computer. Export them as one JSON file, or erase everything.</p>
              <div className="flex flex-wrap items-center gap-3">
                <a className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium shadow-sm hover:border-slate-400 dark:border-slate-700 dark:bg-slate-900" href="/api/v1/data/export" download="secondlife-export.json"><Icon name="upload" size={16} className="rotate-180" />Export everything</a>
                <Dialog.Root onOpenChange={() => setConfirm('')}>
                  <Dialog.Trigger asChild><Button variant="danger" icon="trash">Delete all local data</Button></Dialog.Trigger>
                  <Dialog.Portal>
                    <Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/55 backdrop-blur-[2px]" />
                    <Dialog.Content className="surface fixed left-1/2 top-1/2 z-50 w-[90vw] max-w-md -translate-x-1/2 -translate-y-1/2 animate-pop p-6 shadow-lg">
                      <Dialog.Title className="text-lg font-semibold tracking-tight">Delete all local data?</Dialog.Title>
                      <Dialog.Description className="my-2 text-sm text-slate-600 dark:text-slate-400">Reports, comparables, watchlist, portfolio and uploads are permanently removed. This cannot be undone.</Dialog.Description>
                      <Field label="Type DELETE to confirm">{(id) => <input id={id} className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />}</Field>
                      <div className="mt-5 flex justify-end gap-2">
                        <Dialog.Close asChild><Button variant="secondary">Cancel</Button></Dialog.Close>
                        <Dialog.Close asChild><Button variant="danger" disabled={confirm !== 'DELETE'} onClick={() => erase.mutate()}>Delete</Button></Dialog.Close>
                      </div>
                    </Dialog.Content>
                  </Dialog.Portal>
                </Dialog.Root>
              </div>
              {erase.data && <div className="mt-3"><Notice tone="good">Deleted {erase.data.records} records and {erase.data.files} files.</Notice></div>}
              <ErrorNotice error={erase.error} />
            </Card>
          </section>

          <section id="sources" className="scroll-mt-24 space-y-4" aria-labelledby="h-src">
            <h2 id="h-src" className="text-xl font-semibold tracking-tight">Sources and licensing</h2>
            <ErrorNotice error={sources.error} />
            {sources.data && <p className="text-sm text-slate-600 dark:text-slate-400"><strong className="text-slate-900 dark:text-slate-100">{total.data?.total?.toLocaleString() ?? '…'}</strong> catalog products ({sources.data.catalogQuality.products} GPUs and CPUs from Wikipedia; the rest from device pages, public sales records, invented DEMO parts and, only if you built it yourself with ./sl data --with-opendb, BuildCores OpenDB). Exchange rates from {sources.data.fx.source}, {sources.data.fx.date}.</p>}
            <div className="grid gap-4 md:grid-cols-2">
              {sources.data?.registry.map((s) => (
                <article key={s.name} className="surface flex flex-col p-4">
                  <h3 className="font-semibold tracking-tight">{s.name}</h3>
                  <p className="mt-1"><Badge tone={/NC/.test(s.license) ? 'warn' : 'neutral'}>{s.license}</Badge></p>
                  <p className="mt-2 text-sm">{s.fields}</p>
                  <p className="mt-auto pt-3 text-xs text-slate-500">Limits: {s.limitations}. {s.refresh ? `Refresh: ${s.refresh}.` : ''}</p>
                </article>
              ))}
            </div>
          </section>

          <section id="privacy" className="scroll-mt-24 space-y-4" aria-labelledby="h-priv">
            <h2 id="h-priv" className="text-xl font-semibold tracking-tight">Privacy</h2>
            <Card title="What stays where" icon="shield">
              <ul className="space-y-2 text-sm">
                <li className="flex gap-2"><Icon name="check" size={16} className="mt-0.5 text-good" />Everything runs and is stored on this computer. There are no accounts and no analytics.</li>
                <li className="flex gap-2"><Icon name="check" size={16} className="mt-0.5 text-good" />Listing links are saved for your reference only. The app never fetches marketplace pages.</li>
                <li className="flex gap-2"><Icon name="check" size={16} className="mt-0.5 text-good" />Fonts and images are served by the app itself; no third-party requests are made by the interface.</li>
                <li className="flex gap-2"><Icon name="info" size={16} className="mt-0.5 text-slate-500" />Your computer description on the Upgrade page is kept in this browser (local storage). Erasing data does not clear it; clear site data in the browser to do that.</li>
              </ul>
            </Card>
          </section>
        </div>
      </div>
    </>
  )
}
