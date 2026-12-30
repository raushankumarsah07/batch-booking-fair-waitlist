import { sportById } from './catalogue.js'
import { transaction } from './database.js'
import { DAY, InputError, instant, iso, monthOf, nextFeeCheck, startOfMonth } from './time.js'

export function phoneKey(value) {
  if (typeof value !== 'string' || !/^\+?[\d ()-]+$/.test(value.trim())) {
    throw new InputError('Enter a valid phone number.')
  }
  const digits = value.replace(/\D/g, '')
  if (digits.length < 10 || digits.length > 15)
    throw new InputError('Enter a 10-digit phone number, optionally with a country code.')
  return digits.slice(-10)
}

export const overlap = (a, b) =>
  a.starts < b.ends && b.starts < a.ends && a.days.some((day) => b.days.includes(day))

export function createBooking(db, { requestClock = false, now = Date.now } = {}) {
  const sql = (text) => db.prepare(text)
  const courses = sql('SELECT * FROM batches ORDER BY ordinal')
    .all()
    .map(({ ordinal, ...b }) => ({ ...b, days: JSON.parse(b.days) }))
  const byId = new Map(courses.map((b) => [b.id, b]))
  const active = sql("SELECT * FROM entries WHERE phone=? AND status <> 'left' ORDER BY id")
  const first = sql("SELECT * FROM entries WHERE batch=? AND status='waiting' ORDER BY id LIMIT 1")
  const seats = sql('SELECT used FROM occupancy WHERE batch=?')
  const free = (b) => b.places - (seats.get(b.id)?.used ?? 0)
  const remove = sql("UPDATE entries SET status='left', expires_at=NULL WHERE id=?")
  const append = sql(
    'INSERT INTO history(at,batch,phone,action,result,month,expires_at) VALUES (?,?,?,?,?,?,?)'
  )
  const clock = sql('SELECT last_at FROM clock')
  const earliest = sql('SELECT min(expires_at) AS deadline FROM entries WHERE expires_at IS NOT NULL')
  const overdue = sql(`SELECT e.* FROM entries e JOIN batches b ON b.id=e.batch
    WHERE status='member' AND member_at < ? AND NOT EXISTS
      (SELECT 1 FROM payments p WHERE p.entry=e.id AND p.month=?)
    ORDER BY b.ordinal, e.id`)
  const expired = sql('SELECT * FROM entries WHERE expires_at=? ORDER BY id')
  const promote = sql("UPDATE entries SET status='offered', expires_at=? WHERE id=?")

  function fill(b, at) {
    while (free(b) > 0) {
      const person = first.get(b.id)
      if (!person) break
      promote.run(at + DAY, person.id)
      append.run(at, b.id, person.phone, 'offer', 'offered', null, at + DAY)
    }
  }

  // Jump from deadline to deadline. A late wake-up must not extend any offer.
  function advance(last, target) {
    if (last == null) return
    let fee = nextFeeCheck(last)
    while (true) {
      const at = Math.min(fee, earliest.get().deadline ?? Infinity)
      if (at > target) return
      if (fee === at) {
        const month = monthOf(at)
        for (const row of overdue.all(startOfMonth(month), month)) {
          remove.run(row.id)
          append.run(at, row.batch, row.phone, 'fee_check', 'unpaid', month, null)
        }
        fee = nextFeeCheck(at)
      }
      for (const row of expired.all(at)) {
        remove.run(row.id)
        append.run(at, row.batch, row.phone, 'expire', 'expired', null, null)
      }
      for (const batch of courses) fill(batch, at)
    }
  }

  function run(value, work) {
    return transaction(db, () => {
      const last = clock.get().last_at
      const at = requestClock ? (value == null ? last : instant(value)) : Math.max(now(), last ?? 0)
      if (at == null) throw new InputError('The first request needs an at timestamp.')
      if (last != null && at < last) throw new InputError('Time cannot move backwards.')
      advance(last, at)
      if (at !== last) sql('UPDATE clock SET last_at=?').run(at)
      return work(at)
    })
  }

  function apply(action, b, phone, month, at) {
    const entries = active.all(phone)
    const current = entries.find((e) => e.batch === b.id)
    if (action === 'join') {
      if (current) return 'already_in'
      if (entries.some((e) => overlap(b, byId.get(e.batch)))) return 'time_clash'
      const member = free(b) > 0 && !first.get(b.id)
      sql('INSERT INTO entries(batch,phone,status,joined_at,member_at) VALUES (?,?,?,?,?)').run(
        b.id,
        phone,
        member ? 'member' : 'waiting',
        at,
        member ? at : null
      )
      if (member) return 'member'
      const { n } = sql("SELECT count(*) AS n FROM entries WHERE batch=? AND status='waiting'").get(b.id)
      return 'waiting_' + n
    }
    if (action === 'leave') {
      if (!current) return 'not_in'
      remove.run(current.id)
      return 'left'
    }
    if (action === 'accept') {
      if (current?.status !== 'offered') return 'no_offer'
      sql("UPDATE entries SET status='member', member_at=?, expires_at=NULL WHERE id=?").run(
        at,
        current.id
      )
      return 'member'
    }
    if (current?.status !== 'member') return 'not_member'
    const { changes } = sql('INSERT INTO payments VALUES (?,?,?) ON CONFLICT DO NOTHING').run(
      current.id,
      month,
      at
    )
    return changes ? 'paid' : 'already_paid'
  }

  function event(input) {
    const { action, batch, name } = input ?? {}
    const b = byId.get(batch)
    if (!b || !['join', 'accept', 'leave', 'pay'].includes(action))
      throw new InputError('Unknown batch or action.')
    const phone = phoneKey(input.phone)
    const month = action === 'pay' ? input.month : null
    if (action === 'pay' && (typeof month !== 'string' || !/^\d{4}-(0[1-9]|1[012])$/.test(month))) {
      throw new InputError('Enter the fee month as YYYY-MM.')
    }
    if (name != null && (typeof name !== 'string' || !name.trim() || name.length > 60))
      throw new InputError('Check the player name.')
    if (requestClock && input.at == null) throw new InputError('An event needs an at timestamp.')
    return run(input.at, (at) => {
      sql('INSERT INTO people(phone) VALUES (?) ON CONFLICT DO NOTHING').run(phone)
      const result = apply(action, b, phone, month, at)
      if (name && action === 'join' && (result === 'member' || result.startsWith('waiting_'))) {
        sql('UPDATE people SET name=? WHERE phone=? AND name IS NULL').run(name.trim(), phone)
      }
      append.run(at, batch, phone, action, result, month, null)
      if (result === 'left') fill(b, at)
      return { result }
    })
  }

  const roster = sql(`SELECT e.*, p.name, f.paid_at FROM entries e JOIN people p ON p.phone=e.phone
    LEFT JOIN payments f ON f.entry=e.id AND f.month=?
    WHERE e.batch=? AND e.status<>'left' ORDER BY e.id`)
  function snapshot(b, at) {
    const members = [],
      waiting = [],
      offers = []
    for (const e of roster.all(monthOf(at), b.id)) {
      const person = { phone: e.phone, name: e.name, joinedAt: iso(e.joined_at), status: e.status }
      if (e.status === 'member')
        members.push({ ...person, memberSince: iso(e.member_at), paid: e.paid_at != null })
      if (e.status === 'waiting') waiting.push({ ...person, position: waiting.length + 1 })
      if (e.status === 'offered') offers.push({ ...person, expiresAt: iso(e.expires_at) })
    }
    return { ...b, free: b.places - members.length - offers.length, members, waiting, offers }
  }

  function history(phone, value) {
    const key = phoneKey(phone)
    return run(value, () =>
      sql('SELECT * FROM history WHERE phone=? ORDER BY id')
        .all(key)
        .map(({ at, expires_at, ...h }) => ({
          ...h,
          at: iso(at),
          expiresAt: expires_at == null ? null : iso(expires_at),
        }))
    )
  }

  return {
    event,
    history,
    batch(id, value) {
      if (!byId.has(id)) throw new InputError('Unknown batch.')
      return run(value, (at) => snapshot(byId.get(id), at))
    },
    dashboard(phone, desk = false) {
      const key = phone ? phoneKey(phone) : null
      return run(null, (at) => ({
        at: iso(at),
        batches: courses.map((b) => {
          const view = { ...snapshot(b, at), sport: sportById.get(b.id) }
          if (desk) return view
          const { members, waiting, offers, ...course } = view
          return {
            ...course,
            waitingCount: waiting.length,
            mine: [...members, ...offers, ...waiting].find((p) => p.phone === key) ?? null,
          }
        }),
      }))
    },
    tick: () => run(null, () => {}),
  }
}
