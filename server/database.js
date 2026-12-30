import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { catalogue } from './catalogue.js'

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

export function openDatabase(path = ':memory:', courses = catalogue) {
  const db = new DatabaseSync(path)
  db.exec('PRAGMA busy_timeout=10000; PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;')
  transaction(db, () => {
    const { user_version } = db.prepare('PRAGMA user_version').get()
    if (user_version > 1) throw new Error('Unsupported database version')
    if (user_version === 0) {
      db.exec(readFileSync(new URL('../migrations/001-bookings.sql', import.meta.url), 'utf8'))
    }
    // Only append missing batches. Never reseed an existing roster or change its priority.
    const known = new Set(
      db
        .prepare('SELECT id FROM batches')
        .all()
        .map((b) => b.id)
    )
    let { next } = db.prepare('SELECT coalesce(max(ordinal), -1) + 1 AS next FROM batches').get()
    const insert = db.prepare('INSERT INTO batches VALUES (?,?,?,?,?,?,?,?,?)')
    courses
      .filter((b) => !known.has(b.id))
      .forEach((b) =>
        insert.run(
          b.id,
          b.name,
          b.venue,
          JSON.stringify(b.days),
          b.starts,
          b.ends,
          b.places,
          b.monthly_fee_inr,
          next++
        )
      )
  })
  return db
}
