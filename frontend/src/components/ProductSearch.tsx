import { useQuery } from '@tanstack/react-query'
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { api } from '../lib/api'
import { titleCase } from '../lib/format'
import type { ProductSummary } from '../lib/types'
import { Icon } from './icons'

interface Page { items: ProductSummary[]; total: number }

/** "rtx3080ti" becomes "rtx 3080 ti": people often type model names without spaces. */
export const normalise = (q: string) => q.toLowerCase().replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2').replace(/\s+/g, ' ').trim()

const within1 = (a: string, b: string) => {
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  let j = 0
  let edits = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue }
    if (++edits > 1) return false
    if (a.length > b.length) i++
    else if (a.length < b.length) j++
    else { i++; j++ }
  }
  return edits + (a.length - i) + (b.length - j) <= 1
}

/** Tolerant match for one typed word: a word that starts with it, or differs by one typo. */
export function fuzzyWord(word: string, name: string): boolean {
  const words = name.toLowerCase().split(/[^a-z0-9]+/)
  return words.some((w) => w.startsWith(word) || (word.length >= 4 && within1(word, w.slice(0, word.length)) ))
}

async function search(query: string, category?: string): Promise<Page> {
  const q = normalise(query)
  const cat = category ? `&category=${category}` : ''
  const first = await api<Page>(`/products?limit=40&query=${encodeURIComponent(q)}${cat}`)
  if (first.items.length > 0 || q.length < 3) return first
  // Nothing matched exactly: fetch on the longest word and keep names that match the other words loosely.
  const words = q.split(' ')
  const lead = [...words].sort((a, b) => b.length - a.length)[0]
  const wide = await api<Page>(`/products?limit=500&query=${encodeURIComponent(lead.slice(0, Math.max(3, lead.length - 1)))}${cat}`)
  const items = wide.items.filter((p) => words.every((w) => fuzzyWord(w, p.name))).slice(0, 40)
  return { items, total: items.length }
}

function Highlight({ text, query }: { text: string; query: string }): ReactNode {
  const words = normalise(query).split(' ').filter((w) => w.length > 0)
  if (!words.length) return text
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'ig')
  return text.split(re).map((part, i) => (i % 2 ? <mark key={i} className="bg-transparent font-semibold text-brand-700 dark:text-brand-300">{part}</mark> : part))
}

/** A searchable, keyboard-operable product picker (WAI-ARIA combobox with a listbox popup). */
export function ProductSearch({ label = 'Product', value, onChange, category, placeholder = 'Search by model, e.g. 3080 or Ryzen 5600', optional = false, hint }: {
  label?: string
  value: string
  onChange: (id: string) => void
  category?: string
  placeholder?: string
  optional?: boolean
  hint?: string
}) {
  const uid = useId()
  const listId = `${uid}-list`
  const root = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [typed, setTyped] = useState('')
  const [active, setActive] = useState(0)

  useEffect(() => {
    const t = setTimeout(() => setTyped(text), 140)
    return () => clearTimeout(t)
  }, [text])

  const results = useQuery({ queryKey: ['combo', category ?? '', typed], enabled: open, queryFn: () => search(typed, category), placeholderData: (prev) => prev, staleTime: 30_000 })
  // One group per category (first appearance order); keyboard order follows the displayed order.
  const items = useMemo(() => {
    const raw = results.data?.items ?? []
    if (category) return raw
    const order = [...new Set(raw.map((p) => p.category))]
    return order.flatMap((c) => raw.filter((p) => p.category === c))
  }, [results.data, category])
  const selected = useQuery({ queryKey: ['product-name', value], enabled: !!value, queryFn: () => api<{ brand: string; model: string; category: string }>(`/products/${value}`), staleTime: 300_000 })
  const selectedName = selected.data ? `${selected.data.brand} ${selected.data.model}`.replace(/^(\S+) \1/i, '$1') : value

  const groups = useMemo(() => {
    const out: { category: string; items: { p: ProductSummary; index: number }[] }[] = []
    items.forEach((p, index) => {
      let g = out[out.length - 1]
      if (!g || g.category !== p.category) { g = { category: p.category, items: [] }; out.push(g) }
      g.items.push({ p, index })
    })
    return out
  }, [items])

  useEffect(() => setActive(0), [typed, open])
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  useEffect(() => { document.getElementById(`${uid}-o${active}`)?.scrollIntoView({ block: 'nearest' }) }, [active, uid])

  const choose = (p: ProductSummary) => { onChange(p.id); setOpen(false); setText(''); setTyped('') }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) setOpen(true); else setActive((a) => Math.min(items.length - 1, a + 1)) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)) }
    else if (e.key === 'Home' && open) { e.preventDefault(); setActive(0) }
    else if (e.key === 'End' && open) { e.preventDefault(); setActive(Math.max(0, items.length - 1)) }
    else if (e.key === 'Enter' && open && items[active]) { e.preventDefault(); choose(items[active]) }
    else if (e.key === 'Escape' && open) { e.preventDefault(); setOpen(false) }
    else if (e.key === 'Tab') setOpen(false)
  }

  return (
    <div ref={root} className="relative">
      <label htmlFor={`${uid}-in`} className="mb-1.5 flex items-baseline justify-between text-[0.8125rem] font-medium text-slate-700 dark:text-slate-300">
        <span>{label}</span>{optional && <span className="text-xs font-normal text-slate-500">Optional</span>}
      </label>
      <div className="relative">
        <Icon name="search" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input ref={input} id={`${uid}-in`} role="combobox" aria-expanded={open} aria-controls={listId} aria-autocomplete="list" aria-haspopup="listbox"
          aria-activedescendant={open && items[active] ? `${uid}-o${active}` : undefined} autoComplete="off" spellCheck={false}
          className="input pl-9 pr-9" placeholder={placeholder}
          value={open ? text : value ? selectedName : ''}
          onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
          onChange={(e) => { setText(e.target.value); setOpen(true) }} onKeyDown={onKey} />
        {value && !open ? (
          <button type="button" aria-label={`Clear ${label.toLowerCase()}`} onClick={() => { onChange(''); input.current?.focus() }}
            className="absolute right-1.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"><Icon name="x" size={15} /></button>
        ) : (
          <Icon name="chevron" size={16} className={`pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        )}
      </div>
      {hint && <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{hint}</p>}
      {open && (
        <div className="surface absolute left-0 right-0 z-30 mt-1.5 animate-pop overflow-hidden shadow-lg">
          <ul id={listId} role="listbox" aria-label={`${label} results`} className="max-h-72 overflow-auto py-1">
            {groups.map((g) => (
              <li key={g.category} role="presentation">
                {!category && <div className="sticky top-0 bg-slate-50/95 px-3 py-1 text-[0.6875rem] font-semibold uppercase tracking-wider text-slate-500 backdrop-blur dark:bg-slate-900/95">{titleCase(g.category)}</div>}
                <ul role="presentation">
                  {g.items.map(({ p, index }) => (
                    <li key={p.id} id={`${uid}-o${index}`} role="option" aria-selected={p.id === value}
                      onMouseDown={(e) => e.preventDefault()} onClick={() => choose(p)} onMouseMove={() => setActive(index)}
                      className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm ${index === active ? 'bg-brand-50 dark:bg-slate-800' : ''}`}>
                      <span className="min-w-0"><span className="block truncate"><Highlight text={p.name} query={typed} /></span>
                        <span className="block truncate text-xs text-slate-500">{p.brand}{p.launchMsrpUsd ? ` · launched at US$${p.launchMsrpUsd}` : ''}</span></span>
                      {p.id === value && <Icon name="check" size={15} className="text-brand-600" />}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
            {results.isFetching && items.length === 0 && <li role="presentation" className="px-3 py-4 text-center text-sm text-slate-500" aria-live="polite">Searching…</li>}
            {!results.isFetching && !results.error && items.length === 0 && (
              <li role="presentation" className="px-4 py-6 text-center text-sm text-slate-600 dark:text-slate-400">
                <Icon name="search" size={20} className="mx-auto mb-1.5 text-slate-400" />
                No product matches “{typed}”.<br /><span className="text-xs">Try fewer words, or just the model number.</span>
              </li>
            )}
            {results.error && <li role="presentation" className="px-3 py-4 text-center text-sm text-bad">Search is unavailable right now.</li>}
          </ul>
          {results.data && results.data.total > items.length && (
            <p className="border-t border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-900" aria-live="polite">Showing {items.length} of {results.data.total.toLocaleString()}. Keep typing to narrow it down.</p>
          )}
        </div>
      )}
    </div>
  )
}
