import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import './PlayerDashboard.css'

type PlayerMembership = {
  id: string
  membership_name: string
  status: 'active' | 'revoked'
  activated_at: string
  expires_at: string | null
}

export default function PlayerDashboard() {
  const navigate = useNavigate()
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [loggingOut, setLoggingOut] = useState(false)
  const [copied, setCopied] = useState(false)

  const [memberships, setMemberships] = useState<PlayerMembership[]>([])
  const [membershipsLoading, setMembershipsLoading] = useState(true)
  const [membershipError, setMembershipError] = useState('')

  useEffect(() => {
    let active = true

    const loadUser = async () => {
      const { data, error } = await supabase.auth.getUser()

      if (!active) return

      if (error || !data.user) {
        navigate('/login', { replace: true })
        return
      }

      setUser(data.user)
      setLoading(false)
    }

    void loadUser()

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return

      if (!session?.user) {
        navigate('/login', { replace: true })
      } else {
        setUser(session.user)
      }
    })

    return () => {
      active = false
      authListener.subscription.unsubscribe()
    }
  }, [navigate])

  useEffect(() => {
    if (!user) return

    let active = true

    const loadMemberships = async () => {
      setMembershipsLoading(true)
      setMembershipError('')

      const { data, error } = await supabase
        .from('player_memberships')
        .select('id, membership_name, status, activated_at, expires_at')
        .eq('user_id', user.id)
        .order('activated_at', { ascending: false })

      if (!active) return

      if (error) {
        console.error('Membership loading error:', error)
        setMembershipError('Unable to load your memberships. Please refresh the page.')
        setMemberships([])
      } else {
        setMemberships((data || []) as PlayerMembership[])
      }

      setMembershipsLoading(false)
    }

    void loadMemberships()

    return () => {
      active = false
    }
  }, [user?.id])

  const handleLogout = async () => {
    setLoggingOut(true)
    const { error } = await supabase.auth.signOut()
    setLoggingOut(false)

    if (!error) navigate('/login', { replace: true })
  }

  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText('azurex.site:4013')
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      setCopied(false)
    }
  }

  const formatDate = (date: string) => {
    return new Date(date).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    })
  }

  if (loading || !user) {
    return (
      <main className="player-dashboard-loading">
        <span className="player-dashboard-spinner" />
        <p>LOADING YOUR AZUREX ACCOUNT...</p>
      </main>
    )
  }

  const metadata = user.user_metadata ?? {}
  const username =
    metadata.username ||
    metadata.display_name ||
    user.email?.split('@')[0] ||
    'Player'

  const avatarUrl = metadata.avatar_url || ''

  const createdAt = user.created_at
    ? formatDate(user.created_at)
    : 'Unavailable'

  const activeMemberships = memberships.filter(
    (membership) => membership.status === 'active',
  )

  return (
    <main className="player-dashboard-page">
      <div className="player-dashboard-glow" />

      <header className="player-dashboard-header">
        <Link to="/" className="player-dashboard-logo" aria-label="AzureX home">
          <img src="/images/azurex-logo.png" alt="AzureX Paradise" />
        </Link>

        <nav className="player-dashboard-nav" aria-label="Player navigation">
          <Link to="/">HOME</Link>
          <Link to="/store">STORE</Link>
          <Link to="/profile">PROFILE</Link>
          <button type="button" onClick={handleLogout} disabled={loggingOut}>
            {loggingOut ? 'SIGNING OUT...' : 'LOG OUT'}
          </button>
        </nav>
      </header>

      <section className="player-dashboard-content">
        <div className="player-dashboard-welcome">
          <div>
            <span className="player-dashboard-eyebrow">AZUREX NETWORK / PLAYER PORTAL</span>
            <h1>
              WELCOME, <span>{username.toUpperCase()}.</span>
            </h1>
            <p>
              Your AzureX journey starts here. Manage your account and jump back into the realm.
            </p>
            <Link to="/profile" className="player-dashboard-profile-link">
              EDIT YOUR PROFILE <span>↗</span>
            </Link>
          </div>

          <div className="player-dashboard-avatar" aria-label="Player avatar">
            {avatarUrl ? (
              <img src={avatarUrl} alt="Your profile" />
            ) : (
              username.slice(0, 1).toUpperCase()
            )}
          </div>
        </div>

        <div className="player-dashboard-grid">
          <section className="player-dashboard-panel player-dashboard-profile">
            <div className="player-dashboard-panel-heading">
              <div>
                <span className="player-dashboard-eyebrow">YOUR PROFILE</span>
                <h2>ACCOUNT DETAILS</h2>
              </div>
              <span className="player-dashboard-status">
                <i /> ACCOUNT ACTIVE
              </span>
            </div>

            <div className="player-dashboard-details">
              <div>
                <span>PLAYER USERNAME</span>
                <strong>{username}</strong>
              </div>
              <div>
                <span>EMAIL ADDRESS</span>
                <strong>{user.email || 'Unavailable'}</strong>
              </div>
              <div>
                <span>MEMBER SINCE</span>
                <strong>{createdAt}</strong>
              </div>
              <div>
                <span>ACCOUNT ID</span>
                <strong className="player-dashboard-id">{user.id}</strong>
              </div>
            </div>
          </section>

          <section className="player-dashboard-panel player-dashboard-memberships">
            <div className="player-dashboard-panel-heading">
              <div>
                <span className="player-dashboard-eyebrow">YOUR AZUREX BENEFITS</span>
                <h2>MY MEMBERSHIPS</h2>
              </div>

              <span className="player-membership-count">
                {membershipsLoading ? '...' : `${activeMemberships.length} ACTIVE`}
              </span>
            </div>

            {membershipsLoading ? (
              <div className="player-membership-message">
                <span className="player-dashboard-spinner" />
                <p>LOADING YOUR MEMBERSHIPS...</p>
              </div>
            ) : membershipError ? (
              <div className="player-membership-message player-membership-error">
                {membershipError}
              </div>
            ) : memberships.length === 0 ? (
              <div className="player-membership-empty">
                <div className="player-membership-empty-icon">✦</div>
                <h3>YOUR LEGACY STARTS HERE.</h3>
                <p>
                  You haven't unlocked an AzureX membership yet. Explore our exclusive
                  lifetime membership tiers.
                </p>
                <Link to="/store#memberships" className="player-membership-store-button">
                  EXPLORE MEMBERSHIPS <span>↗</span>
                </Link>
              </div>
            ) : (
              <div className="player-membership-list">
                {memberships.map((membership) => (
                  <article className="player-membership-card" key={membership.id}>
                    <div className="player-membership-card-icon">✦</div>

                    <div className="player-membership-card-info">
                      <h3>{membership.membership_name}</h3>

                      <span
                        className={`player-membership-status ${
                          membership.status === 'active' ? 'is-active' : 'is-revoked'
                        }`}
                      >
                        <i />
                        {membership.status === 'active' ? 'ACTIVE MEMBER' : 'REVOKED'}
                      </span>

                      <p>
                        Activated: {formatDate(membership.activated_at)}
                      </p>

                      {membership.status === 'active' && !membership.expires_at ? (
                        <strong className="player-membership-lifetime">
                          ♛ LIFETIME ACCESS · NO EXPIRY
                        </strong>
                      ) : membership.expires_at ? (
                        <p>Expires: {formatDate(membership.expires_at)}</p>
                      ) : null}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          <section className="player-dashboard-panel player-dashboard-server">
            <span className="player-dashboard-eyebrow">READY TO PLAY?</span>
            <h2>CONNECT TO AZUREX</h2>
            <p>Join the server and continue your adventure with the community.</p>

            <div className="player-dashboard-server-address">
              <div>
                <span>JAVA SERVER ADDRESS</span>
                <strong>azurex.site:4013</strong>
              </div>
              <button type="button" onClick={copyAddress}>
                {copied ? 'COPIED!' : 'COPY IP'}
              </button>
            </div>

            <div className="player-dashboard-server-note">
              Java Edition · Minecraft 1.21+
            </div>
          </section>

          <section className="player-dashboard-panel player-dashboard-shortcuts">
            <span className="player-dashboard-eyebrow">EXPLORE AZUREX</span>
            <h2>QUICK ACCESS</h2>

            <div className="player-dashboard-shortcut-list">
              <Link to="/profile">
                <span className="player-dashboard-shortcut-icon">◉</span>
                <span>
                  <strong>PLAYER PROFILE</strong>
                  <small>Update your name and account security</small>
                </span>
                <b>↗</b>
              </Link>

              <Link to="/store">
                <span className="player-dashboard-shortcut-icon">✦</span>
                <span>
                  <strong>AZUREX STORE</strong>
                  <small>Browse ranks, items and upgrades</small>
                </span>
                <b>↗</b>
              </Link>

              <Link to="/#game-modes">
                <span className="player-dashboard-shortcut-icon">⚔</span>
                <span>
                  <strong>GAME MODES</strong>
                  <small>Discover what you can play</small>
                </span>
                <b>↗</b>
              </Link>

              <Link to="/#community">
                <span className="player-dashboard-shortcut-icon">◎</span>
                <span>
                  <strong>COMMUNITY</strong>
                  <small>Connect with other players</small>
                </span>
                <b>↗</b>
              </Link>
            </div>
          </section>

          <section className="player-dashboard-panel player-dashboard-help">
            <span className="player-dashboard-eyebrow">NEED A HAND?</span>
            <h2>WE'RE HERE TO HELP.</h2>
            <p>
              For account or server support, reach out through the AzureX community channels.
            </p>
            <Link to="/#community" className="player-dashboard-support-link">
              VISIT COMMUNITY <span>↗</span>
            </Link>
          </section>
        </div>

        <footer className="player-dashboard-footer">
          © {new Date().getFullYear()} AZUREX NETWORK
          <span>BUILT FOR THE COMMUNITY.</span>
        </footer>
      </section>
    </main>
  )
}