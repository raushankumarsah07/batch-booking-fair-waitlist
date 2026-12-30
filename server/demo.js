import { createBooking } from './booking.js'
import { monthOf } from './time.js'

const names = [
  'Aarav Shah',
  'Meera Patel',
  'Kabir Joshi',
  'Tara Rao',
  'Arjun Soni',
  'Isha Singh',
  'Rehan Ali',
  'Diya Jain',
  'Vivaan Sen',
  'Zoya Khan',
  'Vihaan Roy',
  'Krish Das',
  'Pari Arora',
  'Nisha Verma',
]
const counts = {
  KB1: 8,
  KB4: 13,
  KB2: 8,
  KB3: 7,
  KB5: 10,
  KB6: 7,
  KB7: 5,
  KB8: 9,
  KB9: 8,
  KB10: 7,
  KB11: 4,
  KB12: 10,
  KB13: 8,
  KB14: 9,
}

export function seedDemo(db) {
  const seeded = new Set(
    db
      .prepare('SELECT DISTINCT batch FROM history')
      .all()
      .map((row) => row.batch)
  )
  const pending = Object.entries(counts).filter(([id]) => !seeded.has(id))
  if (!pending.length) return
  const now = Date.now()
  const players = pending.reduce((sum, [, count]) => sum + count, 0)
  const step = Math.floor((4 * 3600_000) / players)
  let time = now - players * step
  const service = createBooking(db, { now: () => time })
  for (const [batch, count] of pending) {
    const number = Number(batch.slice(2))
    const phone = (i) => String(number * 10000 + i).padStart(10, '0')
    for (let i = 0; i < count; i++) {
      time += step
      const name = names[(i + number * 3) % names.length]
      const result = service.event({ action: 'join', batch, phone: phone(i), name }).result
      if (result === 'member' && i % 3 !== 1) {
        service.event({ action: 'pay', batch, phone: phone(i), month: monthOf(now) })
      }
    }
    if (batch === 'KB4') service.event({ action: 'leave', batch, phone: phone(0) })
  }
}
