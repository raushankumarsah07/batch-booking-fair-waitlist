import test from 'node:test'
import assert from 'node:assert/strict'
import { createBooking } from '../server/booking.js'
import { openDatabase } from '../server/database.js'
import { listen } from '../server/http.js'
import { request } from '../scripts/requests.js'

test('HTTP contract accepts a month event, returns roster and chronological history', async (ctx) => {
  const db = openDatabase()
  const { url, server } = await listen(createBooking(db, { requestClock: true }))
  ctx.after(() => {
    server.close()
    db.close()
  })
  const at = '2026-10-28T13:08:20+05:30'
  const input = { action: 'join', phone: '+91 00000 00009', batch: 'KB1', at }
  const post = (event) => request(url + '/api/events', event)
  assert.deepEqual(await post(input), { result: 'member' })
  assert.deepEqual(await post(input), { result: 'already_in' })
  const state = await request(url + '/api/batches/KB1?at=' + encodeURIComponent(at))
  assert.equal(state.free, 11)
  assert.equal(state.members[0].phone, '0000000009')
  const history = await request(url + '/api/people/0000000009/history')
  assert.deepEqual(
    history.map((r) => r.result),
    ['member', 'already_in']
  )
  await assert.rejects(post({ ...input, at: '2026-10-27T00:00:00Z' }), /backwards/)
  await assert.rejects(post({ ...input, action: 'pay' }), /month/)
  await assert.rejects(post({ ...input, phone: 'bad' }), /phone/)
  await assert.rejects(post({ ...input, action: 'promote' }), /Unknown/)
  assert.equal(
    (
      await fetch(url + '/api/events', {
        method: 'POST',
        body: '{',
        headers: { 'content-type': 'application/json' },
      })
    ).status,
    400
  )
  assert.equal(
    (await fetch(url + '/api/desk', { headers: { origin: 'https://example.org' } })).status,
    403
  )
})
