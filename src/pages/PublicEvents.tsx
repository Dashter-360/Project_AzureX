import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import RichContent from '../components/RichContent'
import './PublicEvents.css'

type PublicEvent = {
  id: string
  title: string
  description: string
  event_type: string
  start_at: string
  end_at: string | null
  location: string | null
  cover_image_url: string | null
}

type EventStatus = 'LIVE' | 'UPCOMING' | 'COMPLETED'

function getStatus(event: PublicEvent, now: number): EventStatus {
  const start = new Date(event.start_at).getTime()
  const end = event.end_at ? new Date(event.end_at).getTime() : Number.POSITIVE_INFINITY
  if (start <= now && end >= now) return 'LIVE'
  return end < now ? 'COMPLETED' : 'UPCOMING'
}

function formatDate(value: string, style: 'full' | 'short' = 'full') {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Date to be announced'
  return date.toLocaleString(undefined, style === 'full'
    ? { dateStyle: 'full', timeStyle: 'short' }
    : { dateStyle: 'medium', timeStyle: 'short' })
}

function getCountdown(value: string, now: number) {
  const difference = Math.max(0, new Date(value).getTime() - now)
  const days = Math.floor(difference / 86_400_000)
  const hours = Math.floor((difference % 86_400_000) / 3_600_000)
  const minutes = Math.floor((difference % 3_600_000) / 60_000)
  const seconds = Math.floor((difference % 60_000) / 1000)
  return { days, hours, minutes, seconds }
}

function calendarDate(value: string) {
  return new Date(value).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
}

function escapeCalendarText(value: string) {
  return value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;')
}

export default function PublicEvents() {
  const [events, setEvents] = useState<PublicEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedEvent, setSelectedEvent] = useState<PublicEvent | null>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [statusFilter, setStatusFilter] = useState('all')
  const [sortOrder, setSortOrder] = useState('soonest')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [showPast, setShowPast] = useState(false)
  const [now, setNow] = useState(Date.now())
  const [notice, setNotice] = useState('')

  const loadEvents = useCallback(async () => {
    setLoading(true)
    const { data, error: queryError } = await supabase
      .from('events')
      .select('id, title, description, event_type, start_at, end_at, location, cover_image_url')
      .eq('is_published', true)
      .order('start_at', { ascending: true })

    if (queryError) {
      setError('Events are temporarily unavailable. Please check back soon.')
      setEvents([])
    } else {
      setError('')
      setEvents((data || []) as PublicEvent[])
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    void loadEvents()
    const channel = supabase.channel('public-events-feed')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, () => { void loadEvents() })
      .subscribe()
    const clock = window.setInterval(() => setNow(Date.now()), 1000)
    return () => {
      window.clearInterval(clock)
      void supabase.removeChannel(channel)
    }
  }, [loadEvents])

  useEffect(() => {
    if (!events.length) return
    const eventId = new URLSearchParams(window.location.search).get('event')
    if (eventId) {
      const match = events.find((event) => event.id === eventId)
      if (match) setSelectedEvent(match)
    }
  }, [events])

  useEffect(() => {
    if (!notice) return
    const timeout = window.setTimeout(() => setNotice(''), 2600)
    return () => window.clearTimeout(timeout)
  }, [notice])

  const upcomingEvents = useMemo(
    () => events.filter((event) => getStatus(event, now) !== 'COMPLETED'),
    [events, now],
  )
  const pastEvents = useMemo(
    () => events.filter((event) => getStatus(event, now) === 'COMPLETED'),
    [events, now],
  )
  const eventTypes = useMemo(
    () => Array.from(new Set(events.map((event) => event.event_type).filter(Boolean))).sort(),
    [events],
  )
  const activeEvents = showPast ? pastEvents : upcomingEvents
  const filteredEvents = useMemo(() => {
    const search = searchTerm.trim().toLowerCase()
    const filtered = activeEvents.filter((event) => {
      const matchesSearch = !search || [event.title, event.description, event.location || '', event.event_type]
        .some((value) => value.replace(/<[^>]*>/g, ' ').toLowerCase().includes(search))
      const matchesType = typeFilter === 'all' || event.event_type === typeFilter
      const status = getStatus(event, now)
      const matchesStatus = statusFilter === 'all' || status.toLowerCase() === statusFilter
      return matchesSearch && matchesType && matchesStatus
    })
    return filtered.sort((a, b) => sortOrder === 'latest'
      ? new Date(b.start_at).getTime() - new Date(a.start_at).getTime()
      : new Date(a.start_at).getTime() - new Date(b.start_at).getTime())
  }, [activeEvents, searchTerm, typeFilter, statusFilter, sortOrder, now])

  const featuredEvent = upcomingEvents.find((event) => getStatus(event, now) === 'LIVE')
    || upcomingEvents.find((event) => new Date(event.start_at).getTime() > now)

  function openEvent(event: PublicEvent) {
    setSelectedEvent(event)
    const url = new URL(window.location.href)
    url.searchParams.set('event', event.id)
    window.history.replaceState({}, '', url)
  }

  function closeEvent() {
    setSelectedEvent(null)
    const url = new URL(window.location.href)
    url.searchParams.delete('event')
    window.history.replaceState({}, '', url)
  }

  async function shareEvent(event: PublicEvent) {
    const url = new URL(window.location.href)
    url.searchParams.set('event', event.id)
    const shareData = { title: event.title, text: `Join us for ${event.title} on AzureX!`, url: url.toString() }
    try {
      if (navigator.share) {
        await navigator.share(shareData)
      } else {
        await navigator.clipboard.writeText(url.toString())
        setNotice('Event link copied to clipboard!')
      }
    } catch (shareError) {
      if (shareError instanceof Error && shareError.name === 'AbortError') return
      try {
        await navigator.clipboard.writeText(url.toString())
        setNotice('Event link copied to clipboard!')
      } catch {
        setNotice('Unable to share this event from this browser.')
      }
    }
  }

  function addToCalendar(event: PublicEvent) {
    const start = calendarDate(event.start_at)
    const end = calendarDate(event.end_at || new Date(new Date(event.start_at).getTime() + 60 * 60 * 1000).toISOString())
    const description = escapeCalendarText(event.description.replace(/<[^>]*>/g, ' '))
    const location = escapeCalendarText(event.location || 'AzureX Minecraft Server')
    const title = escapeCalendarText(event.title)
    const calendar = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//AzureX//Community Events//EN',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      `UID:${event.id}@azurex.site`,
      `DTSTAMP:${calendarDate(new Date().toISOString())}`,
      `DTSTART:${start}`,
      `DTEND:${end}`,
      `SUMMARY:${title}`,
      `DESCRIPTION:${description}`,
      `LOCATION:${location}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n')
    const blob = new Blob([calendar], { type: 'text/calendar;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = `${event.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'azurex-event'}.ics`
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
    URL.revokeObjectURL(url)
    setNotice('Calendar file downloaded.')
  }

  const renderEventCard = (event: PublicEvent, featured = false) => {
    const status = getStatus(event, now)
    const countdown = status === 'UPCOMING' ? getCountdown(event.start_at, now) : null
    return (
      <article className={`public-event-card ${viewMode === 'list' ? 'public-event-card-list' : ''} ${status === 'COMPLETED' ? 'public-event-past' : ''}`} key={event.id}>
        <button type="button" className="public-event-image-button" onClick={() => openEvent(event)} aria-label={`View ${event.title}`}>
          {event.cover_image_url
            ? <img src={event.cover_image_url} alt="" loading="lazy" />
            : <span className="public-event-placeholder">AZUREX</span>}
          {featured && <span className="public-event-featured">FEATURED</span>}
          <span className={`public-event-status public-event-status-${status.toLowerCase()}`}>{status}</span>
        </button>
        <div className="public-event-card-content">
          <span className="public-event-type">{event.event_type.replace(/_/g, ' ')}</span>
          <h3>{event.title}</h3>
          <RichContent html={event.description} className="public-event-card-description" />
          <div className="public-event-meta">
            <span>◷ {formatDate(event.start_at, 'short')}</span>
            {event.location && <span>⌖ {event.location}</span>}
          </div>
          {countdown && <div className="public-event-countdown"><small>STARTS IN</small><div><strong>{countdown.days}<small>d</small></strong><strong>{String(countdown.hours).padStart(2, '0')}<small>h</small></strong><strong>{String(countdown.minutes).padStart(2, '0')}<small>m</small></strong><strong>{String(countdown.seconds).padStart(2, '0')}<small>s</small></strong></div></div>}
          <div className="public-event-card-actions">
            <button type="button" onClick={() => openEvent(event)}>VIEW EVENT <span>↗</span></button>
            <button type="button" className="public-event-share-small" onClick={() => void shareEvent(event)} aria-label={`Share ${event.title}`}>SHARE</button>
          </div>
        </div>
      </article>
    )
  }

  return (
    <main className="public-events-page">
      <header className="public-events-nav">
        <Link to="/" className="public-events-brand"><img src="/images/azurex-logo.png" alt="AzureX Paradise" /></Link>
        <nav><Link to="/">Home</Link><Link to="/store">Store</Link><Link to="/login" className="public-events-join">Join AzureX ↗</Link></nav>
      </header>

      <section className="public-events-hero">
        <span>THE AZUREX COMMUNITY</span>
        <h1>EVENTS &amp; <strong>TOURNAMENTS.</strong></h1>
        <p>Discover what's happening across AzureX. Join the action, compete with the community and make your mark.</p>
        <div className="public-events-hero-stats">
          <div><strong>{upcomingEvents.length}</strong><span>ACTIVE EVENTS</span></div>
          <div><strong>{pastEvents.length}</strong><span>PAST EVENTS</span></div>
          <div><strong>{events.filter((event) => getStatus(event, now) === 'LIVE').length}</strong><span>LIVE RIGHT NOW</span></div>
        </div>
      </section>

      {featuredEvent && !showPast && !loading && (
        <section className="public-events-featured">
          <div className="public-events-featured-image">
            {featuredEvent.cover_image_url ? <img src={featuredEvent.cover_image_url} alt="" /> : <div className="public-event-placeholder">AZUREX</div>}
          </div>
          <div className="public-events-featured-content">
            <span className="public-event-featured-label">{getStatus(featuredEvent, now) === 'LIVE' ? 'HAPPENING NOW' : 'DON’T MISS OUT'}</span>
            <span className="public-event-type">{featuredEvent.event_type.replace(/_/g, ' ')}</span>
            <h2>{featuredEvent.title}</h2>
            <RichContent html={featuredEvent.description} className="public-event-featured-description" />
            <div className="public-event-meta"><span>◷ {formatDate(featuredEvent.start_at, 'short')}</span>{featuredEvent.location && <span>⌖ {featuredEvent.location}</span>}</div>
            <button type="button" onClick={() => openEvent(featuredEvent)}>EXPLORE EVENT ↗</button>
          </div>
        </section>
      )}

      <section className="public-events-section">
        <div className="public-events-section-heading">
          <div><span>EXPLORE THE COMMUNITY</span><h2>{showPast ? 'Past ' : 'Discover '}<strong>events.</strong></h2></div>
          <div className="public-events-tabs">
            <button type="button" className={!showPast ? 'active' : ''} onClick={() => { setShowPast(false); setStatusFilter('all') }}>UPCOMING &amp; LIVE ({upcomingEvents.length})</button>
            <button type="button" className={showPast ? 'active' : ''} onClick={() => { setShowPast(true); setStatusFilter('all') }}>PAST ({pastEvents.length})</button>
          </div>
        </div>

        <div className="public-events-toolbar">
          <label className="public-events-search"><span>⌕</span><input type="search" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search events, modes, tournaments..." /></label>
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter event type">
            <option value="all">All event types</option>
            {eventTypes.map((type) => <option key={type} value={type}>{type.replace(/_/g, ' ')}</option>)}
          </select>
          {!showPast && <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter event status"><option value="all">Live &amp; upcoming</option><option value="live">Live now</option><option value="upcoming">Upcoming</option></select>}
          <select value={sortOrder} onChange={(e) => setSortOrder(e.target.value)} aria-label="Sort events"><option value="soonest">Soonest first</option><option value="latest">Latest first</option></select>
          <div className="public-events-view-toggle"><button type="button" className={viewMode === 'grid' ? 'active' : ''} onClick={() => setViewMode('grid')} aria-label="Grid view">▦</button><button type="button" className={viewMode === 'list' ? 'active' : ''} onClick={() => setViewMode('list')} aria-label="List view">☷</button></div>
        </div>

        {loading ? (
          <div className="public-events-skeleton-grid" role="status" aria-label="Loading events">
            {Array.from({ length: 6 }, (_, index) => (
              <div className="public-event-skeleton" key={index} aria-hidden="true">
                <div className="public-event-skeleton-image" />
                <div className="public-event-skeleton-content">
                  <span className="public-event-skeleton-line is-short" />
                  <span className="public-event-skeleton-line is-title" />
                  <span className="public-event-skeleton-line" />
                  <span className="public-event-skeleton-line is-medium" />
                  <div className="public-event-skeleton-footer">
                    <span /><span />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
          : error ? <div className="public-events-message">{error}<button type="button" onClick={() => void loadEvents()}>TRY AGAIN</button></div>
            : events.length === 0 ? <div className="public-events-message"><h3>Something exciting is coming.</h3><p>No events have been announced yet. Check back soon!</p></div>
              : filteredEvents.length === 0 ? <div className="public-events-message"><h3>No matching events</h3><p>Try changing your search or filters.</p><button type="button" onClick={() => { setSearchTerm(''); setTypeFilter('all'); setStatusFilter('all') }}>CLEAR FILTERS</button></div>
                : <div className={`public-events-grid ${viewMode === 'list' ? 'public-events-list-view' : ''}`}>
                  {filteredEvents.map((event) => renderEventCard(event, event.id === featuredEvent?.id))}
                </div>}
      </section>

      <section className="public-events-community">
        <div><span>BE PART OF THE ACTION</span><h2>Your next adventure <strong>starts here.</strong></h2><p>Connect with other players, get event announcements and never miss what's happening on AzureX.</p></div>
        <a href="https://discord.gg/x9XwUvFMkd" target="_blank" rel="noreferrer">JOIN OUR DISCORD ↗</a>
      </section>

      <footer className="public-events-footer"><Link to="/">← Back to AzureX</Link><span>AZUREX PARADISE</span><a href="https://discord.gg/x9XwUvFMkd" target="_blank" rel="noreferrer">DISCORD ↗</a></footer>

      {notice && <div className="public-events-toast" role="status">{notice}</div>}

      {selectedEvent && <div className="public-event-modal" onClick={closeEvent}>
        <article role="dialog" aria-modal="true" aria-labelledby="public-event-title" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="public-event-modal-close" onClick={closeEvent} aria-label="Close event details">×</button>
          {selectedEvent.cover_image_url && <img className="public-event-modal-image" src={selectedEvent.cover_image_url} alt="" />}
          <div className="public-event-modal-content">
            <div className="public-event-modal-labels"><span className="public-event-type">{selectedEvent.event_type.replace(/_/g, ' ')}</span><span className={`public-event-status public-event-status-${getStatus(selectedEvent, now).toLowerCase()}`}>{getStatus(selectedEvent, now)}</span></div>
            <h2 id="public-event-title">{selectedEvent.title}</h2>
            <div className="public-event-detail-meta"><div><small>STARTS</small><strong>{formatDate(selectedEvent.start_at)}</strong></div>{selectedEvent.end_at && <div><small>ENDS</small><strong>{formatDate(selectedEvent.end_at)}</strong></div>}<div><small>LOCATION / MODE</small><strong>{selectedEvent.location || 'AzureX Minecraft Server'}</strong></div></div>
            {getStatus(selectedEvent, now) === 'UPCOMING' && <div className="public-event-modal-countdown"><span>EVENT STARTS IN</span><div>{(() => { const countdown = getCountdown(selectedEvent.start_at, now); return <><strong>{countdown.days}<small> DAYS</small></strong><strong>{String(countdown.hours).padStart(2, '0')}<small> HRS</small></strong><strong>{String(countdown.minutes).padStart(2, '0')}<small> MIN</small></strong><strong>{String(countdown.seconds).padStart(2, '0')}<small> SEC</small></strong></> })()}</div></div>}
            <div className="public-event-description"><h3>ABOUT THIS EVENT</h3><RichContent html={selectedEvent.description} /></div>
            <div className="public-event-modal-actions"><button type="button" onClick={() => addToCalendar(selectedEvent)}>＋ ADD TO CALENDAR</button><button type="button" onClick={() => void shareEvent(selectedEvent)}>↗ SHARE EVENT</button><a href="https://discord.gg/x9XwUvFMkd" target="_blank" rel="noreferrer">JOIN DISCORD ↗</a></div>
          </div>
        </article>
      </div>}
    </main>
  )
}
