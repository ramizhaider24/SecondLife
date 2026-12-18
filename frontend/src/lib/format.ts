export const money = (value: number | null | undefined) =>
  value == null ? '—' : new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', maximumFractionDigits: 0 }).format(value)

export const titleCase = (value: string) =>
  value.toLowerCase().replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())

/** Reads a listing handed over in the URL fragment by the browser extension. */
export function decodeImport(hash: string): { title?: string; text?: string; price?: string; url?: string; imageId?: string } | null {
  const match = /(?:^#|&)import=([A-Za-z0-9_-]+)/.exec(hash)
  if (!match) return null
  try {
    const binary = atob(match[1].replace(/-/g, '+').replace(/_/g, '/'))
    const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0))))
    if (typeof data !== 'object' || data === null) return null
    const pick = (key: string, max: number) => (typeof data[key] === 'string' ? (data[key] as string).slice(0, max) : undefined)
    return { title: pick('title', 200), text: pick('text', 20000), price: pick('price', 20), url: pick('url', 2000), imageId: pick('imageId', 80) }
  } catch {
    return null
  }
}

/** Listings collected by the browser extension, handed over in the URL fragment. */
export function decodeCollection(hash: string): { title: string; price: string; url?: string }[] {
  const match = /(?:^#|&)collect=([A-Za-z0-9_-]+)/.exec(hash)
  if (!match) return []
  try {
    const binary = atob(match[1].replace(/-/g, '+').replace(/_/g, '/'))
    const data: unknown = JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0))))
    if (!Array.isArray(data)) return []
    return data.slice(0, 100)
      .filter((d) => typeof d?.title === 'string' && /^\d+(\.\d+)?$/.test(String(d?.price)))
      .map((d) => ({ title: String(d.title).slice(0, 200), price: String(d.price), url: typeof d.url === 'string' && /^https?:/.test(d.url) ? d.url.slice(0, 2000) : undefined }))
  } catch {
    return []
  }
}
