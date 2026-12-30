import React, { useState } from 'react'
import {
  Search,
  Plus,
  History,
  ChevronRight,
  Users,
  ListOrdered,
  Timer,
  ChevronDown,
} from 'lucide-react'
import { Schedule, title, dateLabel, Empty, playerName, money, groupBySport } from './common'

export default function Desk({ courses, open, at }) {
  const [current, setCurrent] = useState('KB4')
  const [sport, setSport] = useState('')
  const groups = groupBySport(courses)
  const options = groups.get(sport) ?? courses
  const [tab, setTab] = useState('members')
  const [query, search] = useState('')
  const batch = courses.find((b) => b.id === current)
  const tabs = [
    ['members', 'Members', Users],
    ['waiting', 'Waitlist', ListOrdered],
    ['offers', 'Offers', Timer],
  ]
  const rows = batch[tab].filter((p) =>
    (playerName(p) + p.phone).toLowerCase().includes(query.trim().toLowerCase())
  )
  const member = tab === 'members',
    offer = tab === 'offers'
  function filterSport(value) {
    if (value && value !== batch.sport) changeBatch(groups.get(value)[0].id)
    setSport(value)
  }
  function changeBatch(id) {
    if (sport && courses.find((b) => b.id === id).sport !== sport) setSport('')
    setCurrent(id)
    search('')
    setTab('members')
  }
  return (
    <>
      <div className="heading row between wrap">
        <h1>Front desk</h1>
        <div className="row">
          <button className="btn soft" onClick={() => open({ kind: 'lookup' })}>
            <History />
            Player history
          </button>
          <button className="btn lime" onClick={() => open({ kind: 'join', batch: current })}>
            <Plus />
            Add player
          </button>
        </div>
      </div>
      <div className="desk">
        <aside>
          <h3>
            Batches <small>{options.length}</small>
          </h3>
          <select
            aria-label="Filter batches by sport"
            className="desk-sport"
            value={sport}
            onChange={(e) => filterSport(e.target.value)}
          >
            <option value="">All sports</option>
            {[...groups.keys()].map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
          <div className="course-list">
            {options.map((b) => (
              <button
                className="course"
                key={b.id}
                onClick={() => changeBatch(b.id)}
                aria-pressed={current === b.id}
              >
                <img src={'/art/' + b.id + '.webp'} alt="" />
                <span>
                  <strong>{title(b)}</strong>
                  <small>
                    {b.id} · {b.venue} · {b.starts}
                  </small>
                </span>
              </button>
            ))}
          </div>
        </aside>
        <label className="select-course">
          <select
            aria-label="Choose batch"
            value={current}
            onChange={(e) => changeBatch(e.target.value)}
          >
            {[...groups].map(([name, items]) => (
              <optgroup key={name} label={name}>
                {items.map((b) => (
                  <option value={b.id} key={b.id}>
                    {b.id} · {title(b)} · {b.starts}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <ChevronDown />
        </label>
        <section className="roster">
          <header>
            <div className="row between wrap">
              <h2>
                {title(batch)} <small>{batch.id}</small>
              </h2>
              <span className="count">
                {batch.free} of {batch.places} spots open
              </span>
            </div>
            <Schedule batch={batch} />
          </header>
          <div className="row between wrap desk-tools">
            <div className="tabs row">
              {tabs.map(([key, label, Icon]) => (
                <button
                  key={key}
                  aria-pressed={tab === key}
                  onClick={() => {
                    setTab(key)
                    search('')
                  }}
                >
                  <Icon />
                  {label} <b>{batch[key].length}</b>
                </button>
              ))}
            </div>
            <label className="search">
              <Search />
              <input
                type="search"
                placeholder="Search roster"
                aria-label="Search roster"
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </label>
          </div>
          {rows.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Player</th>
                    <th>{member ? 'Member since' : 'Waiting since'}</th>
                    <th>{member ? at.slice(0, 7) + ' fee' : offer ? 'Offer ends' : 'Position'}</th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map((p) => (
                    <tr
                      key={p.phone}
                      onClick={() => open({ kind: 'manage', batch: current, person: p })}
                    >
                      <td>
                        <div className="row">
                          <span className="initials">
                            {playerName(p)
                              .split(' ')
                              .map((w) => w[0])
                              .slice(0, 2)
                              .join('')}
                          </span>
                          <div>
                            <strong>{playerName(p)}</strong>
                            <small>{p.phone}</small>
                          </div>
                        </div>
                      </td>
                      <td>{dateLabel(p.memberSince || p.joinedAt)}</td>
                      <td>
                        {member ? (
                          <span className={'status ' + (p.paid ? 'member' : 'waiting')}>
                            {p.paid ? 'Paid' : 'Unpaid'}
                          </span>
                        ) : offer ? (
                          dateLabel(p.expiresAt)
                        ) : (
                          '#' + p.position
                        )}
                      </td>
                      <td>
                        <button className="round" aria-label={'Manage ' + playerName(p)}>
                          <ChevronRight />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty title={query ? 'No players found' : 'No ' + tab + ' yet'}>
              {query ? 'Try another name or number.' : 'This roster updates when a booking changes.'}
            </Empty>
          )}
          <footer>{money(batch)} per month · All times in IST</footer>
        </section>
      </div>
    </>
  )
}
