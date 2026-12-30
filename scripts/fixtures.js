// Replace the ten significant digits while keeping every prefix and separator.
// The same original number maps to the same synthetic player in both months.
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { phoneKey } from '../server/booking.js'

const players = new Map()
for (const month of ['practice_month.jsonl', 'proof_month.jsonl']) {
  const file = readFileSync(join(process.argv[2], month), 'utf8')
  const rows = file
    .trim()
    .split(/\r?\n/)
    .map((line) => {
      const item = JSON.parse(line)
      const key = phoneKey(item.phone)
      if (!players.has(key)) players.set(key, String(players.size + 1).padStart(10, '0'))
      let index = 10 - item.phone.replace(/\D/g, '').length
      item.phone = item.phone.replace(/\d/g, (digit) =>
        index++ < 0 ? digit : players.get(key)[index - 1]
      )
      return JSON.stringify(item)
    })
  writeFileSync(join('fixtures', month), rows.join('\n') + '\n')
}
