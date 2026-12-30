import React, { useState, useEffect } from 'react'
import { ArrowRight, CircleCheck, History, LogOut, Phone, Timer } from 'lucide-react'
import { api, Modal, Status, title, dateLabel, money, Schedule, playerName } from './common'

const messages = {
  already_in: 'This phone already has a place, offer or waitlist entry in this batch.',
  time_clash: 'This batch overlaps another booking, offer or waitlist entry for this phone.',
  no_offer: 'There is no active offer. Check your booking history for the expiry time.',
  not_in: 'This player is no longer in this batch.',
  not_member: 'Only current members can record a fee.',
  already_paid: 'This membership already has a payment for the selected month.',
}
const labels = {
  join: 'Join',
  leave: 'Leave',
  accept: 'Accept offer',
  pay: 'Fee',
  expire: 'Offer ended',
  fee_check: 'Fee check',
  offer: 'Spot offered',
}
function HistoryList({ phone }) {
  const [items, set] = useState(null)
  const [error, fail] = useState('')
  useEffect(() => {
    api('people/' + phone + '/history')
      .then(set)
      .catch((e) => fail(e.message))
  }, [phone])
  if (error) return <p role="alert">{error}</p>
  if (!items) return <p>Loading history…</p>
  return (
    <>
      <p>{phone} · All times in IST</p>
      {items.length === 0 && <p>No booking activity for this number.</p>}
      {items
        .slice()
        .reverse()
        .map((h) => (
          <div className="event" key={h.id}>
            <strong>
              {h.batch} · {labels[h.action]} {h.month}
            </strong>
            <span>{h.result.replaceAll('_', ' ')}</span>
            <small>
              {h.at.slice(0, 10)} · {h.at.slice(11, 19)} IST
            </small>
          </div>
        ))}
    </>
  )
}

function Countdown({ until, refresh }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const seconds = Math.max(0, Math.ceil((Date.parse(until) - now) / 1000))
  useEffect(() => {
    if (seconds === 0) refresh()
  }, [seconds])
  return (
    <p className="notice">
      <Timer />
      Offer ends {dateLabel(until)} IST
      <br />
      {Math.floor(seconds / 3600)}h {Math.floor((seconds % 3600) / 60)}m {seconds % 60}s remaining
    </p>
  )
}

export default function Dialogs({ modal, open, close, data, desk, profile, identify, refresh, go }) {
  const { kind } = modal
  const batch = data.batches.find((b) => b.id === modal.batch)
  const [phone, setPhone] = useState(desk ? '' : profile.phone)
  const [name, setName] = useState(desk ? '' : profile.name)
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')
  const p = !desk
    ? batch?.mine
    : batch &&
      [...batch.members, ...batch.waiting, ...batch.offers].find((r) => r.phone === modal.person?.phone)
  const month = data.at.slice(0, 7)
  const joining = kind === 'join'
  const isLookup = kind === 'lookup'
  const labels = {
    info: 'How it works',
    profile: profile.phone ? 'Player profile' : 'Find my bookings',
    lookup: 'Player history',
    history: 'Booking history',
    join: desk ? 'Add player' : batch?.free ? 'Book a spot' : 'Join the waitlist',
    manage: desk ? 'Player details' : 'Your booking',
    leave: 'Leave this batch?',
    pay: 'Record payment?',
    done: modal.message,
  }
  async function submit(action) {
    if (busy) return
    setBusy(true)
    fail('')
    try {
      const key = phone.replace(/\D/g, '').slice(-10)
      if (joining || kind === 'profile' || isLookup) {
        if (
          !/^\+?[\d ()-]+$/.test(phone.trim()) ||
          phone.replace(/\D/g, '').length > 15 ||
          key.length !== 10
        ) {
          throw new Error('Enter a valid 10-digit phone number.')
        }
        if (isLookup) return open({ kind: 'history', phone: key })
        if (kind === 'profile') {
          identify({ phone: key, name: name.trim() })
          close()
          return go('/bookings')
        }
        if (!name.trim()) throw new Error('Enter the player’s name.')
      }
      const body = { action, batch: batch.id, phone: joining ? phone : p.phone }
      if (joining) body.name = name.trim()
      if (action === 'pay') body.month = month
      const { result } = await api('events', { body })
      if (joining && !desk && !messages[result]) identify({ phone: key, name: name.trim() })
      await refresh()
      if (messages[result]) return fail(messages[result])
      const wait = result.startsWith('waiting_')
      const message = wait
        ? 'You’re on the waitlist'
        : { left: 'Booking removed', paid: 'Payment recorded', member: 'Spot confirmed' }[result]
      const detail = wait
        ? 'Position #' +
          result.split('_')[1] +
          '. When a spot opens, the first person in line has 24 hours to accept.'
        : result === 'paid'
          ? money(batch) + ' marked paid for ' + month + '.'
          : result === 'left'
            ? 'Any open spot goes to the first person waiting.'
            : 'The player is now a member of this batch.'
      open({ kind: 'done', message, detail, batch: batch.id })
    } catch (e) {
      fail(e.message)
    } finally {
      setBusy(false)
    }
  }
  const actionButton = (action, text, style = 'dark') => (
    <button disabled={busy} className={'btn ' + style} onClick={() => submit(action)}>
      {busy ? 'Saving…' : text}
      <ArrowRight />
    </button>
  )
  return (
    <Modal title={labels[kind]} close={() => !busy && close()}>
      {kind === 'info' && (
        <div className="steps">
          <h3>01 &nbsp; Choose a batch</h3>
          <p>
            Use one phone number per player. Bookings, offers and waitlist entries can’t overlap on the
            same day.
          </p>
          <h3>02 &nbsp; Get the next open spot</h3>
          <p>
            When a batch fills up, join the waitlist. The first person waiting gets 24 hours to accept a
            spot in My bookings. If they leave or time runs out, the offer goes to the next person.
          </p>
          <h3>03 &nbsp; Keep your membership</h3>
          <p>
            From the second month, pay by the end of the 7th. The front desk records fees. Unpaid
            memberships end at midnight on the 8th, Indian time.
          </p>
          <button className="btn dark wide" onClick={close}>
            Got it
          </button>
        </div>
      )}
      {kind === 'history' && <HistoryList phone={modal.phone} />}
      {batch && (
        <div className="recap">
          <div className="row between">
            <strong>
              {title(batch)} · {batch.id}
            </strong>
            <strong>{money(batch)}/mo</strong>
          </div>
          <Schedule batch={batch} />
        </div>
      )}
      {(joining || kind === 'profile' || isLookup) && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            submit('join')
          }}
        >
          {joining && (
            <>
              <p>
                {batch.free
                  ? batch.free +
                    ' open spot' +
                    (batch.free === 1 ? '' : 's') +
                    '. Your membership starts immediately if a spot is still available.'
                  : 'Next in line at #' +
                    ((batch.waitingCount ?? batch.waiting.length) + 1) +
                    '. Check My bookings for your 24-hour offer.'}
              </p>
              <label>
                Player name
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  maxLength="60"
                  placeholder="Full name"
                />
              </label>
            </>
          )}
          <label>
            Phone number
            <input
              type="tel"
              required
              autoComplete="tel"
              value={phone}
              onChange={(e) => {
                setPhone(e.target.value)
                if (!joining) setName('')
              }}
              placeholder="10-digit mobile number"
              maxLength="24"
            />
          </label>
          {!desk && (
            <p className="hint">
              This number identifies the player on this device. Use a sample number for the demo.
            </p>
          )}
          <button className="btn lime wide" disabled={busy}>
            {busy
              ? 'Saving…'
              : isLookup
                ? 'View history'
                : joining
                  ? batch.free
                    ? 'Confirm booking'
                    : 'Join waitlist'
                  : 'View my bookings'}
            <ArrowRight />
          </button>
          {kind === 'profile' && profile.phone && (
            <button
              type="button"
              className="btn soft wide"
              onClick={() => {
                identify({ name: '', phone: '' })
                close()
                go('/')
              }}
            >
              <LogOut />
              Forget this player
            </button>
          )}
        </form>
      )}
      {kind === 'manage' && p && (
        <>
          <div className="row between">
            <strong>{playerName(p)}</strong>
            <Status entry={p} />
          </div>
          <p className="row">
            <Phone />
            {p.phone}
          </p>
          {p.status === 'waiting' && (
            <p>
              Waiting since {dateLabel(p.joinedAt)} IST.{' '}
              {p.position === 1 ? 'Next in line.' : p.position - 1 + ' ahead in line.'}
            </p>
          )}
          {p.status === 'offered' && (
            <>
              <Countdown until={p.expiresAt} refresh={refresh} />
              {actionButton('accept', 'Accept offer', 'lime')}
            </>
          )}
          {p.status === 'member' && (
            <>
              <p>Member since {dateLabel(p.memberSince)} IST</p>
              <p className="notice">
                {month} ·{' '}
                {p.paid ? 'Fee paid' : desk ? 'Fee unpaid' : 'Fee not recorded. Contact the front desk.'}
              </p>
              {!p.paid && desk && (
                <button className="btn lime" onClick={() => open({ ...modal, kind: 'pay' })}>
                  Record fee
                  <ArrowRight />
                </button>
              )}
            </>
          )}
          <div className="row actions">
            <button className="btn soft" onClick={() => open({ kind: 'history', phone: p.phone })}>
              <History />
              History
            </button>
            <button className="btn danger" onClick={() => open({ ...modal, kind: 'leave' })}>
              Leave batch
            </button>
          </div>
        </>
      )}
      {['leave', 'pay', 'manage'].includes(kind) && !p && (
        <p>This entry is no longer active. Check the player’s booking history.</p>
      )}
      {kind === 'leave' && p && (
        <>
          <p>
            {playerName(p)} will lose this place. Rejoining puts the player at the back of any waitlist.
          </p>
          <div className="row actions">
            <button className="btn soft" onClick={close}>
              Keep booking
            </button>
            {actionButton('leave', 'Confirm leave', 'danger')}
          </div>
        </>
      )}
      {kind === 'pay' && p && (
        <>
          <p>
            Mark {money(batch)} as received from {playerName(p)} for {month}. This records a fee in the
            register. No money will be transferred.
          </p>
          {actionButton('pay', 'Confirm payment')}
        </>
      )}
      {kind === 'done' && (
        <>
          <p className="notice">
            <CircleCheck />
            {modal.detail}
          </p>
          <button
            className="btn dark wide"
            onClick={() => {
              close()
              if (!desk) go('/bookings')
            }}
          >
            {desk ? 'Back to roster' : 'My bookings'}
            <ArrowRight />
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </Modal>
  )
}
