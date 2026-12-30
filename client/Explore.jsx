import React, { useState, useRef } from 'react'
import {
  ArrowUpRight,
  ArrowRight,
  Bookmark,
  LayoutGrid,
  List,
  MapPin,
  SlidersHorizontal,
  CircleHelp,
  Check,
  UsersRound,
  Clock3,
  ChevronRight,
} from 'lucide-react'
import { Empty, Status, Modal, Schedule, money, period, groupBySport, title } from './common'

const symbols = {
  Cricket: (
    <>
      <path d="m3 14 10-10 6 6L9 20a1.4 1.4 0 0 1-2 0l-4-4a1.4 1.4 0 0 1 0-2Zm12-8 4-4 2 2-4 4M5 12l6 6" />
      <circle cx="18.5" cy="18.5" r="3" />
    </>
  ),
  Football: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="m12 7 5 3-2 6H9l-2-6zM12 7V3M7 10 3 9M17 10l4-1M9 16l-2 4M15 16l2 4" />
    </>
  ),
  Badminton: (
    <g transform="rotate(40 12 12)">
      <path d="M8.5 16 5 3l3.5 1L12 2l3.5 2L19 3l-3.5 13v2a3.5 3.5 0 0 1-7 0zM8.5 16h7M8 13h8M8.5 4l2 9M15.5 4l-2 9" />
    </g>
  ),
  Basketball: (
    <g transform="rotate(-33 12 12)">
      <circle cx="12" cy="12" r="10" />
      <path d="M2 12h20M12 2v20M5.5 4.5q7 7.5 0 15M18.5 4.5q-7 7.5 0 15" />
    </g>
  ),
  Tennis: (
    <>
      <ellipse cx="15.4" cy="8.6" rx="5.5" ry="7.3" transform="rotate(45 15.4 8.6)" />
      <path d="M9 10 7.7 16.3 14 15M8 16l-5 5M5.8 17.5l-3 3 1 1 3-3" />
      <circle cx="18.7" cy="19.1" r="2.5" />
    </>
  ),
  Volleyball: (
    <>
      <circle cx="12" cy="12" r="10" />
      {[0, 120, 240].map((angle) => (
        <path
          key={angle}
          transform={'rotate(' + angle + ' 12 12)'}
          d="M12 12Q8 8 9 2.5M6.1 4Q5 10 9 13.75"
        />
      ))}
    </>
  ),
}
function SportsIcon({ name }) {
  if (!symbols[name]) return <LayoutGrid />
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      {symbols[name]}
    </svg>
  )
}

function Banner({ open }) {
  const banner = useRef()
  function move(e) {
    if (e.pointerType !== 'mouse' || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const r = e.currentTarget.getBoundingClientRect()
    banner.current.style.setProperty('--dx', ((e.clientX - r.left) / r.width - 0.5) * 13 + 'px')
    banner.current.style.setProperty('--dy', ((e.clientY - r.top) / r.height - 0.5) * 9 + 'px')
  }
  return (
    <section
      className="hero"
      ref={banner}
      onPointerMove={move}
      onPointerLeave={() => banner.current.removeAttribute('style')}
    >
      <div className="turf" />
      <div className="intro">
        <div className="eyebrow">
          <i /> Khelbaadi Turfs <span> / </span> Indore
        </div>
        <h1>
          Find your <em>batch.</em>
        </h1>
        <p>Book a coaching spot or join the waitlist.</p>
        <button onClick={() => open({ kind: 'info' })}>
          <CircleHelp />
          How it works
          <ChevronRight />
        </button>
      </div>
    </section>
  )
}

function BatchCard({ batch: b, open, saved, toggle }) {
  const full = !b.free
  return (
    <article className="batch">
      <div className="photo">
        <img src={'/art/' + b.id + '.webp'} alt="" />
        {b.mine ? (
          <Status entry={b.mine} />
        ) : (
          <span className={'availability' + (full ? ' full' : '')}>
            <i />
            {full ? 'Waitlist only' : b.free + ' spot' + (b.free > 1 ? 's' : '') + ' left'}
          </span>
        )}
        <button
          className="save"
          aria-label={(saved ? 'Unsave ' : 'Save ') + b.name + ' ' + b.id}
          aria-pressed={saved}
          onClick={toggle}
        >
          <Bookmark fill={saved ? 'currentColor' : 'none'} />
        </button>
      </div>
      <div className="batch-body">
        <div className="row between">
          <h3>{title(b)}</h3>
          <span className="batch-id">{b.id}</span>
        </div>
        <Schedule batch={b} />
        <div className="bottom row between">
          <div className="price">
            <strong>{money(b)}</strong>
            <span> / month</span>
          </div>
          <button
            className={'btn ' + (full && !b.mine ? 'dark' : 'lime')}
            onClick={() => open({ kind: b.mine ? 'manage' : 'join', batch: b.id })}
          >
            {b.mine ? 'Manage' : full ? 'Join waitlist' : 'Book spot'}
            <ArrowUpRight />
          </button>
        </div>
      </div>
    </article>
  )
}

const defaults = { venue: 'All venues', time: 'Any time', availability: 'All batches', saved: false }
function Filters({ courses, filters, apply, close, saved }) {
  const [draft, set] = useState(filters)
  const choices = [
    ['venue', 'Venue', ['All venues', ...new Set(courses.map((b) => b.venue))], MapPin],
    ['time', 'Time of day', ['Any time', 'Morning', 'Evening'], Clock3],
    ['availability', 'Availability', ['All batches', 'Spots open', 'Waitlist only'], UsersRound],
  ]
  return (
    <Modal title="Filter batches" close={close}>
      {choices.map(([key, label, options, Icon]) => (
        <fieldset key={key}>
          <legend>
            <Icon />
            {label}
          </legend>
          <div className="row wrap">
            {options.map((o) => (
              <button
                key={o}
                className="chip"
                aria-pressed={draft[key] === o}
                onClick={() => set({ ...draft, [key]: o })}
              >
                {o}
              </button>
            ))}
          </div>
        </fieldset>
      ))}
      <label className="checkbox">
        <input
          type="checkbox"
          checked={draft.saved}
          onChange={(e) => set({ ...draft, saved: e.target.checked })}
        />
        Saved batches only ({saved.length})
      </label>
      <div className="row actions">
        <button className="btn soft" onClick={() => set(defaults)}>
          Reset
        </button>
        <button className="btn dark" onClick={() => apply(draft)}>
          Apply filters
          <Check />
        </button>
      </div>
    </Modal>
  )
}

export function Explore({ courses, open }) {
  const [active, select] = useState('All sports')
  const [list, view] = useState(false)
  const [filters, setFilters] = useState(defaults)
  const [filtering, showFilters] = useState(false)
  const [saved, save] = useState(() => JSON.parse(localStorage.getItem('saved') || '[]'))
  const num = Object.keys(defaults).filter((k) => filters[k] !== defaults[k]).length
  const groups = groupBySport(courses)
  // Show each sport once before showing its second session.
  const sports = [...groups.keys()]
  const rounds = Math.max(0, ...sports.map((s) => groups.get(s).length))
  const all = Array.from({ length: rounds }, (_, i) => sports.map((s) => groups.get(s)[i]))
    .flat()
    .filter(Boolean)
  const visible = (groups.get(active) ?? all).filter(
    (b) =>
      (!filters.saved || saved.includes(b.id)) &&
      (filters.venue === defaults.venue || b.venue === filters.venue) &&
      (filters.time === defaults.time || period(b) === filters.time) &&
      (filters.availability === defaults.availability ||
        (filters.availability === 'Spots open') === !!b.free)
  )

  function toggle(id) {
    const next = saved.includes(id) ? saved.filter((x) => x !== id) : [...saved, id]
    localStorage.setItem('saved', JSON.stringify(next))
    save(next)
  }

  return (
    <>
      <Banner open={open} />
      <div className="toolbar">
        <div className="row sports">
          {['All sports', ...sports].map((item) => (
            <button
              key={item}
              className="chip"
              aria-pressed={item === active}
              onClick={() => select(item)}
            >
              <SportsIcon name={item} />
              {item}
            </button>
          ))}
        </div>
        <div className="row tools">
          <button className="chip filter" onClick={() => showFilters(true)} aria-label="Filters">
            <SlidersHorizontal />
            <span>Filters</span>
            {num > 0 && <b>{num}</b>}
          </button>
          <div className="view">
            <button onClick={() => view(false)} aria-pressed={!list} aria-label="Grid view">
              <LayoutGrid />
            </button>
            <button onClick={() => view(true)} aria-pressed={list} aria-label="List view">
              <List />
            </button>
          </div>
        </div>
      </div>
      <section aria-label="Coaching batches" className={'catalogue' + (list ? ' list' : '')}>
        {visible.map((b) => (
          <BatchCard
            key={b.id}
            batch={b}
            saved={saved.includes(b.id)}
            toggle={() => toggle(b.id)}
            open={open}
          />
        ))}
      </section>
      {!visible.length && (
        <Empty
          title="No matching batches"
          action="Clear filters"
          onClick={() => {
            select('All sports')
            setFilters(defaults)
          }}
        >
          Try another sport, venue or time.
        </Empty>
      )}
      {filtering && (
        <Filters
          courses={courses}
          filters={filters}
          saved={saved}
          close={() => showFilters(false)}
          apply={(draft) => {
            setFilters(draft)
            showFilters(false)
          }}
        />
      )}
    </>
  )
}

export function MyBookings({ courses, phone, open, go }) {
  const mine = courses.filter((b) => b.mine)
  return (
    <section>
      <div className="heading row between wrap">
        <h1>My bookings</h1>
        {phone && (
          <button className="btn soft" onClick={() => open({ kind: 'history', phone })}>
            Booking history
            <ArrowRight />
          </button>
        )}
      </div>
      {phone ? (
        mine.length ? (
          <div className="reservations">
            {mine.map((b) => (
              <article className="reservation" key={b.id}>
                <img src={'/art/' + b.id + '.webp'} alt="" />
                <div>
                  <Status entry={b.mine} />
                  <h3>
                    {title(b)} · {b.id}
                  </h3>
                  <Schedule batch={b} />
                </div>
                <button className="btn dark" onClick={() => open({ kind: 'manage', batch: b.id })}>
                  {b.mine.status === 'offered' ? 'Review offer' : 'Manage'}
                  <ArrowRight />
                </button>
              </article>
            ))}
          </div>
        ) : (
          <Empty title="No active bookings" onClick={() => go('/')}>
            Check your history for past bookings and expired offers.
          </Empty>
        )
      ) : (
        <Empty
          title="Find your bookings"
          action="Enter phone number"
          onClick={() => open({ kind: 'profile' })}
        >
          Use the phone number you booked with to see your spots, offers and waitlist positions.
        </Empty>
      )}
    </section>
  )
}
