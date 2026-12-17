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
