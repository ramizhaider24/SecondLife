export const APP = 'http://127.0.0.1:8088'
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024
const TYPES = ['image/jpeg', 'image/png', 'image/webp']

/** The fragment is never sent to any server, so listing text stays in the browser. */
export function importUrl(listing) {
  const bytes = new TextEncoder().encode(JSON.stringify(listing))
  const base64 = btoa(Array.from(bytes, (b) => String.fromCharCode(b)).join(''))
  return `${APP}/analyze#import=${base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`
}

export function checkImage(blob) {
  if (!TYPES.includes(blob.type)) return 'Only JPEG, PNG or WebP images can be imported.'
  if (blob.size > MAX_IMAGE_BYTES) return 'The image is larger than 8 MB.'
  return null
}
