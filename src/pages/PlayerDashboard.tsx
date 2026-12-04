import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import './PlayerDashboard.css'

export default function PlayerDashboard() {
  const navigate = useNavigate()
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [loggingOut, setLoggingOut] = useState(false)
  const [copied, setCopied] = useState(false)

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
      if (!session?.user) navigate('/login', { replace: true })
      else setUser(session.user)
    })
    return () => {
      active = false
      authListener.subscription.unsubscribe()
    }
  }, [navigate])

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

  if (loading || !user) {
    return <main className="player-dashboard-loading"><span className="player-dashboard-spinner" /><p>LOADING YOUR AZUREX ACCOUNT...</p></main>
  }

  const metadata = user.user_metadata ?? {}
  const username = metadata.username || metadata.display_name || user.email?.split('@')[0] || 'Player'
  const avatarUrl = metadata.avatar_url || ''
  const createdAt = user.created_at
    ? new Date(user.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
    : 'Unavailable'

  return (
    <main className="player-dashboard-page">
      <div className="player-dashboard-glow" />
      <header className="player-dashboard-header">
        <Link to="/" className="player-dashboard-logo" aria-label="AzureX home"><img src="/images/azurex-logo.png" alt="AzureX Paradise" /></Link>
        <nav className="player-dashboard-nav" aria-label="Player navigation">
          <Link to="/">HOME</Link>
          <Link to="/store">STORE</Link>
          <Link to="/profile">PROFILE</Link>
          <button type="button" onClick={handleLogout} disabled={loggingOut}>{loggingOut ? 'SIGNING OUT...' : 'LOG OUT'}</button>
        </nav>
      </header>

      <section className="player-dashboard-content">
        <div className="player-dashboard-welcome">
          <div>
            <span className="player-dashboard-eyebrow">AZUREX NETWORK / PLAYER PORTAL</span>
            <h1>WELCOME, <span>{username.toUpperCase()}.</span></h1>
            <p>Your AzureX journey starts here. Manage your account and jump back into the realm.</p>
            <Link to="/profile" className="player-dashboard-profile-link">EDIT YOUR PROFILE <span>↗</span></Link>
          </div>
          <div className="player-dashboard-avatar" aria-label="Player avatar">
            {avatarUrl ? <img src={avatarUrl} alt="Your profile" /> : username.slice(0, 1).toUpperCase()}
          </div>
        </div>

        <div className="player-dashboard-grid">
          <section className="player-dashboard-panel player-dashboard-profile">
            <div className="player-dashboard-panel-heading"><div><span className="player-dashboard-eyebrow">YOUR PROFILE</span><h2>ACCOUNT DETAILS</h2></div><span className="player-dashboard-status"><i /> ACCOUNT ACTIVE</span></div>
            <div className="player-dashboard-details">
              <div><span>PLAYER USERNAME</span><strong>{username}</strong></div>
              <div><span>EMAIL ADDRESS</span><strong>{user.email || 'Unavailable'}</strong></div>
              <div><span>MEMBER SINCE</span><strong>{createdAt}</strong></div>
              <div><span>ACCOUNT ID</span><strong className="player-dashboard-id">{user.id}</strong></div>
            </div>
          </section>

          <section className="player-dashboard-panel player-dashboard-server">
            <span className="player-dashboard-eyebrow">READY TO PLAY?</span><h2>CONNECT TO AZUREX</h2>
            <p>Join the server and continue your adventure with the community.</p>
            <div className="player-dashboard-server-address"><div><span>JAVA SERVER ADDRESS</span><strong>azurex.site:4013</strong></div><button type="button" onClick={copyAddress}>{copied ? 'COPIED!' : 'COPY IP'}</button></div>
            <div className="player-dashboard-server-note">Java Edition · Minecraft 1.21+</div>
          </section>

          <section className="player-dashboard-panel player-dashboard-shortcuts">
            <span className="player-dashboard-eyebrow">EXPLORE AZUREX</span><h2>QUICK ACCESS</h2>
            <div className="player-dashboard-shortcut-list">
              <Link to="/profile"><span className="player-dashboard-shortcut-icon">◉</span><span><strong>PLAYER PROFILE</strong><small>Update your name and account security</small></span><b>↗</b></Link>
              <Link to="/store"><span className="player-dashboard-shortcut-icon">✦</span><span><strong>AZUREX STORE</strong><small>Browse ranks, items and upgrades</small></span><b>↗</b></Link>
              <Link to="/#game-modes"><span className="player-dashboard-shortcut-icon">⚔</span><span><strong>GAME MODES</strong><small>Discover what you can play</small></span><b>↗</b></Link>
              <Link to="/#community"><span className="player-dashboard-shortcut-icon">◎</span><span><strong>COMMUNITY</strong><small>Connect with other players</small></span><b>↗</b></Link>
            </div>
          </section>

          <section className="player-dashboard-panel player-dashboard-help"><span className="player-dashboard-eyebrow">NEED A HAND?</span><h2>WE'RE HERE TO HELP.</h2><p>For account or server support, reach out through the AzureX community channels.</p><Link to="/#community" className="player-dashboard-support-link">VISIT COMMUNITY <span>↗</span></Link></section>
        </div>
        <footer className="player-dashboard-footer">© {new Date().getFullYear()} AZUREX NETWORK <span>BUILT FOR THE COMMUNITY.</span></footer>
      </section>
    </main>
  )
}
