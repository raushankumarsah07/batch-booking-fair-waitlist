import { fork } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'
import { request } from './requests.js'

async function race(count) {
  const directory = mkdtempSync(join(tmpdir(), 'khelbaadi-load-'))
  const children = []
  try {
    // Distinct Node processes contend for the same SQLite write lock.
    const urls = []
    for (let i = 0; i < 4; i++) {
      const child = fork(new URL('../server/start.js', import.meta.url), [], {
        env: { ...process.env, DB_PATH: join(directory, 'race.sqlite'), PORT: '0', CLOCK: 'request' },
        stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
      })
      children.push(child)
      const [url] = await Promise.race([
        once(child, 'message'),
        once(child, 'exit').then(() => {
          throw new Error('Worker stopped')
        }),
      ])
      urls.push(url)
    }
    const at = '2026-06-01T09:00:00+05:30'
    const batch = 'KB1'
    const send = (i, action = 'join') =>
      request(urls[i % 4] + '/api/events', { at, action, batch, phone: String(i).padStart(10, '0') })
    const read = () => request(urls[0] + '/api/batches/' + batch + '?at=' + encodeURIComponent(at))
    const { places } = await read()
    for (let i = 0; i < places - 1; i++) assert.equal((await send(i)).result, 'member')
    const responses = await Promise.all(Array.from({ length: count }, (_, i) => send(i + 100)))
    const results = responses.map((r) => r.result)
    assert.equal(results.filter((r) => r === 'member').length, 1)
    const state = await read()
    assert.equal(state.members.length, places)
    assert.equal(state.waiting.length, count - 1)
    assert.equal(state.free, 0)
    state.waiting.forEach((p, i) => assert.equal(results[Number(p.phone) - 100], 'waiting_' + (i + 1)))
    await send(0, 'leave')
    const after = await read()
    assert.equal(after.offers[0].phone, state.waiting[0].phone)
    assert.equal(after.members.length + after.offers.length, places)
    console.log(
      count +
        ' simultaneous joins: 1 member, ' +
        (count - 1) +
        ' waiting, ' +
        places +
        '/' +
        places +
        ' occupied. FIFO offer verified.'
    )
  } finally {
    await Promise.all(
      children
        .filter((c) => c.exitCode === null && c.signalCode === null)
        .map((c) => {
          const exited = once(c, 'exit')
          c.kill()
          return exited
        })
    )
    rmSync(directory, { recursive: true, force: true })
  }
}

for (const count of [20, 30]) await race(count)
