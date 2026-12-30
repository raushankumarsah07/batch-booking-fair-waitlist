import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { openDatabase } from './database.js'
import { createBooking } from './booking.js'
import { listen } from './http.js'
import { seedDemo } from './demo.js'

const requestClock = process.env.CLOCK === 'request'
const demo = !requestClock && process.argv.includes('--demo')
const path =
  process.env.DB_PATH ?? 'data/' + (requestClock ? 'replay' : demo ? 'demo' : 'bookings') + '.sqlite'
mkdirSync(dirname(path), { recursive: true })
const db = openDatabase(path)
if (demo) seedDemo(db)
const booking = createBooking(db, { requestClock })
if (!requestClock) {
  booking.tick()
  setInterval(() => booking.tick(), 15_000).unref()
}
const { server, url } = await listen(booking, Number(process.env.PORT ?? 3000))
console.log('Khelbaadi Turfs running at ' + url)
process.send?.(url)
for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => server.close(() => db.close()))
