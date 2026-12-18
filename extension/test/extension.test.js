import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { addToCollection, checkImage, collectionUrl, importUrl, MAX_IMAGE_BYTES } from '../lib.js'

const manifest = JSON.parse(readFileSync(new URL('../manifest.json', import.meta.url)))

test('manifest asks for the minimum permissions', () => {
  assert.equal(manifest.manifest_version, 3)
  assert.deepEqual(manifest.permissions, ['activeTab', 'scripting', 'storage'])
  assert.deepEqual(manifest.host_permissions, ['http://127.0.0.1:8088/*'])
  assert.equal(manifest.content_scripts, undefined)
  assert.equal(manifest.background, undefined)
})

test('import link keeps listing text in the fragment and round-trips unicode', () => {
  const url = new URL(importUrl({ title: 'RTX 3080 — café', price: '420' }))
  assert.equal(url.origin + url.pathname, 'http://127.0.0.1:8088/analyze')
  assert.equal(url.search, '')
  const decoded = JSON.parse(Buffer.from(url.hash.slice('#import='.length), 'base64url').toString('utf8'))
  assert.equal(decoded.title, 'RTX 3080 — café')
})

test('images are limited by type and size', () => {
  assert.equal(checkImage({ type: 'image/png', size: 10 }), null)
  assert.match(checkImage({ type: 'image/svg+xml', size: 10 }), /Only/)
  assert.match(checkImage({ type: 'image/png', size: MAX_IMAGE_BYTES + 1 }), /8 MB/)
})

test('the popup never builds markup from page content', () => {
  const source = readFileSync(new URL('../popup.js', import.meta.url), 'utf8')
  assert.doesNotMatch(source, /innerHTML|insertAdjacentHTML|document\.write|eval\(/)
})

test('the comparison list rejects bad prices and replaces repeat pages', () => {
  assert.match(addToCollection([], { title: 'X', price: 'free' }).error, /number/)
  assert.match(addToCollection([], { title: ' ', price: '5' }).error, /title/)
  const first = addToCollection([], { title: 'RTX 3080', price: '$1,420', url: 'https://a.example/1' })
  const again = addToCollection(first.list, { title: 'RTX 3080', price: '1400', url: 'https://a.example/1' })
  assert.equal(again.replaced, true)
  assert.deepEqual(again.list.map((i) => i.price), ['1400'])
  assert.ok(new URL(collectionUrl(again.list)).hash.startsWith('#collect='))
})
