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
const counts = { KB1: 8, KB4: 13, KB2: 8, KB3: 7, KB5: 10, KB6: 7 }

export function seedDemo(db) {
  if (db.prepare('SELECT last_at FROM clock').get().last_at != null) return
  const now = Date.now()
  let time = now - 4 * 3600_000
  const service = createBooking(db, { now: () => time })
  for (const [batch, count] of Object.entries(counts)) {
    const phone = (i) => '00000' + batch.slice(-1) + String(i).padStart(4, '0')
    for (let i = 0; i < count; i++) {
      time += 200_000
      const name = names[(i + Number(batch.slice(-1)) * 3) % names.length]
      const result = service.event({ action: 'join', batch, phone: phone(i), name }).result
      if (result === 'member' && i % 3 !== 1) {
        service.event({ action: 'pay', batch, phone: phone(i), month: monthOf(now) })
      }
    }
    if (batch === 'KB4') service.event({ action: 'leave', batch, phone: phone(0) })
  }
}
