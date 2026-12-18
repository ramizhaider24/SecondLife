import { extractListing } from './extract.js'
import { APP, addToCollection, checkImage, collectionUrl, importUrl } from './lib.js'

const $ = (id) => document.getElementById(id)
const status = (message) => { $('status').textContent = message }
let pageUrl = ''

async function upload(source) {
  // Asked for only when the user picked a photo, and only for that photo's site.
  const origin = `${new URL(source).origin}/*`
  if (!(await chrome.permissions.request({ origins: [origin] }))) throw new Error('Permission to read that image was declined.')
  const response = await fetch(source, { credentials: 'omit' })
  const blob = await response.blob()
  const problem = checkImage(blob)
  if (problem) throw new Error(problem)
  const body = new FormData()
  body.append('file', blob, 'listing-photo')
  body.append('listingKey', pageUrl.slice(0, 200))
  const sent = await fetch(`${APP}/api/v1/images`, { method: 'POST', body })
  if (!sent.ok) throw new Error('SecondLife did not accept the image. Is it running?')
  return (await sent.json()).id
}

function showImages(images) {
  if (!images.length) return
  const box = $('images')
  box.hidden = false
  for (const source of ['', ...images]) {
    const label = document.createElement('label')
    const radio = Object.assign(document.createElement('input'), { type: 'radio', name: 'image', value: source, checked: !source })
    label.append(radio)
    if (source) label.append(Object.assign(document.createElement('img'), { src: source, alt: 'Listing photo' }))
    else label.append(' None')
    box.append(label)
  }
}

$('form').addEventListener('submit', async (event) => {
  event.preventDefault()
  try {
    const picked = new FormData($('form')).get('image')
    let imageId
    if (picked) {
      status('Sending the photo…')
      imageId = await upload(picked)
    }
    await chrome.tabs.create({ url: importUrl({ title: $('title').value, price: $('price').value, text: $('text').value, url: pageUrl, imageId }) })
  } catch (error) {
    status(error.message)
  }
})

async function collected() {
  return (await chrome.storage.local.get('collected')).collected ?? []
}

async function showCollected() {
  const list = await collected()
  $('send').hidden = $('clear').hidden = !list.length
  $('send').textContent = `Compare ${list.length} saved price${list.length === 1 ? '' : 's'}`
}

$('collect').addEventListener('click', async () => {
  const result = addToCollection(await collected(), { title: $('title').value, price: $('price').value, url: pageUrl })
  if (result.error) return status(result.error)
  await chrome.storage.local.set({ collected: result.list })
  status(result.replaced ? 'This page was already on the list; updated it.' : 'Added to the list.')
  await showCollected()
})

$('send').addEventListener('click', async () => {
  await chrome.tabs.create({ url: collectionUrl(await collected()) })
})

$('clear').addEventListener('click', async () => {
  await chrome.storage.local.remove('collected')
  status('List cleared.')
  await showCollected()
})

await showCollected()

try {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  const [{ result }] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: extractListing })
  $('title').value = result.title
  $('price').value = result.price
  $('text').value = result.text
  pageUrl = result.url
  showImages(result.images)
  $('form').hidden = false
  status('Check the details, then open them in SecondLife. Select text on the page first to use it as the description.')
} catch {
  status('This page cannot be read. Open a listing and try again.')
}
