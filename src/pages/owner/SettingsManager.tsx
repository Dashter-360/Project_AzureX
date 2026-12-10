import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import './ManagementPages.css'

export default function SettingsManager() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [createdAt, setCreatedAt] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    async function check() {
      const { data } = await supabase.auth.getSession()
      if (!data.session) { navigate('/owner', { replace: true }); return }
      const { data: owner, error: ownerError } = await supabase.rpc('is_owner')
      if (ownerError || owner !== true) { await supabase.auth.signOut(); navigate('/owner', { replace: true }); return }
      if (active) {
        setEmail(data.session.user.email ?? '')
        setCreatedAt(data.session.user.created_at ? new Date(data.session.user.created_at).toLocaleDateString() : 'Unavailable')
      }
    }
    void check()
    return () => { active = false }
  }, [navigate])

  async function updatePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setMessage('')
    setError('')
    if (password.length < 8) { setError('Use a password with at least 8 characters.'); return }
    if (password !== confirmPassword) { setError('The passwords do not match.'); return }
    setBusy(true)
    const { error: updateError } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (updateError) setError(updateError.message)
    else { setMessage('Your owner account password has been updated.'); setPassword(''); setConfirmPassword('') }
  }

  async function signOutEverywhere() {
    setBusy(true)
    const { error: signOutError } = await supabase.auth.signOut({ scope: 'global' })
    setBusy(false)
    if (signOutError) setError(signOutError.message)
    else navigate('/owner', { replace: true })
  }

  return <main className="management-page">
    <aside className="management-sidebar">
      <Link to="/owner/dashboard" className="management-brand"><img src="/images/azurex-logo.png" alt="AzureX" /><span>CONTROL CENTER</span></Link>
      <p className="management-side-label">MANAGEMENT</p>
      <nav><Link to="/owner/dashboard">Overview</Link><Link to="/owner/store">Store</Link><Link to="/owner/orders">Orders</Link><Link to="/owner/announcements">Announcements</Link><Link to="/owner/events">Events</Link><Link to="/owner/players">Players</Link><Link className="active" to="/owner/settings">Settings</Link><Link to="/owner/bank-accounts">Bank Accounts</Link><Link to="/owner/discounts">Discounts</Link></nav>
      <Link className="management-back" to="/">← Public website</Link>
    </aside>
    <section className="management-main">
      <header className="management-header"><div><span className="management-kicker">CONTROL CENTER / CONFIGURATION</span><h1>Settings<span>.</span></h1><p>Manage owner account security and review your live network configuration.</p></div><span className="management-outline-button">OWNER ACCESS ACTIVE</span></header>
      <div className="management-settings-grid">
        <section className="management-settings-card"><span className="management-kicker">ACCOUNT SECURITY</span><h2>Owner account</h2><div className="management-setting-line"><span>Signed in as</span><strong>{email || 'Loading...'}</strong></div><div className="management-setting-line"><span>Account created</span><strong>{createdAt || 'Loading...'}</strong></div><div className="management-setting-line"><span>Access verification</span><strong className="management-good">OWNER VERIFIED</strong></div>
          <form className="management-password-form" onSubmit={updatePassword}><h3>Change password</h3><label>New password<input type="password" autoComplete="new-password" minLength={8} value={password} onChange={event => setPassword(event.target.value)} placeholder="At least 8 characters" required /></label><label>Confirm new password<input type="password" autoComplete="new-password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} placeholder="Enter it again" required /></label>{error && <p className="management-form-error">{error}</p>}{message && <p className="management-form-success">{message}</p>}<button disabled={busy}>{busy ? 'PLEASE WAIT...' : 'UPDATE PASSWORD ↗'}</button></form>
          <button className="management-danger-button" type="button" disabled={busy} onClick={signOutEverywhere}>SIGN OUT ALL SESSIONS</button>
        </section>
        <section className="management-settings-card"><span className="management-kicker">NETWORK CONFIGURATION</span><h2>Server connection</h2><div className="management-setting-line"><span>Network address</span><strong>azurex.site</strong></div><div className="management-setting-line"><span>Java edition</span><strong>Port 4013</strong></div><div className="management-setting-line"><span>Bedrock edition</span><strong>Port 2018</strong></div><div className="management-setting-line"><span>Website</span><strong>azurex.site</strong></div><div className="management-setting-line"><span>Status provider</span><strong>mcstatus.io · 60 sec refresh</strong></div></section>
        <section className="management-settings-card"><span className="management-kicker">PLATFORM SERVICES</span><h2>Connected services</h2><div className="management-setting-line"><span>Database & authentication</span><strong>Supabase</strong></div><div className="management-setting-line"><span>Hosting workflow</span><strong>Netlify / Vite</strong></div><div className="management-setting-line"><span>Store payments</span><strong>Manual bank transfer</strong></div><div className="management-setting-line"><span>Event images</span><strong>event-images bucket</strong></div><div className="management-setting-line"><span>Store images</span><strong>store-products bucket</strong></div><p className="management-settings-note">Service credentials and secret keys are intentionally not displayed in the browser.</p></section>
        <section className="management-settings-card"><span className="management-kicker">QUICK MANAGEMENT</span><h2>Workspace shortcuts</h2><div className="management-settings-links"><Link to="/owner/store">Manage products & prices <b>↗</b></Link><Link to="/owner/orders">Review customer orders <b>↗</b></Link><Link to="/owner/bank-accounts">Checkout bank accounts <b>↗</b></Link><Link to="/owner/discounts">Coupons & discounts <b>↗</b></Link><Link to="/owner/announcements">Publish announcements <b>↗</b></Link><Link to="/owner/events">Manage server events <b>↗</b></Link><Link to="/owner/players">Player directory <b>↗</b></Link></div></section>
      </div>
      <footer className="management-footer">AZUREX NETWORK <span>KEEP YOUR OWNER ACCOUNT SECURE.</span></footer>
    </section>
  </main>
}
