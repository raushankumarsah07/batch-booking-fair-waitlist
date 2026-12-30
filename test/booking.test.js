import test from 'node:test'
import assert from 'node:assert/strict'
import { createBooking, phoneKey } from '../server/booking.js'
import { openDatabase } from '../server/database.js'
import { DAY, iso, nextFeeCheck } from '../server/time.js'
import batches from '../batches.json' with { type: 'json' }

const t = Date.parse('2026-10-29T16:00:00+05:30')
const numbers = Array.from({ length: 8 }, (_, i) => '000000000' + i)
const [a, b, c, d, e] = numbers
function setup(ctx, size = 1) {
  const courses = batches.map((x) => ({ ...x, places: size }))
  courses.push({ ...courses[1], id: 'AFTER', starts: '18:00', ends: '19:00' })
  const db = openDatabase(':memory:', courses)
  ctx.after(() => db.close())
  const api = createBooking(db, { requestClock: true })
  const send = (action, phone, at = t, batch = 'KB1', month = '2026-11') =>
    api.event({ action, phone, batch, at: iso(at), month }).result
  const join = (...phones) => phones.map((phone) => send('join', phone))
  const view = (at) => api.batch('KB1', at == null ? null : iso(at))
  return { api, db, send, join, view }
}

test('normalizes Indian prefixes and blocks duplicate active rows at both layers', (ctx) => {
  const { db, join } = setup(ctx, 2)
  assert.equal(phoneKey('+91 00000 00001'), b)
  assert.deepEqual(join(b, '0' + b, '00000-00001'), ['member', 'already_in', 'already_in'])
  assert.throws(
    () =>
      db.exec(`INSERT INTO entries(batch,phone,status,joined_at)
    SELECT batch,phone,'waiting',joined_at FROM entries`),
    /UNIQUE/
  )
  assert.throws(() => phoneKey('123'), /10-digit/)
})

test('uses insertion order on ties, closes gaps, never lets a rejoin jump the queue', (ctx) => {
  const { join, send, view } = setup(ctx)
  assert.deepEqual(join(a, b, c, d), ['member', 'waiting_1', 'waiting_2', 'waiting_3'])
  assert.equal(send('leave', b), 'left')
  assert.equal(send('leave', b), 'not_in')
  assert.equal(send('join', b), 'waiting_3')
  send('leave', a)
  assert.equal(view().offers[0].phone, c)
  assert.equal(send('join', e), 'waiting_3')
  send('leave', c)
  assert.equal(view().offers[0].phone, d)
  assert.equal(view().free, 0)
  assert.deepEqual(
    view().waiting.map((w) => [w.phone, w.position]),
    [
      [b, 1],
      [e, 2],
    ]
  )
})

test('member, waiting and offered entries prevent clashes but allow touching intervals', (ctx) => {
  const { send } = setup(ctx)
  const act = (action, p, id) => send(action, p, t, id)
  assert.equal(act('join', a, 'KB2'), 'member')
  assert.equal(act('join', a, 'AFTER'), 'member')
  assert.equal(act('join', a, 'KB4'), 'time_clash')
  assert.equal(act('join', b, 'KB2'), 'waiting_1')
  assert.equal(act('join', b, 'KB4'), 'time_clash')
  act('leave', a, 'KB2')
  assert.equal(act('join', b, 'KB4'), 'time_clash')
  assert.equal(act('join', b, 'KB3'), 'member')
  act('leave', b, 'KB2')
  assert.equal(act('join', b, 'KB4'), 'member')
})

test('an offer accepted one second before expiry becomes a member', (ctx) => {
  const { join, send, view } = setup(ctx)
  join(a, b, c)
  send('leave', a)
  assert.equal(send('accept', b, t + DAY - 1000), 'member')
  assert.equal(view(t + DAY).members[0].phone, b)
  assert.equal(view().waiting[0].phone, c)
})

test('at 24 hours the seat is already held by the next person, even after downtime', (ctx) => {
  const { join, send, view, api } = setup(ctx)
  join(a, b, c, d)
  send('leave', a)
  assert.equal(send('accept', b, t + DAY), 'no_offer')
  assert.equal(view().offers[0].phone, c)
  assert.equal(view(t + 3 * DAY).free, 1)
  assert.equal(api.history(d).at(-1).at, iso(t + 3 * DAY))
  assert.throws(() => view(t + DAY), /backwards/)
})

test('records one fee per membership and month, including a fresh membership on rejoin', (ctx) => {
  const { join, send } = setup(ctx)
  join(a, b)
  assert.equal(send('pay', b), 'not_member')
  assert.equal(send('pay', a), 'paid')
  assert.equal(send('pay', a), 'already_paid')
  send('leave', b)
  send('leave', a)
  assert.equal(send('pay', a), 'not_member')
  send('join', a)
  assert.equal(send('pay', a), 'paid')
})

test('8th at midnight IST removes only unpaid carryovers and replays missed offers', (ctx) => {
  const { join, send, view, api } = setup(ctx, 3)
  const check = nextFeeCheck(t)
  assert.equal(iso(check), '2026-11-08T00:00:00+05:30')
  join(a, b)
  send('pay', a)
  send('join', c, check - 7 * DAY)
  send('join', d, check - 1)
  send('join', e, check - 1)
  const state = view(check + DAY)
  assert.deepEqual(
    state.members.map((m) => m.phone),
    [a, c]
  )
  assert.equal(state.offers[0].phone, e)
  assert.equal(api.history(b).at(-1).at, iso(check))
  assert.equal(api.history(d).at(-1).result, 'expired')
})

test('simultaneous fee removals precede expiry, then offers follow batch order', (ctx) => {
  const { send, db, view } = setup(ctx, 2)
  for (const course of ['KB2', 'KB1']) {
    for (const phone of [a, b, c, d, e]) send('join', phone, t, course)
  }
  const check = nextFeeCheck(t)
  for (const course of ['KB2', 'KB1']) send('leave', a, check - DAY, course)
  view(check)
  const events = db.prepare('SELECT action,batch FROM history WHERE at=? ORDER BY id').all(check)
  assert.deepEqual(
    events.map((row) => row.action),
    ['fee_check', 'fee_check', 'expire', 'expire', 'offer', 'offer', 'offer', 'offer']
  )
  assert.deepEqual(
    events.slice(-4).map((row) => row.batch),
    ['KB1', 'KB1', 'KB2', 'KB2']
  )
})

test('database refuses excess seats and mutations of the audit trail', (ctx) => {
  const { join, db } = setup(ctx)
  join(a, b)
  assert.throws(
    () => db.exec("UPDATE entries SET status='member',member_at=1 WHERE status='waiting'"),
    /batch_full/
  )
  assert.throws(() => db.exec('DELETE FROM history'), /append-only/)
  assert.throws(() => db.exec("UPDATE history SET action='accept'"), /append-only/)
})

test('real clock ignores supplied dates and parent summaries exclude other players', (ctx) => {
  const { db } = setup(ctx)
  const live = createBooking(db, { now: () => t })
  live.event({ action: 'join', batch: 'KB1', phone: b, at: iso(t + 100 * DAY) })
  assert.equal(live.dashboard(a).at, iso(t))
  assert.equal(live.dashboard(b).batches[0].mine.status, 'member')
  assert.equal(JSON.stringify(live.dashboard(a)).includes(b), false)
})

test('a restart keeps the clock and catches up missed deadlines before the first read', async (ctx) => {
  const { mkdtempSync, rmSync } = await import('node:fs')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const dir = mkdtempSync(join(tmpdir(), 'booking-restart-'))
  const path = join(dir, 'restart.sqlite')
  ctx.after(() => rmSync(dir, { recursive: true, force: true }))
  const before = openDatabase(path, [{ ...batches[0], places: 1 }])
  const first = createBooking(before, { requestClock: true })
  for (const phone of [a, b, c]) first.event({ at: iso(t), action: 'join', phone, batch: 'KB1' })
  const check = nextFeeCheck(t)
  first.batch('KB1', iso(check - 1))
  before.close()
  const after = openDatabase(path)
  ctx.after(() => after.close())
  const service = createBooking(after, { requestClock: true })
  assert.throws(() => service.batch('KB1', iso(t)), /backwards/)
  const state = service.batch('KB1', iso(check + DAY + 1000))
  assert.equal(state.offers[0].phone, c)
  assert.equal(state.offers[0].expiresAt, iso(check + 2 * DAY))
  assert.deepEqual(
    service.history(b).map((row) => row.result),
    ['waiting_1', 'offered', 'expired']
  )
})
