
import { useCallback, useEffect, useState } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import OwnerLogin from './pages/owner/OwnerLogin'
import OwnerDashboard from './pages/owner/OwnerDashboard'
import './App.css'
import StoreManager from './pages/owner/StoreManager'
import OrdersManager from './pages/owner/OrdersManager'
import AnnouncementsManager from './pages/owner/AnnouncementsManager'
import PublicStore from './pages/PublicStore'
import PublicEvents from './pages/PublicEvents'
import EventsManager from './pages/owner/EventsManager'
import { supabase } from './lib/supabase'
import PlayerAuth from './pages/PlayerAuth'
import PlayerDashboard from './pages/PlayerDashboard'
import PlayerProfile from './pages/PlayerProfile'
import BankAccountsManager from './pages/owner/BankAccountsManager'
import DiscountsManager from './pages/owner/DiscountsManager'
import PlayersManager from './pages/owner/PlayersManager'
import SettingsManager from './pages/owner/SettingsManager'
import AzurexParticleField from './components/AzurexParticleField'

const SERVER_ADDRESS = 'azurex.site'
const JAVA_PORT = '4013'
const BEDROCK_PORT = '2018'

const JAVA_CONNECT_ADDRESS = `${SERVER_ADDRESS}:${JAVA_PORT}`

const REFRESH_INTERVAL = 60_000

const DISCORD_INVITE_URL = 'https://discord.gg/x9XwUvFMkd'

const WHATSAPP_UPDATES_URL =
  'https://chat.whatsapp.com/CtDr9LNX0aKJBelsql9ULg?mode=gi_t'

const WHATSAPP_CHAT_URL =
  'https://chat.whatsapp.com/Fp8ayTNjTfPGFECDVtZS2S?mode=gi_t'

type MinecraftStatus = {
  online: boolean
  players?: {
    online?: number
    max?: number
  }
  version?: {
    name?: string
    protocol?: number
  }
}

type PublicAnnouncement = {
  id: string
  title: string
  content: string
  category: 'general' | 'update' | 'maintenance' | 'event' | string
  image_url: string | null
  created_at: string
}

async function fetchEditionStatus(
  edition: 'java' | 'bedrock'
): Promise<MinecraftStatus> {
  const connectAddress =
    edition === 'java'
      ? JAVA_CONNECT_ADDRESS
      : `${SERVER_ADDRESS}:${BEDROCK_PORT}`

  const address = encodeURIComponent(connectAddress)
  const query =
    edition === 'java' ? '?query=false&timeout=5' : '?timeout=5'

  const response = await fetch(
    `https://api.mcstatus.io/v2/status/${edition}/${address}${query}`
  )

  if (!response.ok) {
    throw new Error(`${edition} status request failed`)
  }

  return response.json()
}

function DiscordIcon({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d="M19.73 5.08A19.2 19.2 0 0 0 15.03 3.6l-.58 1.18a17.8 17.8 0 0 0-4.9 0L8.97 3.6a19.2 19.2 0 0 0-4.7 1.48C1.3 9.48.5 13.77.9 18a19.3 19.3 0 0 0 5.76 2.92l1.25-2.04c-.69-.26-1.35-.59-1.97-.97l.48-.38c3.8 1.78 7.92 1.78 11.67 0l.49.38c-.63.38-1.29.71-1.98.97l1.25 2.04A19.2 19.2 0 0 0 23.6 18c.47-4.9-.8-9.15-3.87-12.92ZM8.55 14.9c-1.14 0-2.08-1.05-2.08-2.34 0-1.3.92-2.35 2.08-2.35s2.1 1.06 2.08 2.35c0 1.29-.92 2.34-2.08 2.34Zm6.9 0c-1.15 0-2.08-1.05-2.08-2.34 0-1.3.92-2.35 2.08-2.35s2.08 1.06 2.08 2.35c0 1.29-.91 2.34-2.08 2.34Z" />
    </svg>
  )
}

function WhatsAppIcon({ size = 24 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path d="M20.5 11.5a8.5 8.5 0 0 1-12.57 7.46L3 20l1.08-4.73A8.5 8.5 0 1 1 20.5 11.5Z" />
      <path d="M8.5 8.5c.4 2.1 2.9 4.6 5 5l1.2-1.2 2 1c-.2 1.2-1.2 2-2.4 2-3.5-.4-6.3-3.2-6.7-6.7 0-1.2.8-2.2 2-2.4l1 2-1.1 1.3Z" />
    </svg>
  )
}

function PublicSite() {
  const [menuOpen, setMenuOpen] = useState(false)
  const [copied, setCopied] = useState('')
  const [copyError, setCopyError] = useState('')

  const [javaStatus, setJavaStatus] = useState<MinecraftStatus | null>(null)
  const [bedrockStatus, setBedrockStatus] = useState<MinecraftStatus | null>(
    null
  )
  const [statusLoading, setStatusLoading] = useState(true)
  const [statusError, setStatusError] = useState('')
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null)

  const [announcements, setAnnouncements] = useState<PublicAnnouncement[]>([])
  const [announcementsLoading, setAnnouncementsLoading] = useState(true)
  const [announcementsError, setAnnouncementsError] = useState('')
  const [selectedAnnouncement, setSelectedAnnouncement] =
    useState<PublicAnnouncement | null>(null)

  useEffect(() => {
    const targets = document.querySelectorAll<HTMLElement>(
      'main > section:not(.hero-section):not(.server-strip), .about-section, .community-section'
    )
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      targets.forEach(target => target.classList.add('is-visible'))
      return
    }
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible')
          observer.unobserve(entry.target)
        }
      })
    }, { threshold: 0.12, rootMargin: '0px 0px -45px 0px' })
    targets.forEach(target => {
      target.classList.add('home-reveal')
      observer.observe(target)
    })
    return () => observer.disconnect()
  }, [])

  const loadAnnouncements = useCallback(async () => {
    setAnnouncementsLoading(true)
    setAnnouncementsError('')

    const { data, error } = await supabase
      .from('announcements')
      .select('id, title, content, category, image_url, created_at')
      .eq('is_published', true)
      .order('created_at', { ascending: false })
      .limit(6)

    if (error) {
      setAnnouncementsError('Unable to load announcements right now.')
      setAnnouncements([])
    } else {
      setAnnouncements((data || []) as PublicAnnouncement[])
    }

    setAnnouncementsLoading(false)
  }, [])

  useEffect(() => {
    loadAnnouncements()

    const channel = supabase
      .channel('public-announcements-feed')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'announcements' },
        () => {
          loadAnnouncements()
        }
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [loadAnnouncements])

  const closeMenu = () => setMenuOpen(false)

  const formatAnnouncementDate = (value: string) => {
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return 'RECENTLY'
    return date.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  }

  const getAnnouncementCategory = (category: string) => {
    const labels: Record<string, string> = {
      general: 'GENERAL',
      update: 'UPDATE',
      maintenance: 'MAINTENANCE',
      event: 'EVENT',
    }
    return labels[category] || category.toUpperCase()
  }

  // Copy functionality
  const copyText = async (value: string, target: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(target)
      setCopyError('')

      window.setTimeout(() => {
        setCopied(current => (current === target ? '' : current))
      }, 2000)
    } catch {
      setCopyError(target)
      setCopied('')

      window.setTimeout(() => {
        setCopyError(current => (current === target ? '' : current))
      }, 2000)
    }
  }

  const copyServerIP = () => copyText(JAVA_CONNECT_ADDRESS, 'hero')
  const copyJavaIP = () => copyText(JAVA_CONNECT_ADDRESS, 'java')
  const copyBedrockIP = () => copyText(SERVER_ADDRESS, 'bedrock')
  const copyBedrockPort = () => copyText(BEDROCK_PORT, 'port')

  const getCopyLabel = (target: string, normal: string) => {
    if (copied === target) return 'COPIED!'
    if (copyError === target) return 'COPY FAILED'
    return normal
  }

  // Refresh Java and Bedrock independently.
  const refreshStatus = useCallback(async () => {
    setStatusLoading(true)

    const [javaResult, bedrockResult] = await Promise.allSettled([
      fetchEditionStatus('java'),
      fetchEditionStatus('bedrock'),
    ])

    if (javaResult.status === 'fulfilled') {
      setJavaStatus(javaResult.value)
    } else {
      setJavaStatus(null)
    }

    if (bedrockResult.status === 'fulfilled') {
      setBedrockStatus(bedrockResult.value)
    } else {
      setBedrockStatus(null)
    }

    const bothFailed =
      javaResult.status === 'rejected' &&
      bedrockResult.status === 'rejected'

    setStatusError(
      bothFailed
        ? 'Unable to retrieve server status. Please try again later.'
        : ''
    )

    setLastUpdated(new Date())
    setStatusLoading(false)
  }, [])

  // Initial check and automatic refresh.
useEffect(() => {
  // Check immediately when the page is visible.
  if (document.visibilityState === 'visible') {
    refreshStatus()
  }

  // Refresh when the visitor returns to this tab.
  const handleVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      refreshStatus()
    }
  }

  // Only perform automatic checks while the tab is visible.
  const interval = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      refreshStatus()
    }
  }, REFRESH_INTERVAL)

  document.addEventListener(
    'visibilitychange',
    handleVisibilityChange
  )

  return () => {
    window.clearInterval(interval)

    document.removeEventListener(
      'visibilitychange',
      handleVisibilityChange
    )
  }
}, [refreshStatus])

  // Overall server status.
  const getOverallStatus = () => {
    if (statusLoading && !javaStatus && !bedrockStatus) {
      return 'CHECKING'
    }

    if (javaStatus?.online || bedrockStatus?.online) {
      return 'ONLINE'
    }

    if (javaStatus || bedrockStatus) {
      return 'OFFLINE'
    }

    return 'UNAVAILABLE'
  }

  const overallStatus = getOverallStatus()

  // Individual edition status.
  const getEditionStatus = (
    status: MinecraftStatus | null,
    edition: 'java' | 'bedrock'
  ) => {
    if (statusLoading && !status) return 'CHECKING'
    if (!status) return 'UNAVAILABLE'

    if (edition === 'bedrock' && !status.online) {
      return 'UNVERIFIED'
    }

    return status.online ? 'ONLINE' : 'OFFLINE'
  }

  // Player count.
  const getPlayerCount = (
    status: MinecraftStatus | null,
    edition: 'java' | 'bedrock'
  ) => {
    if (!status) return '—'
    if (edition === 'bedrock' && !status.online) return '—'
    if (!status.online) return '0 / 0'

    const online = status.players?.online
    const max = status.players?.max

    if (online === undefined || max === undefined) return '—'

    return `${online} / ${max}`
  }

  // Server version.
  const getVersion = (
    status: MinecraftStatus | null,
    edition: 'java' | 'bedrock'
  ) => {
    if (!status) return '—'
    if (edition === 'bedrock' && !status.online) return '—'
    if (!status.online) return '—'

    return status.version?.name || 'Not reported'
  }

  // Status styling.
  const getStatusClass = (status: string) => {
    if (status === 'ONLINE') return 'online'
    if (status === 'OFFLINE') return 'offline'
    return 'unknown'
  }

  const formatLastUpdated = () => {
    if (!lastUpdated) return 'Waiting for first check'
    return lastUpdated.toLocaleTimeString()
  }

  return (
    <main>
      {/* NAVIGATION */}
      <header className="navbar">
        <a href="#home" className="brand" onClick={closeMenu}>
          <img
            src="/images/azurex-logo.png"
            alt="AzureX Paradise"
            className="brand-logo"
          />
        </a>

        <button
          className="menu-toggle"
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label="Toggle navigation"
          aria-expanded={menuOpen}
          type="button"
        >
          {menuOpen ? '✕' : '☰'}
        </button>

        <nav className={menuOpen ? 'nav-links open' : 'nav-links'}>
          <a href="#home" onClick={closeMenu}>Home</a>
          <a href="#smp" onClick={closeMenu}>SMP World</a>
          <a href="#announcements" onClick={closeMenu}>News</a>
          <Link to="/store" onClick={closeMenu}>Store</Link>
          <Link to="/events" onClick={closeMenu}>Events</Link>
          <a href="#connect" onClick={closeMenu}>Connect</a>
          <a href="#status" onClick={closeMenu}>Server Status</a>
          <a href="#about" onClick={closeMenu}>About</a>
          <a href="#community" onClick={closeMenu}>Community</a>
        </nav>

        <Link
  to="/login"
  className="nav-button"
  onClick={closeMenu}
>
  JOIN AZUREX <span>↗</span>
</Link>
      </header>

      {/* HERO */}
      <section className="hero-section" id="home">
        <div className="hero-background">
          <div className="hero-overlay"></div>
          <div className="hero-grid"></div>
        </div>

        <div className="hero-content">
          <div className="announcement">
            <span className="status-dot"></span>
            SRI LANKA'S COMMUNITY-DRIVEN SMP
          </div>
          <a className="hero-ranking-pill" href="https://minecraft.buzz/country/lk" target="_blank" rel="noopener noreferrer">
            <span className="hero-ranking-star">★</span>
            <span><strong>#4 IN SRI LANKA</strong><small>RANKED ON MINECRAFT.BUZZ</small></span>
            <span className="hero-ranking-arrow">↗</span>
          </a>

          <h1>
            YOUR WORLD.
            <br />
            <span>YOUR LEGACY</span><span className="accent">.</span>
          </h1>

          <p className="hero-description">
            Step into AzureX Paradise — a welcoming survival world where
            you can build something lasting, explore with friends, trade,
            grow your base and become part of a community that feels like home.
          </p>
          <div className="hero-reasons">
            <span><b>01</b> Build your own legacy</span>
            <span><b>02</b> Play together on Java &amp; Bedrock</span>
            <span><b>03</b> Join a growing Sri Lankan community</span>
          </div>

          <div className="hero-actions">
            <a href="#smp" className="primary-button">
              EXPLORE SMP <span>→</span>
            </a>

            <a href="#about" className="secondary-button">
              DISCOVER MORE
            </a>
          </div>

          {/* HERO IP COPY BUTTON */}
          <button
            className="hero-ip-button"
            onClick={copyServerIP}
            type="button"
          >
            <span className="ip-button-icon">
              {copied === 'hero' ? '✓' : '▣'}
            </span>

            <span className="ip-button-text">
              <small>
                {copied === 'hero'
                  ? 'SERVER IP COPIED'
                  : copyError === 'hero'
                    ? 'COPY FAILED — TRY AGAIN'
                    : 'JOIN THE SERVER'}
              </small>
              <strong>{JAVA_CONNECT_ADDRESS}</strong>
            </span>

            <span className="ip-button-action">
              {getCopyLabel('hero', 'COPY IP')}
            </span>
          </button>

          <div className="hero-editions">
            <span>JAVA EDITION</span>
            <span className="edition-divider">/</span>
            <span>BEDROCK EDITION</span>
          </div>
        </div>

        <div className="hero-side-label">
          <span>01</span> / AZUREX NETWORK
        </div>

        <div className="scroll-indicator">
          SCROLL TO EXPLORE <span>↓</span>
        </div>
      </section>

      {/* SERVER INFORMATION STRIP */}
      <section className="server-strip">
        <div className="server-status">
          <span className={`status-dot ${getStatusClass(overallStatus)}`}></span>
          <div>
            <strong>SERVER STATUS</strong>
            <small>{overallStatus}</small>
          </div>
        </div>

        <div className="server-detail">
          <strong>ONE WORLD · SMP</strong>
          <small>OUR CURRENT GAME MODE</small>
        </div>

        <div className="server-detail">
          <strong>60 SECONDS</strong>
          <small>AUTOMATIC STATUS REFRESH</small>
        </div>
      </section>

      {/* PUBLIC ANNOUNCEMENTS */}
      <section className="public-announcements-section" id="announcements">
        <div className="home-bg-slideshow scene-3" aria-hidden="true">
  <img src="/images/AzureX_04.webp" alt="" loading="lazy" decoding="async" />
  <img src="/images/AzureX_05.webp" alt="" loading="lazy" decoding="async" />
  <img src="/images/AzureX_06.webp" alt="" loading="lazy" decoding="async" />
</div>
        <div className="section-heading">
          <span className="eyebrow">THE LATEST FROM AZUREX</span>
          <h2>NEWS &amp; <span>ANNOUNCEMENTS.</span></h2>
          <p>
            Stay up to date with server news, important updates,
            maintenance notices and community events.
          </p>
        </div>

        {announcementsLoading ? (
          <div className="public-announcements-message" role="status">
            LOADING ANNOUNCEMENTS...
          </div>
        ) : announcementsError ? (
          <div className="public-announcements-message" role="status">
            {announcementsError}
          </div>
        ) : announcements.length === 0 ? (
          <div className="public-announcements-message">
            No announcements have been published yet. Check back soon!
          </div>
        ) : (
          <div className="public-announcements-grid">
            {announcements.map(announcement => (
              <article className="public-announcement-card" key={announcement.id}>
                {announcement.image_url ? (
                  <div className="public-announcement-image-wrap">
                    <img
                      src={announcement.image_url}
                      alt=""
                      className="public-announcement-image"
                      loading="lazy"
                      decoding="async"
                    />
                  </div>
                ) : (
                  <div className="public-announcement-image-placeholder">
                    <span>AZUREX</span>
                  </div>
                )}

                <div className="public-announcement-content">
                  <div className="public-announcement-meta">
                    <span className={`public-announcement-category category-${announcement.category}`}>
                      {getAnnouncementCategory(announcement.category)}
                    </span>
                    <time dateTime={announcement.created_at}>
                      {formatAnnouncementDate(announcement.created_at)}
                    </time>
                  </div>

                  <h3>{announcement.title}</h3>
                  <p>
                    {announcement.content.length > 150
                      ? `${announcement.content.slice(0, 150).trim()}…`
                      : announcement.content}
                  </p>

                  <button
                    type="button"
                    className="public-announcement-read-more"
                    onClick={() => setSelectedAnnouncement(announcement)}
                  >
                    READ MORE <span>↗</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* FULL ANNOUNCEMENT READER */}
      {selectedAnnouncement && (
        <div
          className="public-announcement-modal"
          role="presentation"
          onClick={() => setSelectedAnnouncement(null)}
        >
          <article
            className="public-announcement-modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="public-announcement-modal-title"
            onClick={event => event.stopPropagation()}
          >
            <button
              type="button"
              className="public-announcement-modal-close"
              onClick={() => setSelectedAnnouncement(null)}
              aria-label="Close announcement"
            >
              ×
            </button>

            {selectedAnnouncement.image_url && (
              <img
                src={selectedAnnouncement.image_url}
                alt=""
                className="public-announcement-modal-image"
              />
            )}

            <div className="public-announcement-modal-content">
              <div className="public-announcement-meta">
                <span className={`public-announcement-category category-${selectedAnnouncement.category}`}>
                  {getAnnouncementCategory(selectedAnnouncement.category)}
                </span>
                <time dateTime={selectedAnnouncement.created_at}>
                  {formatAnnouncementDate(selectedAnnouncement.created_at)}
                </time>
              </div>

              <h2 id="public-announcement-modal-title">
                {selectedAnnouncement.title}
              </h2>
              <p className="public-announcement-full-content">
                {selectedAnnouncement.content}
              </p>
            </div>
          </article>
        </div>
      )}

      {/* LIVE SERVER STATUS */}
      <section className="live-status-section" id="status">
        <div className="home-bg-slideshow scene-3" aria-hidden="true">
  <img src="/images/AzureX_07.webp" alt="" loading="lazy" decoding="async" />
  <img src="/images/AzureX_08.webp" alt="" loading="lazy" decoding="async" />
  <img src="/images/AzureX_09.webp" alt="" loading="lazy" decoding="async" />
</div>
        <div className="section-heading">
          <span className="eyebrow">REAL-TIME NETWORK INFORMATION</span>
          <h2>AZUREX SERVER <span>STATUS.</span></h2>
          <p>
            Live connection information for the AzureX Paradise survival world.
            Join from Java or Bedrock and start building your place in the community.
          </p>
        </div>

        <div className="live-status-panel">
          <div className="live-status-header">
            <div>
              <span className="eyebrow">NETWORK MONITOR</span>
              <h3>LIVE CONNECTION STATUS</h3>
            </div>

            <button
              type="button"
              className="refresh-button"
              onClick={refreshStatus}
              disabled={statusLoading}
              aria-label="Refresh server status"
            >
              {statusLoading ? '↻ CHECKING...' : '↻ REFRESH STATUS'}
            </button>
          </div>

          <div className="live-status-grid">
            {/* JAVA EDITION */}
            <article className="live-status-card">
              <div className="live-card-top">
                <span className="live-edition-icon java-icon">J</span>

                <span
                  className={`live-status-badge ${getStatusClass(
                    getEditionStatus(javaStatus, 'java')
                  )}`}
                >
                  <span className="status-dot"></span>
                  {getEditionStatus(javaStatus, 'java')}
                </span>
              </div>

              <h4>JAVA EDITION</h4>

              <div className="live-stat">
                <span>PLAYERS ONLINE</span>
                <strong>{getPlayerCount(javaStatus, 'java')}</strong>
              </div>

              <div className="live-stat">
                <span>SERVER VERSION</span>
                <strong>{getVersion(javaStatus, 'java')}</strong>
              </div>

              <div className="live-stat">
                <span>PLAYER PING</span>
                <strong className="not-available">NOT AVAILABLE</strong>
              </div>
            </article>

            {/* BEDROCK EDITION */}
            <article className="live-status-card">
              <div className="live-card-top">
                <span className="live-edition-icon bedrock-icon">B</span>

                <span
                  className={`live-status-badge ${getStatusClass(
                    getEditionStatus(bedrockStatus, 'bedrock')
                  )}`}
                >
                  <span className="status-dot"></span>
                  {getEditionStatus(bedrockStatus, 'bedrock')}
                </span>
              </div>

              <h4>BEDROCK EDITION</h4>

              <div className="live-stat">
                <span>PLAYERS ONLINE</span>
                <strong>{getPlayerCount(bedrockStatus, 'bedrock')}</strong>
              </div>

              <div className="live-stat">
                <span>SERVER VERSION</span>
                <strong>{getVersion(bedrockStatus, 'bedrock')}</strong>
              </div>

              <div className="live-stat">
                <span>PLAYER PING</span>
                <strong className="not-available">NOT AVAILABLE</strong>
              </div>

              <p className="status-disclaimer">
                Bedrock availability has not been independently verified.
                UNVERIFIED does not necessarily mean the server is offline.
              </p>
            </article>
          </div>

          <div className="live-status-footer">
            <span>
              {statusLoading ? 'CHECKING SERVER...' : 'LAST CHECKED'}
              {' · '}
              {formatLastUpdated()}
            </span>

            <span className="refresh-indicator">
              AUTO-REFRESH: 60 SEC
            </span>
          </div>

          {statusError && (
            <p className="status-error" role="status">
              {statusError}
            </p>
          )}

          <p className="status-disclaimer">
            Status information is supplied by an external Minecraft
            status service. Results may be cached briefly. Ping is not
            currently measured from visitors' devices.
          </p>
        </div>
      </section>

      {/* CONNECTION SECTION */}
      <section className="connect-section" id="connect">
        <div className="home-bg-slideshow scene-3" aria-hidden="true">
  <img src="/images/AzureX_10.webp" alt="" loading="lazy" decoding="async" />
  <img src="/images/AzureX_11.webp" alt="" loading="lazy" decoding="async" />
  <img src="/images/AzureX_12.webp" alt="" loading="lazy" decoding="async" />
</div>
        <div className="section-heading">
          <span className="eyebrow">YOUR JOURNEY STARTS HERE</span>
          <h2>CONNECT TO <span>AZUREX.</span></h2>
          <p>
            Choose your Minecraft edition, copy the connection details,
            and join the same shared SMP world with your friends.
          </p>
        </div>

        <div className="connection-grid">
          {/* JAVA EDITION */}
          <article className="connection-card java-card">
            <div className="connection-card-top">
              <div className="edition-icon java-icon">J</div>
              <span className="connection-edition-label">
                JAVA EDITION
              </span>
            </div>

            <h3>MINECRAFT JAVA</h3>
            <p className="connection-description">
              Playing on PC? Join AzureX using Minecraft Java Edition.
            </p>

            <div className="connection-info">
              <div className="connection-info-label">
                <span>SERVER ADDRESS</span>
                <span className="connection-default">ADDRESS</span>
              </div>

              <div className="connection-value">
                <strong>{SERVER_ADDRESS}</strong>
                <button
                  type="button"
                  className="connection-copy"
                  onClick={copyJavaIP}
                  aria-label="Copy Java server address"
                >
                  {copied === 'java' ? '✓' : '▣'}
                </button>
              </div>
            </div>

            <div className="connection-info">
              <div className="connection-info-label">
                <span>SERVER PORT</span>
                <span className="connection-default">CUSTOM</span>
              </div>

              <div className="connection-value">
                <strong>{JAVA_PORT}</strong>
              </div>
            </div>

            <button
              className="connection-main-button"
              type="button"
              onClick={copyJavaIP}
            >
              {getCopyLabel('java', 'COPY JAVA IP')}
              <span>{copied === 'java' ? '✓' : '↗'}</span>
            </button>

            <p className="connection-feedback" aria-live="polite">
              {copyError === 'java'
                ? 'Unable to copy. Please try again.'
                : copied === 'java'
                  ? 'Java server address copied!'
                  : 'Join using azurex.site:4013'}
            </p>
          </article>

          {/* BEDROCK EDITION */}
          <article className="connection-card bedrock-card">
            <div className="connection-card-top">
              <div className="edition-icon bedrock-icon">B</div>
              <span className="connection-edition-label">
                BEDROCK EDITION
              </span>
            </div>

            <h3>MINECRAFT BEDROCK</h3>
            <p className="connection-description">
              Playing on mobile, console or Windows? Connect using
              Minecraft Bedrock Edition.
            </p>

            <div className="connection-info">
              <div className="connection-info-label">
                <span>SERVER ADDRESS</span>
                <span className="connection-default">ADDRESS</span>
              </div>

              <div className="connection-value">
                <strong>{SERVER_ADDRESS}</strong>
                <button
                  type="button"
                  className="connection-copy"
                  onClick={copyBedrockIP}
                  aria-label="Copy Bedrock server address"
                >
                  {copied === 'bedrock' ? '✓' : '▣'}
                </button>
              </div>
            </div>

            <div className="connection-info">
              <div className="connection-info-label">
                <span>SERVER PORT</span>
                <span className="connection-default">CUSTOM</span>
              </div>

              <div className="connection-value">
                <strong>{BEDROCK_PORT}</strong>
                <button
                  type="button"
                  className="connection-copy"
                  onClick={copyBedrockPort}
                  aria-label="Copy Bedrock server port"
                >
                  {copied === 'port' ? '✓' : '▣'}
                </button>
              </div>
            </div>

            <button
              className="connection-main-button"
              type="button"
              onClick={copyBedrockIP}
            >
              {getCopyLabel('bedrock', 'COPY BEDROCK IP')}
              <span>{copied === 'bedrock' ? '✓' : '↗'}</span>
            </button>

            <p className="connection-feedback" aria-live="polite">
              {copyError === 'bedrock'
                ? 'Unable to copy. Please try again.'
                : copied === 'bedrock'
                  ? 'Bedrock server address copied!'
                  : 'Enter port 2018 separately in Minecraft'}
            </p>
          </article>
        </div>

        {/* CONNECTION INSTRUCTIONS */}
        <div className="connection-guide">
          <div className="guide-heading">
            <span className="eyebrow">QUICK START GUIDE</span>
            <h3>HOW TO <span>JOIN AZUREX.</span></h3>
          </div>

          <div className="guide-grid">
            <div className="guide-item">
              <span className="guide-number">01</span>
              <div>
                <h4>OPEN MINECRAFT</h4>
                <p>Launch your preferred Minecraft edition.</p>
              </div>
            </div>

            <div className="guide-item">
              <span className="guide-number">02</span>
              <div>
                <h4>OPEN MULTIPLAYER</h4>
                <p>
                  Java: Select Multiplayer and Add Server.
                  Bedrock: Open Servers and Add Server.
                </p>
              </div>
            </div>

            <div className="guide-item">
              <span className="guide-number">03</span>
              <div>
                <h4>ENTER SERVER DETAILS</h4>
                <p>
                  Java: {JAVA_CONNECT_ADDRESS}
                  <br />
                  Bedrock: {SERVER_ADDRESS}, port {BEDROCK_PORT}
                </p>
              </div>
            </div>

            <div className="guide-item">
              <span className="guide-number">04</span>
              <div>
                <h4>JOIN AZUREX</h4>
                <p>Save your settings and connect to the server.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CURRENT GAME MODE */}
      <section className="smp-section home-reveal" id="smp">
        <div className="home-bg-slideshow scene-3" aria-hidden="true">
  <img src="/images/AzureX_13.webp" alt="" loading="lazy" decoding="async" />
  <img src="/images/AzureX_14.webp" alt="" loading="lazy" decoding="async" />
  <img src="/images/AzureX_15.webp" alt="" loading="lazy" decoding="async" />
</div>
        <div className="section-heading">
          <span className="eyebrow">ONE WORLD. ONE COMMUNITY.</span>
          <h2>WELCOME TO <span>AZUREX SMP.</span></h2>
          <p>
            AzureX is currently focused on one experience: a shared Survival
            Multiplayer world where every build, alliance and adventure adds
            to the story of our community.
          </p>
        </div>
        <div className="smp-feature-card">
          <div className="smp-feature-content">
            <span className="eyebrow">THE AZUREX EXPERIENCE</span>
            <h3>SURVIVE. BUILD.<br /><span>BELONG.</span></h3>
            <p>
              Start with nothing and shape your own corner of the world.
              Gather resources, create a home, explore new places, meet other
              players and make memories that keep bringing you back.
            </p>
            <ul>
              <li><span>✓</span> A shared SMP survival experience</li>
              <li><span>✓</span> Java and Bedrock connection options</li>
              <li><span>✓</span> Build, explore and grow with the community</li>
            </ul>
            <Link to="/events" className="smp-feature-link">SEE COMMUNITY EVENTS <b>↗</b></Link>
          </div>
        </div>
      </section>

      {/* ABOUT */}
      <section className="about-section" id="about">
        <div className="home-bg-slideshow scene-2" aria-hidden="true">
  <img src="/images/AzureX_16.webp" alt="" loading="lazy" decoding="async" />
  <img src="/images/AzureX_17.webp" alt="" loading="lazy" decoding="async" />
</div>
        <div className="about-copy">
          <span className="eyebrow">MORE THAN A SERVER</span>
          <h2>
            NOT JUST A WORLD.
            <br />
            <span>A PLACE TO BELONG.</span>
          </h2>
          <p>
            AzureX Paradise is a community-first Minecraft SMP. Whether
            you love building, exploring, collecting resources or simply
            meeting new people, there is room for you here. Join in, make
            friends and leave your mark on our shared world.
          </p>
        </div>
        <a href="#community" className="text-link">
          BECOME PART OF AZUREX ↗
        </a>
      </section>

      {/* COMMUNITY */}
      <section className="community-section home-reveal" id="community">
        <div className="home-bg-slideshow scene-2" aria-hidden="true">
  <img src="/images/AzureX_18.webp" alt="" loading="lazy" decoding="async" />
  <img src="/images/AzureX_19.webp" alt="" loading="lazy" decoding="async" />
</div>
        <span className="eyebrow">YOUR ADVENTURE STARTS HERE</span>

        <h2>
          READY TO ENTER <span>AZUREX?</span>
        </h2>

        <p>
          Meet fellow players, get updates, share your builds and become
          part of the community behind AzureX Paradise.
        </p>

        {/* DISCORD COMMUNITY LINK */}
        <div className="community-extra-links">
          <a
            href={DISCORD_INVITE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="discord-join-button community-link-button"
          >
            <DiscordIcon size={27} />
            <span>
              <strong>JOIN OUR DISCORD</strong>
              <small>CHAT WITH PLAYERS &amp; GET SERVER UPDATES</small>
            </span>
            <span>↗</span>
          </a>
        </div>

        {/* WHATSAPP COMMUNITY LINKS */}
        <div className="community-extra-links">
          <a
            href={WHATSAPP_UPDATES_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="discord-join-button community-link-button"
          >
            <WhatsAppIcon size={27} />
            <span>
              <strong>WHATSAPP UPDATES</strong>
              <small>SERVER NEWS &amp; ANNOUNCEMENTS</small>
            </span>
            <span>↗</span>
          </a>

          <a
            href={WHATSAPP_CHAT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="discord-join-button community-link-button"
          >
            <WhatsAppIcon size={27} />
            <span>
              <strong>WHATSAPP COMMUNITY</strong>
              <small>CHAT WITH OTHER PLAYERS</small>
            </span>
            <span>↗</span>
          </a>
        </div>
        
        {/* FEATURED LIFETIME MEMBERSHIPS */}
        <div className="community-membership">
          <div className="community-membership-content">
            <span className="community-membership-label">
              AZUREX EXCLUSIVE
            </span>

            <h3>
              UNLOCK YOUR <span>AZUREX LEGACY.</span>
            </h3>

            <p>
              Become an official AzureX member. Unlock exclusive
              membership benefits with a one-time purchase and
              enjoy lifetime access.
            </p>

            <div className="community-membership-features">
              <span>✓ Lifetime Membership</span>
              <span>✓ Exclusive Member Benefits</span>
              <span>✓ One-Time Payment</span>
            </div>

            <Link
              to="/store#memberships"
              className="community-membership-button"
            >
              EXPLORE MEMBERSHIPS <span>↗</span>
            </Link>
          </div>

          <div className="community-membership-decoration">
            <span>AZUREX</span>
            <strong>MEMBER</strong>
            <small>YOUR LEGACY STARTS HERE</small>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="footer">
        <a href="#home" className="footer-brand">
          <img
            src="/images/azurex-logo.png"
            alt="AzureX Paradise"
            className="footer-logo"
            loading="lazy"
            decoding="async"
          />
        </a>

        <p>
          © {new Date().getFullYear()} AZUREX NETWORK.
          ALL RIGHTS RESERVED.
        </p>

        <a href="#home">BACK TO TOP ↑</a>
      </footer>
    </main>
  )
}

function AppExperience() {
  const location = useLocation()
  const [showIntro, setShowIntro] = useState(true)

  // Make hash links work even when navigating from another React route.
  useEffect(() => {
    let attempts = 0
    let timeout = 0

    const scrollToDestination = () => {
      if (!location.hash) {
        window.scrollTo({ top: 0, behavior: 'auto' })
        return
      }

      const targetId = decodeURIComponent(location.hash.slice(1))
      const target = document.getElementById(targetId)

      if (target) {
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
        target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' })
        return
      }

      if (attempts < 12) {
        attempts += 1
        timeout = window.setTimeout(scrollToDestination, 50)
      }
    }

    timeout = window.setTimeout(scrollToDestination, 0)
    return () => window.clearTimeout(timeout)
  }, [location.pathname, location.hash])

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setShowIntro(false)
      return
    }

    const timeout = window.setTimeout(() => setShowIntro(false), 1250)
    return () => window.clearTimeout(timeout)
  }, [])

  return (
    <>
      {['/', '/events', '/store', '/cart'].includes(location.pathname) && (
        <AzurexParticleField />
      )}

      {showIntro && (
        <div className="azurex-loader" role="status" aria-label="Loading AzureX Paradise">
          <div className="azurex-loader-content">
            <img src="/images/azurex-logo.png" alt="AzureX Paradise" />
            <span className="azurex-loader-kicker">YOUR WORLD. YOUR LEGACY.</span>
            <div className="azurex-loader-track" aria-hidden="true">
              <span />
            </div>
            <small>PREPARING YOUR ADVENTURE</small>
          </div>
        </div>
      )}

      <div className="azurex-route-transition" key={location.pathname}>
        <Routes>
        <Route path="/" element={<PublicSite />} />
        <Route path="/store" element={<PublicStore />} />
        <Route path="/cart" element={<PublicStore />} />
        <Route path="/events" element={<PublicEvents />} />

        {/* OWNER ROUTES */}
        <Route path="/owner" element={<OwnerLogin />} />
        <Route path="/owner/store" element={<StoreManager />} />
        <Route path="/owner/orders" element={<OrdersManager />} />
        <Route path="/owner/events" element={<EventsManager />} />
        <Route path="/owner/players" element={<PlayersManager />} />
        <Route path="/owner/settings" element={<SettingsManager />} />
        <Route
          path="/owner/bank-accounts"
          element={<BankAccountsManager />}
        />
        <Route
          path="/owner/announcements"
          element={<AnnouncementsManager />}
        />
        <Route path="/owner/*" element={<OwnerDashboard />} />

        {/* PLAYER ROUTES */}
        <Route path="/login" element={<PlayerAuth />} />
        <Route path="/dashboard" element={<PlayerDashboard />} />
        <Route path="/profile" element={<PlayerProfile />} />

        {/* FALLBACK */}
        <Route path="*" element={<Navigate to="/" replace />} />
        <Route path="/owner/discounts" element={<DiscountsManager />} />
        </Routes>
      </div>
    </>
  )
}

function App() {
  return (
    <BrowserRouter>
      <AppExperience />
    </BrowserRouter>
  )
}

export default App
