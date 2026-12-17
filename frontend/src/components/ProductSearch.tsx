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
  const selectedMissing = value && !items.some((p) => p.id === value)
  return (
    <Field label={label}>
      {(id) => (
        <div className="space-y-2">
          <input className="input" type="search" aria-label={`Filter ${label.toLowerCase()}`} placeholder="Filter, e.g. 3080 or 5600X"
            value={query} onChange={(e) => setQuery(e.target.value)} />
          <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value)}>
            <option value="">Choose a product ({items.length})</option>
            {selectedMissing && <option value={value}>{value}</option>}
            {items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
      )}
    </Field>
  )
}
