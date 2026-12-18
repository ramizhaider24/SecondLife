import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { api } from '../lib/api'
import type { ProductSummary } from '../lib/types'
import { Field } from './ui'

/** Type to filter the catalog, then choose from the list. */
export function ProductSearch({ label = 'Product', value, onChange, category }: {
  label?: string
  value: string
  onChange: (id: string) => void
  category?: string
}) {
  const [query, setQuery] = useState('')
  const results = useQuery({
    queryKey: ['products', query, category],
    queryFn: () => api<{ items: ProductSummary[] }>(
      `/products?limit=500&query=${encodeURIComponent(query)}${category ? `&category=${category}` : ''}`),
  })
  const items = results.data?.items ?? []
  const selected = useQuery({ queryKey: ['product-name', value], enabled: !!value && !items.some((p) => p.id === value), queryFn: () => api<{ brand: string; model: string }>(`/products/${value}`) })
  const selectedMissing = value && !items.some((p) => p.id === value)
  return (
    <Field label={label}>
      {(id) => (
        <div className="grid gap-2 sm:grid-cols-[1fr_1.4fr]">
          <input className="input" type="search" aria-label={`Filter ${label.toLowerCase()}`} placeholder="Type to filter"
            value={query} onChange={(e) => setQuery(e.target.value)} />
          <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
            <option value="">Choose a product ({items.length})</option>
            {selectedMissing && <option value={value}>{selected.data ? `${selected.data.brand} ${selected.data.model}` : value}</option>}
            {items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
      )}
    </Field>
  )
}
