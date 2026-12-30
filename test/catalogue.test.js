import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import original from '../batches.json' with { type: 'json' }
import extra from '../extra-batches.json' with { type: 'json' }
import { openDatabase } from '../server/database.js'
import { createBooking } from '../server/booking.js'
import { seedDemo } from '../server/demo.js'

test('upgrading from six batches preserves existing bookings and fees across restarts', (ctx) => {
  const dir = mkdtempSync(join(tmpdir(), 'sports-upgrade-'))
  ctx.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'upgrade.sqlite')
  const before = openDatabase(path, original)
  const at = '2026-11-01T10:00:00+05:30'
  const booking = createBooking(before, { requestClock: true })
  const phone = '0000000215'
  for (const action of ['join', 'pay'])
    booking.event({ action, batch: 'KB1', phone, at, month: '2026-11' })
  const old = booking.batch('KB1')
  const history = booking.history(phone)
  before.close()
  for (let i = 0; i < 2; i++) {
    const db = openDatabase(path)
    const upgraded = createBooking(db, { requestClock: true })
    assert.deepEqual(upgraded.batch('KB1'), old)
    assert.deepEqual(upgraded.history(phone), history)
    const batches = upgraded.dashboard(phone).batches
    assert.deepEqual(
      batches.map((b) => b.id),
      [...original, ...extra].map((b) => b.id)
    )
    assert.equal(new Set(batches.map((b) => b.sport)).size, 6)
    assert.ok(batches.slice(6).every((b) => b.free === b.places))
    db.close()
  }
})

test('the new batches support joining, cross-sport conflicts and back-to-back bookings', (ctx) => {
  const db = openDatabase()
  ctx.after(() => db.close())
  const service = createBooking(db)
  const phone = '0000000215'
  const join = (batch, who = phone) => service.event({ action: 'join', phone: who, batch }).result
  assert.equal(join('KB1'), 'member')
  assert.equal(join('KB9'), 'time_clash')
  assert.equal(join('KB11'), 'member')
  assert.equal(join('KB7'), 'member')
  assert.equal(join('KB14'), 'member')
  for (const b of extra) assert.equal(join(b.id, b.id.slice(2).padStart(10, '0')), 'member')
})

test('demo rosters have distinct player numbers for two-digit batches and seed only once', (ctx) => {
  const db = openDatabase()
  ctx.after(() => db.close())
  seedDemo(db)
  const service = createBooking(db)
  const initial = service.dashboard(null, true).batches
  assert.equal(initial.length, 14)
  const players = initial.flatMap((b) => [...b.members, ...b.waiting, ...b.offers].map((p) => p.phone))
  assert.equal(new Set(players).size, players.length)
  assert.equal(service.batch('KB8').waiting.length, 1)
  assert.equal(service.batch('KB12').waiting.length, 2)
  seedDemo(db)
  assert.deepEqual(service.dashboard(null, true).batches, initial)
})
