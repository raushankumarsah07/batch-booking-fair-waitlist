import React, { useEffect, useRef } from 'react'
import { X, CalendarDays, Clock3, MapPin, Inbox, ArrowUpRight } from 'lucide-react'

export const title = (b) => b.name.replace(/\b\w/g, (c) => c.toUpperCase())
export const money = (b) => '₹' + b.monthly_fee_inr.toLocaleString('en-IN')
export function groupBySport(courses) {
  const groups = new Map()
  for (const batch of courses) {
    if (!groups.has(batch.sport)) groups.set(batch.sport, [])
    groups.get(batch.sport).push(batch)
  }
  return groups
}
export const period = (b) => (Number(b.starts.slice(0, 2)) < 12 ? 'Morning' : 'Evening')
export const playerName = (p) => p.name || 'Player · ' + p.phone.slice(-4)
export const dateLabel = (at) =>
  new Date(at).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
export const times = (b) => {
  const [start, end] = [b.starts, b.ends].map((time) => {
    const [h, m] = time.split(':').map(Number)
    return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + (h < 12 ? ' AM' : ' PM')
  })
  return start.slice(0, -3) + ' – ' + end
}
export function Schedule({ batch: b }) {
  return (
    <div className="schedule">
      <span>
        <MapPin />
        {b.venue}
      </span>
      <span>
        <CalendarDays />
        {b.days.join(', ')}
      </span>
      <span>
        <Clock3 />
        {times(b)}
      </span>
    </div>
  )
}
export function Status({ entry: p }) {
  return (
    <span className={'status ' + p.status}>
      {p.status === 'offered'
        ? 'Spot offered'
        : p.status === 'member'
          ? 'Confirmed'
          : 'Waitlist #' + p.position}
    </span>
  )
}
export function Modal({ title, children, close }) {
  const ref = useRef()
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    document.body.classList.add('overlay')
    return () => {
      dialog.close()
      document.body.classList.remove('overlay')
    }
  }, [])
  return (
    <dialog
      aria-labelledby="modal-title"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section className="modal-content">
        <div className="row between">
          <h2 id="modal-title">{title}</h2>
          <button className="round" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  )
}
export function Empty({ title, children, action = 'Explore batches', onClick }) {
  return (
    <div className="empty">
      <Inbox />
      <h3>{title}</h3>
      <p>{children}</p>
      {onClick && (
        <button className="btn dark" onClick={onClick}>
          {action}
          <ArrowUpRight />
        </button>
      )}
    </div>
  )
}
export async function api(path, { phone, body, signal } = {}) {
  const headers = {}
  if (phone) headers['x-player-phone'] = phone
  if (body) headers['Content-Type'] = 'application/json'
  const response = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    body: JSON.stringify(body),
    headers,
    signal,
  })
  if (!response.headers.get('content-type')?.includes('json'))
    throw new Error('The server is unavailable. Please try again.')
  const data = await response.json()
  if (!response.ok) throw new Error(data.error)
  return data
}
