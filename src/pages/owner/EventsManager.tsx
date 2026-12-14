import { useEffect, useMemo, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import RichTextEditor from '../../components/RichTextEditor'
import RichContent from '../../components/RichContent'
import { richTextToPlainText } from '../../lib/richContent'
import './Owner.css'

type EventRecord = {
  id: string
  title: string
  description: string
  event_type: string
  start_at: string
  end_at: string | null
  location: string | null
  cover_image_url: string | null
  cover_image_path: string | null
  is_published: boolean
  created_at: string
  updated_at: string
}

type EventForm = {
  title: string
  description: string
  event_type: string
  start_at: string
  end_at: string
  location: string
}

const BUCKET = 'event-images'
const MAX_IMAGE_SIZE = 5 * 1024 * 1024

const emptyForm: EventForm = {
  title: '',
  description: '',
  event_type: 'community',
  start_at: '',
  end_at: '',
  location: 'AzureX Minecraft Server',
}

function toLocalInput(value: string | null) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const offset = date.getTimezoneOffset()
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16)
}

function getEventStatus(event: EventRecord) {
  if (!event.is_published) return 'Draft'
  const now = Date.now()
  const start = new Date(event.start_at).getTime()
  const end = event.end_at ? new Date(event.end_at).getTime() : null
  if (end !== null && end < now) return 'Completed'
  if (start > now) return 'Upcoming'
  return 'Live'
}

function formatEventDate(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Date not set'
  return date.toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
}

export default function EventsManager() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [events, setEvents] = useState<EventRecord[]>([])
  const [form, setForm] = useState<EventForm>(emptyForm)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [selectedImage, setSelectedImage] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [currentImageUrl, setCurrentImageUrl] = useState<string | null>(null)
  const [currentImagePath, setCurrentImagePath] = useState<string | null>(null)
  const [removeImage, setRemoveImage] = useState(false)
  const [eventToDelete, setEventToDelete] = useState<EventRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')

  useEffect(() => {
    let active = true

    async function checkOwner() {
      const { data: sessionData, error: sessionError } = await supabase.auth.getSession()
      if (sessionError || !sessionData.session) {
        window.location.href = '/owner'
        return
      }

      const { data: isOwner, error: ownerError } = await supabase.rpc('is_owner')
      if (ownerError || isOwner !== true) {
        await supabase.auth.signOut()
        window.location.href = '/owner'
        return
      }

      if (active) {
        setEmail(sessionData.session.user.email ?? '')
        await fetchEvents()
      }
    }

    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') window.location.href = '/owner'
    })

    void checkOwner()

    return () => {
      active = false
      authListener.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!selectedImage) {
      setPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(selectedImage)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [selectedImage])

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate('/owner', { replace: true })
  }

  async function fetchEvents() {
    setLoading(true)
    setError('')
    const { data, error: fetchError } = await supabase
      .from('events')
      .select('*')
      .order('start_at', { ascending: true })

    if (fetchError) {
      setError(fetchError.message.includes('does not exist')
        ? 'The events database table has not been created yet. Run the Events setup SQL before using this page.'
        : fetchError.message)
    } else {
      setEvents((data || []) as EventRecord[])
    }
    setLoading(false)
  }

  function resetForm() {
    setForm(emptyForm)
    setEditingId(null)
    setSelectedImage(null)
    setPreviewUrl(null)
    setCurrentImageUrl(null)
    setCurrentImagePath(null)
    setRemoveImage(false)
  }

  function handleImageSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      setError('Choose a JPG, PNG, WEBP or GIF image.')
      return
    }
    if (file.size > MAX_IMAGE_SIZE) {
      setError('The event image must be 5 MB or smaller.')
      return
    }
    setError('')
    setSelectedImage(file)
    setRemoveImage(false)
  }

  async function uploadImage(file: File) {
    const safeName = file.name.toLowerCase().replace(/[^a-z0-9.-]/g, '-')
    const path = `${Date.now()}-${crypto.randomUUID()}-${safeName}`
    const { error: uploadError } = await supabase.storage.from(BUCKET).upload(path, file, {
      cacheControl: '3600',
      upsert: false,
    })
    if (uploadError) throw new Error(uploadError.message)
    const { data } = supabase.storage.from(BUCKET).getPublicUrl(path)
    return { cover_image_url: data.publicUrl, cover_image_path: path }
  }

  async function removeStoredImage(path: string | null) {
    if (!path) return null
    const { error: storageError } = await supabase.storage.from(BUCKET).remove([path])
    return storageError
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')

    const title = form.title.trim()
    const description = form.description.trim()
    if (!title || !richTextToPlainText(description) || !form.start_at) {
      setError('Enter an event title, description and start date/time.')
      setSaving(false)
      return
    }

    const startAt = new Date(form.start_at)
    const endAt = form.end_at ? new Date(form.end_at) : null
    if (Number.isNaN(startAt.getTime()) || (endAt && Number.isNaN(endAt.getTime()))) {
      setError('Please enter valid event dates.')
      setSaving(false)
      return
    }
    if (endAt && endAt <= startAt) {
      setError('The event end must be later than its start.')
      setSaving(false)
      return
    }

    let uploaded: { cover_image_url: string; cover_image_path: string } | null = null
    try {
      if (selectedImage) uploaded = await uploadImage(selectedImage)
      const imageValues = uploaded
        ? uploaded
        : removeImage
          ? { cover_image_url: null, cover_image_path: null }
          : {}

      const values = {
        title,
        description,
        event_type: form.event_type,
        start_at: startAt.toISOString(),
        end_at: endAt ? endAt.toISOString() : null,
        location: form.location.trim() || null,
        updated_at: new Date().toISOString(),
      }

      const result = editingId
        ? await supabase.from('events').update({ ...values, ...imageValues }).eq('id', editingId)
        : await supabase.from('events').insert({ ...values, ...imageValues })

      if (result.error) {
        if (uploaded) await removeStoredImage(uploaded.cover_image_path)
        throw new Error(result.error.message)
      }

      let cleanupWarning = ''
      if (editingId && (uploaded || removeImage) && currentImagePath) {
        const cleanupError = await removeStoredImage(currentImagePath)
        if (cleanupError) cleanupWarning = ' The previous image could not be removed from storage.'
      }

      setMessage((editingId ? 'Event updated.' : 'Event created as a draft.') + cleanupWarning)
      resetForm()
      await fetchEvents()
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'Unable to save this event.')
    } finally {
      setSaving(false)
    }
  }

  function handleEdit(event: EventRecord) {
    setForm({
      title: event.title,
      description: event.description,
      event_type: event.event_type,
      start_at: toLocalInput(event.start_at),
      end_at: toLocalInput(event.end_at),
      location: event.location || '',
    })
    setEditingId(event.id)
    setSelectedImage(null)
    setCurrentImageUrl(event.cover_image_url)
    setCurrentImagePath(event.cover_image_path)
    setRemoveImage(false)
    setMessage('')
    setError('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function handlePublishToggle(event: EventRecord) {
    setError('')
    setMessage('')
    const { error: updateError } = await supabase
      .from('events')
      .update({ is_published: !event.is_published, updated_at: new Date().toISOString() })
      .eq('id', event.id)

    if (updateError) {
      setError(updateError.message)
      return
    }
    setMessage(event.is_published ? 'Event unpublished.' : 'Event published.')
    await fetchEvents()
  }

  async function confirmDelete() {
    if (!eventToDelete) return
    setDeleting(true)
    setError('')
    const { error: deleteError } = await supabase.from('events').delete().eq('id', eventToDelete.id)
    if (deleteError) {
      setError(deleteError.message)
    } else {
      const imageError = await removeStoredImage(eventToDelete.cover_image_path)
      setMessage(imageError ? 'Event deleted. Its image could not be removed from storage.' : 'Event deleted.')
      setEventToDelete(null)
      if (editingId === eventToDelete.id) resetForm()
      await fetchEvents()
    }
    setDeleting(false)
  }

  const filteredEvents = useMemo(() => {
    const search = searchTerm.trim().toLowerCase()
    return events.filter((event) => {
      const matchesSearch = event.title.toLowerCase().includes(search)
        || event.description.toLowerCase().includes(search)
        || (event.location || '').toLowerCase().includes(search)
      const matchesStatus = statusFilter === 'all' || getEventStatus(event).toLowerCase() === statusFilter
      return matchesSearch && matchesStatus
    })
  }, [events, searchTerm, statusFilter])

  const counts = useMemo(() => ({
    total: events.length,
    published: events.filter((event) => event.is_published).length,
    upcoming: events.filter((event) => getEventStatus(event) === 'Upcoming').length,
    live: events.filter((event) => getEventStatus(event) === 'Live').length,
  }), [events])

  const visibleImage = previewUrl || (removeImage ? null : currentImageUrl)

  return (
    <main className="owner-dashboard">
      <aside className="owner-sidebar">
        <div className="owner-sidebar-brand">AZUREX</div>
        <p className="owner-sidebar-label">MANAGEMENT</p>
        <nav className="owner-nav">
          <Link className="owner-nav-link" to="/owner/dashboard">Overview</Link>
          <Link className="owner-nav-link" to="/owner/store">Store</Link>
          <Link className="owner-nav-link" to="/owner/orders">Orders</Link>
          <Link className="owner-nav-link" to="/owner/announcements">Announcements</Link>
          <Link className="owner-nav-link active" to="/owner/events">Events</Link>
          <Link className="owner-nav-link" to="/owner/players">Players</Link>
          <Link className="owner-nav-link" to="/owner/settings">Settings</Link>
          <Link className="owner-nav-link" to="/owner/bank-accounts">Bank Accounts</Link>
          <Link className="owner-nav-link" to="/owner/discounts">Discounts</Link>
        </nav>
        <div className="owner-sidebar-bottom">
          <span>{email}</span>
          <button type="button" onClick={handleLogout}>SIGN OUT</button>
          <Link to="/owner/dashboard">← Back to Dashboard</Link>
          <Link to="/">Public website</Link>
        </div>
      </aside>

      <section className="owner-dashboard-content events-manager-content">
        <header className="owner-dashboard-header">
          <div>
            <p className="owner-dashboard-eyebrow">AZUREX CONTROL CENTER</p>
            <h1>Events Management</h1>
            <p>Create, schedule and publish community events.</p>
          </div>
          <span className="owner-secure-label">OWNER ACCESS</span>
        </header>

        <div className="events-stats-grid">
          <article><span>Total events</span><strong>{counts.total}</strong></article>
          <article><span>Published</span><strong>{counts.published}</strong></article>
          <article><span>Upcoming</span><strong>{counts.upcoming}</strong></article>
          <article><span>Live now</span><strong>{counts.live}</strong></article>
        </div>

        {error && <div className="store-error">{error}</div>}
        {message && <div className="store-message">{message}</div>}

        <section className="events-editor">
          <div className="events-section-heading">
            <div>
              <h2>{editingId ? 'Edit event' : 'Create an event'}</h2>
              <p>New events are saved as drafts. Publish them when everything is ready.</p>
            </div>
            {editingId && <button type="button" onClick={resetForm} disabled={saving}>Cancel edit</button>}
          </div>

          <form className="events-form" onSubmit={handleSubmit}>
            <div className="events-form-grid">
              <label>
                Event title
                <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={150} placeholder="e.g. AzureX Survival Tournament" required />
              </label>
              <label>
                Event type
                <select value={form.event_type} onChange={(e) => setForm({ ...form, event_type: e.target.value })}>
                  <option value="community">Community</option>
                  <option value="tournament">Tournament</option>
                  <option value="seasonal">Seasonal</option>
                  <option value="special">Special event</option>
                  <option value="giveaway">Giveaway</option>
                </select>
              </label>
              <label>
                Start date and time
                <input type="datetime-local" value={form.start_at} onChange={(e) => setForm({ ...form, start_at: e.target.value })} required />
              </label>
              <label>
                End date and time <small>Optional</small>
                <input type="datetime-local" value={form.end_at} min={form.start_at || undefined} onChange={(e) => setForm({ ...form, end_at: e.target.value })} />
              </label>
              <label className="events-form-full">
                Location / game mode
                <input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} maxLength={180} placeholder="e.g. AzureX Survival" />
              </label>
            </div>

            <label className="events-description-label">
              Event description
              <RichTextEditor
                value={form.description}
                onChange={(value) => setForm((current) => ({ ...current, description: value }))}
                bucket={BUCKET}
                minHeight={240}
                placeholder="Explain the event, rules, rewards and how players can participate..."
              />
            </label>

            <div className="events-image-field">
              <div>
                <strong>Event cover image</strong>
                <p>JPG, PNG, WEBP or GIF. Maximum 5 MB.</p>
              </div>
              <label className="events-image-picker" htmlFor="event-cover-image">
                ＋ {selectedImage ? 'Choose another image' : 'Choose image'}
              </label>
              <input id="event-cover-image" type="file" accept="image/*" onChange={handleImageSelect} />
              {visibleImage && (
                <div className="events-image-preview">
                  <img src={visibleImage} alt="Event cover preview" />
                  <button type="button" onClick={() => {
                    setSelectedImage(null)
                    setRemoveImage(true)
                    setCurrentImageUrl(null)
                    setCurrentImagePath(null)
                  }}>Remove image</button>
                </div>
              )}
            </div>

            <div className="events-form-actions">
              <button className="store-save-button" type="submit" disabled={saving}>
                {saving ? 'Saving...' : editingId ? 'Save event changes' : 'Create draft event'}
              </button>
            </div>
          </form>
        </section>

        <section className="events-list-section">
          <div className="events-section-heading">
            <div><h2>All events ({filteredEvents.length})</h2><p>Manage drafts, upcoming events and completed events.</p></div>
            <button type="button" onClick={() => void fetchEvents()} disabled={loading}>↻ Refresh</button>
          </div>

          <div className="events-toolbar">
            <input type="search" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search events..." aria-label="Search events" />
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter events by status">
              <option value="all">All statuses</option>
              <option value="draft">Draft</option>
              <option value="upcoming">Upcoming</option>
              <option value="live">Live</option>
              <option value="completed">Completed</option>
            </select>
          </div>

          {loading ? <div className="store-empty">Loading events...</div>
            : events.length === 0 ? <div className="store-empty"><h3>No events yet</h3><p>Create your first event using the form above.</p></div>
              : filteredEvents.length === 0 ? <div className="store-empty">No events match your search or filter.</div>
                : <div className="events-list">
                  {filteredEvents.map((event) => {
                    const status = getEventStatus(event)
                    return <article className="events-item" key={event.id}>
                      {event.cover_image_url
                        ? <img src={event.cover_image_url} alt="" loading="lazy" />
                        : <div className="events-item-placeholder">AZUREX</div>}
                      <div className="events-item-main">
                        <div className="events-item-title-row">
                          <div><span className="events-type-label">{event.event_type.replace(/_/g, ' ')}</span><h3>{event.title}</h3></div>
                          <span className={`events-status events-status-${status.toLowerCase()}`}>{status}</span>
                        </div>
                        <RichContent html={event.description} className="events-item-description" />
                        <div className="events-item-meta">
                          <span>◷ {formatEventDate(event.start_at)}</span>
                          {event.end_at && <span>Ends {formatEventDate(event.end_at)}</span>}
                          {event.location && <span>⌖ {event.location}</span>}
                        </div>
                        <div className="events-item-actions">
                          <button type="button" onClick={() => handleEdit(event)}>Edit</button>
                          <button type="button" onClick={() => void handlePublishToggle(event)}>{event.is_published ? 'Unpublish' : 'Publish'}</button>
                          <button type="button" className="events-delete-button" onClick={() => setEventToDelete(event)}>Delete</button>
                        </div>
                      </div>
                    </article>
                  })}
                </div>}
        </section>
      </section>

      {eventToDelete && <div className="announcement-modal-overlay" onClick={() => { if (!deleting) setEventToDelete(null) }}>
        <div className="announcement-delete-modal" role="dialog" aria-modal="true" aria-labelledby="event-delete-title" onClick={(e) => e.stopPropagation()}>
          <div className="announcement-modal-icon">!</div>
          <h2 id="event-delete-title">Delete event?</h2>
          <p>Are you sure you want to delete <strong>{eventToDelete.title}</strong>?</p>
          <p className="announcement-modal-warning">This action cannot be undone.</p>
          <div className="announcement-modal-actions">
            <button type="button" className="announcement-cancel-button" disabled={deleting} onClick={() => setEventToDelete(null)}>Cancel</button>
            <button type="button" className="announcement-confirm-delete" disabled={deleting} onClick={() => void confirmDelete()}>{deleting ? 'Deleting...' : 'Delete event'}</button>
          </div>
        </div>
      </div>}
    </main>
  )
}
