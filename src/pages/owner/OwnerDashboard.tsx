
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import './Owner.css'

export default function OwnerDashboard() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [email, setEmail] = useState('')

  useEffect(() => {
    let active = true

    async function checkOwnerAccess() {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession()

      if (sessionError || !sessionData.session) {
        if (active) navigate('/owner', { replace: true })
        return
      }

      const { data: isOwner, error: ownerError } =
        await supabase.rpc('is_owner')

      if (ownerError || isOwner !== true) {
        await supabase.auth.signOut()
        if (active) navigate('/owner', { replace: true })
        return
      }

      if (active) {
        setEmail(sessionData.session.user.email ?? '')
        setLoading(false)
      }
    }

    checkOwnerAccess()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' && active) {
        navigate('/owner', { replace: true })
      }
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [navigate])

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate('/owner', { replace: true })
  }

  if (loading) {
    return (
      <main className="owner-loading">
        <p>VERIFYING OWNER ACCESS...</p>
      </main>
    )
  }

  return (
    <main className="owner-dashboard">
      <aside className="owner-sidebar">
        <div className="owner-sidebar-brand">AZUREX</div>
        <p className="owner-sidebar-label">MANAGEMENT</p>

        <nav className="owner-nav">
          <Link className="owner-nav-link active" to="/owner/dashboard">
            Overview
          </Link>
          <Link className="owner-nav-link" to="/owner/store">
            Store
          </Link>
          <Link className="owner-nav-link" to="/owner/orders">
            Orders
          </Link>
          <Link className="owner-nav-link" to="/owner/announcements">
            Announcements
          </Link>
          <Link className="owner-nav-link" to="/owner/events">
            Events
          </Link>
          <Link className="owner-nav-link" to="/owner/players">
            Players
          </Link>
          <Link className="owner-nav-link" to="/owner/settings">
            Settings
          </Link>
          <Link className="owner-nav-link" to="/owner/bank-accounts">
            Bank Accounts
          </Link>
          <Link className="owner-nav-link" to="/owner/discounts">
            Discounts
          </Link>
        </nav>

        <div className="owner-sidebar-bottom">
          <span>{email}</span>
          <button type="button" onClick={handleLogout}>
            SIGN OUT
          </button>
          <a href="/">← Public website</a>
        </div>
      </aside>

      <section className="owner-dashboard-content">
        <header className="owner-dashboard-header">
          <div>
            <p className="owner-dashboard-eyebrow">AZUREX CONTROL CENTER</p>
            <h1>Dashboard Overview</h1>
            <p>Welcome to your server management area.</p>
          </div>
          <span className="owner-secure-label">OWNER ACCESS</span>
        </header>

        <div className="owner-welcome-card">
          <p className="owner-dashboard-eyebrow">MANAGEMENT PANEL</p>
          <h2>Your AzureX dashboard is ready.</h2>
          <p>
            Your management workspace is ready. Monitor store activity, organize events,
            publish updates, review player activity, and configure your owner account.
          </p>
        </div>

        <h2 className="owner-section-heading">Management sections</h2>

        <div className="owner-management-grid">
          <Link to="/owner/store" className="owner-management-card">
            <span>01</span>
            <h3>Store</h3>
            <p>Manage products, prices, stock, and orders.</p>
          </Link>

          <Link to="/owner/orders" className="owner-management-card">
            <span>02</span>
            <h3>Orders</h3>
            <p>Review payments, receipts, and customer purchases.</p>
          </Link>

          <Link to="/owner/announcements" className="owner-management-card">
            <span>03</span>
            <h3>Announcements</h3>
            <p>Create and manage website announcements.</p>
          </Link>

          <Link to="/owner/events" className="owner-management-card">
            <span>04</span>
            <h3>Events</h3>
            <p>Organize and publish server events.</p>
          </Link>

          <Link to="/owner/players" className="owner-management-card">
            <span>05</span>
            <h3>Players</h3>
            <p>View and manage player information.</p>
          </Link>

          <Link to="/owner/settings" className="owner-management-card">
            <span>06</span>
            <h3>Settings</h3>
            <p>Configure your management area.</p>
          </Link>

          <Link to="/owner/bank-accounts" className="owner-management-card">
            <span>07</span>
            <h3>Bank Accounts</h3>
            <p>Manage bank details and logos displayed during checkout.</p>
          </Link>

          <Link to="/owner/discounts" className="owner-management-card">
            <span>08</span>
            <h3>Discounts</h3>
            <p>Manage promotional codes and automatic discounts.</p>
          </Link>
        </div>
      </section>
    </main>
  )
}
