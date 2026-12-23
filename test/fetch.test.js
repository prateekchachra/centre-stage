import test from 'node:test'
import assert from 'node:assert/strict'
import { bytes } from '../src/fetch.js'
const good = () => new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-length': '3' } })
const o = { quiet: 40, pause: 1 }
test('a dropped or refused download is asked for again', async () => {
  let n = 0; const get = async () => { n++; if (n === 1) throw new TypeError('offline'); if (n === 2) return new Response('', { status: 503 }); return good() }
  assert.deepEqual([...new Uint8Array(await bytes('x', { ...o, get }))], [1, 2, 3]); assert.equal(n, 3)
})
test('a download that goes quiet is dropped, before or during the transfer', async () => {
  let n = 0; const get = async () => { n++; if (n === 1) return new Promise(() => {}); if (n === 2) return new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array([9])) } })); return good() }
  assert.equal((await bytes('x', { ...o, get })).byteLength, 3); assert.equal(n, 3)
})
test('it gives up in the end instead of waiting forever', async () => {
  await assert.rejects(bytes('x', { ...o, get: () => new Promise(() => {}) }), /No answer/)
})
