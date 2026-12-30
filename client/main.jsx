import React, { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ArrowUpRight, ChevronDown, Compass, Ticket, UserRound, PanelsTopLeft } from 'lucide-react'
import { Explore, MyBookings } from './Explore'
import Desk from './Desk'
import Dialogs from './Dialogs'
import { api } from './common'
import '@fontsource-variable/dm-sans/wght.css'
import '@fontsource/anton/latin-400.css'
import './style.css'

function App() {
  const [route, routeTo] = useState(location.pathname)
  const [profile, setProfile] = useState(
    () => JSON.parse(localStorage.getItem('player') || 'null') || { phone: '', name: '' }
  )
  const [modal, open] = useState(null)
  const [state, setState] = useState(null)
  const [error, fail] = useState('')
  const desk = route === '/desk'
  const mode = desk ? 'desk' : 'parent:' + profile.phone
  const data = mode === state?.mode ? state.data : null
  const latest = useRef(0)
  const refresh = useCallback(async () => {
    const seq = ++latest.current
    try {
      const data = await api(desk ? 'desk' : 'batches', { phone: profile.phone })
      if (latest.current === seq) {
        setState({ mode, data })
        fail('')
      }
    } catch (e) {
      if (latest.current === seq) fail(e.message)
    }
  }, [mode])
  useEffect(() => {
    refresh()
    const timer = setInterval(() => {
      if (!document.hidden) refresh()
    }, 10_000)
    window.addEventListener('focus', refresh)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', refresh)
    }
  }, [refresh])
  useEffect(() => {
    const restore = () => {
      open(null)
      routeTo(location.pathname)
    }
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [])
  useEffect(() => {
    document.title =
      (desk ? 'Front desk' : route === '/bookings' ? 'My bookings' : 'Explore batches') +
      ' · Khelbaadi Turfs'
  }, [route])
  function go(path) {
    if (path !== route) history.pushState({}, '', path)
    routeTo(path)
    open(null)
    window.scrollTo(0, 0)
  }
  function identify(player) {
    localStorage.setItem('player', JSON.stringify(player))
    setProfile(player)
  }
  function link(path) {
    return {
      href: path,
      'aria-current': path === route ? 'page' : undefined,
      onClick: (e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        e.preventDefault()
        go(path)
      },
    }
  }
  const hasOffer = data?.batches.some((b) => b.mine?.status === 'offered')
  return (
    <>
      <header className="navbar">
        <div className="container">
          <a className="brand" {...link('/')}>
            <img src="/mark.svg" alt="" />
            Khelbaadi
          </a>
          <nav>
            <a {...link('/')}>
              <Compass />
              Explore batches
            </a>
            <a {...link('/bookings')}>
              <Ticket />
              My bookings{hasOffer && <i className="dot" />}
            </a>
          </nav>
          <div className="row account">
            <a className="desk-link" {...link('/desk')}>
              <PanelsTopLeft />
              Front desk
              <ArrowUpRight />
            </a>
            <button
              className="user"
              aria-label="Player profile"
              onClick={() => open({ kind: 'profile' })}
            >
              <span>{profile.name ? profile.name[0].toUpperCase() : <UserRound />}</span>
              <ChevronDown />
            </button>
          </div>
        </div>
      </header>
      <main className="container">
        {error && (
          <div role="alert">
            {error} <button onClick={refresh}>Retry</button>
          </div>
        )}
        {!data && !error && <p className="loading">Loading batches…</p>}
        {data &&
          (desk ? (
            <Desk courses={data.batches} open={open} at={data.at} />
          ) : route === '/bookings' ? (
            <MyBookings courses={data.batches} open={open} phone={profile.phone} go={go} />
          ) : (
            <Explore courses={data.batches} open={open} />
          ))}
      </main>
      <footer className="container page-footer row between">
        <span>Khelbaadi Turfs · Indore</span>
        <span>All times in IST</span>
      </footer>
      {modal && data && (
        <Dialogs
          key={modal.kind}
          modal={modal}
          data={data}
          open={open}
          close={() => open(null)}
          desk={desk}
          go={go}
          profile={profile}
          identify={identify}
          refresh={refresh}
        />
      )}
    </>
  )
}

createRoot(document.querySelector('#root')).render(<App />)
