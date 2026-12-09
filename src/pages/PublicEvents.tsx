import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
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

function formatDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Date to be announced'
  return date.toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' })
}

export default function PublicEvents() {
  const [events, setEvents] = useState<PublicEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selectedEvent, setSelectedEvent] = useState<PublicEvent | null>(null)

  useEffect(() => {
    let active = true
    async function loadEvents() {
      setLoading(true)
      const { data, error: queryError } = await supabase
        .from('events')
        .select('id, title, description, event_type, start_at, end_at, location, cover_image_url')
        .eq('is_published', true)
        .order('start_at', { ascending: true })

      if (!active) return
      if (queryError) {
        setError('Events are temporarily unavailable. Please check back soon.')
        setEvents([])
      } else {
        setError('')
        setEvents((data || []) as PublicEvent[])
      }
      setLoading(false)
    }

    void loadEvents()
    const channel = supabase.channel('public-events-feed')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, () => { void loadEvents() })
      .subscribe()

    return () => {
      active = false
      void supabase.removeChannel(channel)
    }
  }, [])

  const now = Date.now()
  const upcoming = events.filter((event) => {
    const start = new Date(event.start_at).getTime()
    const end = event.end_at ? new Date(event.end_at).getTime() : null
    return start >= now || (start < now && (end === null || end >= now))
  })
  const past = events.filter((event) => {
    const end = event.end_at ? new Date(event.end_at).getTime() : new Date(event.start_at).getTime()
    return end < now
  })

  return (
    <main className="public-events-page">
      <header className="public-events-nav">
        <Link to="/" className="public-events-brand"><img src="/images/azurex-logo.png" alt="AzureX Paradise" /></Link>
        <nav><Link to="/">Home</Link><Link to="/store">Store</Link><Link to="/login" className="public-events-join">Join AzureX ↗</Link></nav>
      </header>

      <section className="public-events-hero">
        <span>THE AZUREX COMMUNITY</span>
        <h1>EVENTS & <strong>TOURNAMENTS.</strong></h1>
        <p>Discover what's happening across AzureX. Join the action, compete with the community and make your mark.</p>
      </section>

      {loading ? <div className="public-events-message">LOADING EVENTS...</div>
        : error ? <div className="public-events-message">{error}</div>
          : events.length === 0 ? <div className="public-events-message">No events have been announced yet. Check back soon!</div>
            : <>
              {upcoming.length > 0 && <section className="public-events-section">
                <div className="public-events-section-heading"><span>COMING UP</span><h2>Live &amp; upcoming <strong>events.</strong></h2></div>
                <div className="public-events-grid">
                  {upcoming.map((event) => <article className="public-event-card" key={event.id}>
                    {event.cover_image_url ? <img src={event.cover_image_url} alt="" loading="lazy" /> : <div className="public-event-placeholder">AZUREX</div>}
                    <div className="public-event-card-content">
                      <span className="public-event-type">{event.event_type.replace(/_/g, ' ')}</span>
                      <h3>{event.title}</h3>
                      <p>{event.description.length > 170 ? `${event.description.slice(0, 170).trim()}…` : event.description}</p>
                      <div className="public-event-meta"><span>◷ {formatDate(event.start_at)}</span>{event.location && <span>⌖ {event.location}</span>}</div>
                      <button type="button" onClick={() => setSelectedEvent(event)}>VIEW EVENT <span>↗</span></button>
                    </div>
                  </article>)}
                </div>
              </section>}
              {past.length > 0 && <section className="public-events-section">
                <div className="public-events-section-heading"><span>LOOKING BACK</span><h2>Past <strong>events.</strong></h2></div>
                <div className="public-events-grid">
                  {past.map((event) => <article className="public-event-card public-event-past" key={event.id}>
                    {event.cover_image_url ? <img src={event.cover_image_url} alt="" loading="lazy" /> : <div className="public-event-placeholder">AZUREX</div>}
                    <div className="public-event-card-content">
                      <span className="public-event-type">COMPLETED</span><h3>{event.title}</h3>
                      <p>{event.description.length > 170 ? `${event.description.slice(0, 170).trim()}…` : event.description}</p>
                      <div className="public-event-meta"><span>◷ {formatDate(event.start_at)}</span>{event.location && <span>⌖ {event.location}</span>}</div>
                      <button type="button" onClick={() => setSelectedEvent(event)}>VIEW DETAILS <span>↗</span></button>
                    </div>
                  </article>)}
                </div>
              </section>}
            </>}

      <footer className="public-events-footer"><Link to="/">← Back to AzureX</Link><span>AZUREX PARADISE</span></footer>

      {selectedEvent && <div className="public-event-modal" onClick={() => setSelectedEvent(null)}>
        <article role="dialog" aria-modal="true" aria-labelledby="public-event-title" onClick={(e) => e.stopPropagation()}>
          <button type="button" className="public-event-modal-close" onClick={() => setSelectedEvent(null)} aria-label="Close event details">×</button>
          {selectedEvent.cover_image_url && <img className="public-event-modal-image" src={selectedEvent.cover_image_url} alt="" />}
          <div className="public-event-modal-content">
            <span className="public-event-type">{selectedEvent.event_type.replace(/_/g, ' ')}</span>
            <h2 id="public-event-title">{selectedEvent.title}</h2>
            <div className="public-event-meta"><span>◷ {formatDate(selectedEvent.start_at)}</span>{selectedEvent.end_at && <span>Ends {formatDate(selectedEvent.end_at)}</span>}{selectedEvent.location && <span>⌖ {selectedEvent.location}</span>}</div>
            <p>{selectedEvent.description}</p>
          </div>
        </article>
      </div>}
    </main>
  )
}
