import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import batches from '../batches.json' with { type: 'json' }
import { createBooking } from '../server/booking.js'
import { openDatabase } from '../server/database.js'
import { listen } from '../server/http.js'
import { request } from './requests.js'

const source = process.argv[2] || 'fixtures'
const output = process.argv[3] || (process.argv[2] ? '.local/replay' : '.')
mkdirSync(output, { recursive: true })
function save(file, data) {
  writeFileSync(
    join(output, file),
    (typeof data === 'string' ? data : JSON.stringify(data, null, 2)) + '\n'
  )
}

for (const month of ['practice', 'proof']) {
  const lines = readFileSync(join(source, month + '_month.jsonl'), 'utf8')
    .trim()
    .split(/\r?\n/)
  const db = openDatabase(':memory:', batches)
  const { server, url } = await listen(createBooking(db, { requestClock: true }))
  try {
    const report = [],
      results = []
    let failures = 0
    for (const [i, line] of lines.entries()) {
      const { result: expected, ...payload } = JSON.parse(line)
      const { result } = await request(url + '/api/events', payload)
      if (month === 'practice') {
        if (result !== expected) failures++
        report.push(
          [
            i + 1,
            payload.at,
            payload.batch,
            payload.action,
            expected,
            result,
            result === expected ? 'PASS' : 'FAIL',
          ].join('\t')
        )
      }
      results.push({ line: i + 1, result })
    }
    if (month === 'practice') {
      const summary = lines.length - failures + '/' + lines.length + ' practice results matched'
      save(
        'practice_compare.txt',
        [summary, 'line\tat\tbatch\taction\texpected\tactual\tstatus', ...report].join('\n')
      )
      console.log(summary)
      if (failures) process.exitCode = 1
    } else {
      const at = JSON.parse(lines.at(-1)).at
      const states = []
      for (const b of batches)
        states.push(await request(url + '/api/batches/' + b.id + '?at=' + encodeURIComponent(at)))
      save('proof_results.jsonl', results.map((item) => JSON.stringify(item)).join('\n'))
      save('proof_end.json', { at, batches: states })
      console.log(results.length + ' proof results, ' + states.length + ' batch snapshots at ' + at)
    }
  } finally {
    server.close()
    db.close()
  }
}
