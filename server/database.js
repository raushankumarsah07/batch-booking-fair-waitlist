import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import batches from '../batches.json' with { type: 'json' }

export function transaction(db, work) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = work()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function openDatabase(path = ':memory:', courses = batches) {
  const db = new DatabaseSync(path)
  db.exec('PRAGMA busy_timeout=10000; PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;')
  transaction(db, () => {
    const { user_version } = db.prepare('PRAGMA user_version').get()
    if (user_version === 1) return
    if (user_version !== 0) throw new Error('Unsupported database version')
    db.exec(readFileSync(new URL('../migrations/001-bookings.sql', import.meta.url), 'utf8'))
    const insert = db.prepare('INSERT INTO batches VALUES (?,?,?,?,?,?,?,?,?)')
    courses.forEach((b, i) =>
      insert.run(
        b.id,
        b.name,
        b.venue,
        JSON.stringify(b.days),
        b.starts,
        b.ends,
        b.places,
        b.monthly_fee_inr,
        i
      )
    )
  })
  return db
}
