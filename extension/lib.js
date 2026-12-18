export const APP = 'http://127.0.0.1:8088'
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024
const TYPES = ['image/jpeg', 'image/png', 'image/webp']

/** The fragment is never sent to any server, so listing text stays in the browser. */
export function importUrl(listing) {
  const bytes = new TextEncoder().encode(JSON.stringify(listing))
  const base64 = btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''))
  return `${APP}/analyze#import=${base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`
}

export const MAX_COLLECTED = 100

/** Adds a listing to the list, replacing an earlier copy of the same page. */
export function addToCollection(list, listing) {
  const title = String(listing.title ?? '').trim().slice(0, 200)
  const price = String(listing.price ?? '').replace(/[$,\s]/g, '')
  if (!title) return { list, error: 'Add a title first.' }
  if (!/^\d+(\.\d{1,2})?$/.test(price) || Number(price) <= 0) return { list, error: 'Enter the price as a number first.' }
  const url = String(listing.url ?? '').slice(0, 500)
  const rest = list.filter((item) => item.url !== url)
  if (rest.length >= MAX_COLLECTED) return { list, error: `The list is full (${MAX_COLLECTED}). Send it first.` }
  return { list: [...rest, { title, price, url }], replaced: rest.length < list.length }
}

export function collectionUrl(list) {
  return importUrl(list).replace('/analyze#import=', '/collect#collect=')
}

export function checkImage(blob) {
  if (!TYPES.includes(blob.type)) return 'Only JPEG, PNG or WebP images can be imported.'
  if (blob.size > MAX_IMAGE_BYTES) return 'The image is larger than 8 MB.'
  return null
}
