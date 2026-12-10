import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import './ManagementPages.css'

type OrderRow = {
  id: string
  order_number: number
  customer_user_id: string | null
  customer_email: string
  currency: string
  total: number
  payment_status: string
  created_at: string
}
type MembershipRow = {
  id: string
  user_id: string
  membership_name: string
  status: string
  activated_at: string
  expires_at: string | null
}
type PlayerRow = {
  id: string
  email: string
  orders: OrderRow[]
  memberships: MembershipRow[]
}

export default function PlayersManager() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [players, setPlayers] = useState<PlayerRow[]>([])
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [selected, setSelected] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    async function load() {
      const { data: session } = await supabase.auth.getSession()
      if (!session.session) { navigate('/owner', { replace: true }); return }
      const { data: owner, error: ownerError } = await supabase.rpc('is_owner')
      if (ownerError || owner !== true) { await supabase.auth.signOut(); navigate('/owner', { replace: true }); return }

      const [ordersResult, membershipsResult] = await Promise.all([
        supabase.from('store_orders').select('id, order_number, customer_user_id, customer_email, currency, total, payment_status, created_at').order('created_at', { ascending: false }).limit(1000),
        supabase.from('player_memberships').select('id, user_id, membership_name, status, activated_at, expires_at').order('activated_at', { ascending: false }).limit(1000),
      ])
      if (!active) return
      if (ordersResult.error && membershipsResult.error) {
        setError('Player activity could not be loaded. Check the store and membership table permissions.')
        setLoading(false)
        return
      }

      const byId = new Map<string, PlayerRow>()
      for (const order of (ordersResult.data ?? []) as OrderRow[]) {
        const id = order.customer_user_id || order.customer_email.toLowerCase()
        if (!id) continue
        const player = byId.get(id) ?? { id, email: order.customer_email, orders: [], memberships: [] }
        player.email = order.customer_email || player.email
        player.orders.push(order)
        byId.set(id, player)
      }
      for (const membership of (membershipsResult.data ?? []) as MembershipRow[]) {
        const player = byId.get(membership.user_id) ?? { id: membership.user_id, email: 'Email unavailable', orders: [], memberships: [] }
        player.memberships.push(membership)
        byId.set(membership.user_id, player)
      }
      setPlayers([...byId.values()].sort((a, b) => b.orders.length - a.orders.length))
      if (ordersResult.error || membershipsResult.error) setError('Some player information is unavailable, but the available records are shown.')
      setLoading(false)
    }
    void load()
    return () => { active = false }
  }, [navigate])

  const filtered = useMemo(() => players.filter(player => {
    const haystack = `${player.email} ${player.id}`.toLowerCase()
    const matchesSearch = haystack.includes(search.toLowerCase())
    const paid = player.orders.some(order => order.payment_status === 'paid')
    const hasMembership = player.memberships.some(item => item.status === 'active')
    const matchesStatus = statusFilter === 'all' || (statusFilter === 'paid' && paid) || (statusFilter === 'membership' && hasMembership) || (statusFilter === 'pending' && player.orders.some(order => order.payment_status === 'pending'))
    return matchesSearch && matchesStatus
  }), [players, search, statusFilter])

  const activePlayer = players.find(player => player.id === selected) ?? null
  const paidOrders = players.reduce((sum, player) => sum + player.orders.filter(order => order.payment_status === 'paid').length, 0)
  const activeMemberships = players.reduce((sum, player) => sum + player.memberships.filter(item => item.status === 'active').length, 0)

  return <main className="management-page">
    <aside className="management-sidebar">
      <Link to="/owner/dashboard" className="management-brand"><img src="/images/azurex-logo.png" alt="AzureX" /><span>CONTROL CENTER</span></Link>
      <p className="management-side-label">MANAGEMENT</p>
      <nav>
        <Link to="/owner/dashboard">Overview</Link><Link to="/owner/store">Store</Link><Link to="/owner/orders">Orders</Link><Link to="/owner/announcements">Announcements</Link><Link to="/owner/events">Events</Link><Link className="active" to="/owner/players">Players</Link><Link to="/owner/settings">Settings</Link><Link to="/owner/bank-accounts">Bank Accounts</Link><Link to="/owner/discounts">Discounts</Link>
      </nav>
      <Link className="management-back" to="/">← Public website</Link>
    </aside>
    <section className="management-main">
      <header className="management-header"><div><span className="management-kicker">COMMUNITY MANAGEMENT / DIRECTORY</span><h1>Player Directory<span>.</span></h1><p>Understand player activity through AzureX store purchases and memberships.</p></div><Link className="management-outline-button" to="/owner/orders">VIEW ORDERS ↗</Link></header>
      <div className="management-stat-grid">
        <article><span>KNOWN PLAYERS</span><strong>{loading ? '—' : players.length}</strong><small>Players with store or membership records</small></article>
        <article><span>PAID ORDERS</span><strong>{loading ? '—' : paidOrders}</strong><small>Successfully verified purchases</small></article>
        <article><span>ACTIVE MEMBERSHIPS</span><strong>{loading ? '—' : activeMemberships}</strong><small>Currently active membership records</small></article>
      </div>
      <div className="management-toolbar"><label className="management-search"><span>⌕</span><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Search email or player ID..." /></label><select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option value="all">All players</option><option value="paid">Has paid orders</option><option value="pending">Has pending payment</option><option value="membership">Active membership</option></select></div>
      {error && <div className="management-notice">{error}</div>}
      {loading ? <div className="management-empty">LOADING PLAYER DIRECTORY...</div> : filtered.length === 0 ? <div className="management-empty"><strong>NO PLAYER RECORDS FOUND</strong><p>Players appear here after placing a store order or receiving a membership.</p></div> :
        <div className="management-player-layout"><div className="management-table-wrap"><table className="management-table"><thead><tr><th>PLAYER</th><th>ORDERS</th><th>PAID</th><th>MEMBERSHIPS</th><th></th></tr></thead><tbody>{filtered.map(player => <tr key={player.id} className={selected === player.id ? 'selected' : ''}><td><strong>{player.email}</strong><small>{player.id}</small></td><td>{player.orders.length}</td><td>{player.orders.filter(order => order.payment_status === 'paid').length}</td><td>{player.memberships.filter(item => item.status === 'active').length} active</td><td><button className="management-row-button" onClick={() => setSelected(player.id)}>DETAILS ↗</button></td></tr>)}</tbody></table></div>
        {activePlayer && <aside className="management-player-detail"><button className="management-detail-close" onClick={() => setSelected(null)}>×</button><span className="management-kicker">PLAYER RECORD</span><h2>{activePlayer.email}</h2><p className="management-id">{activePlayer.id}</p><h3>Purchase activity</h3>{activePlayer.orders.length ? activePlayer.orders.slice(0, 8).map(order => <div className="management-mini-row" key={order.id}><span>Order #{order.order_number}<small>{new Date(order.created_at).toLocaleDateString()}</small></span><strong className={order.payment_status}>{order.currency} {Number(order.total).toFixed(2)}<small>{order.payment_status.toUpperCase()}</small></strong></div>) : <p>No purchases recorded.</p>}<h3>Memberships</h3>{activePlayer.memberships.length ? activePlayer.memberships.map(item => <div className="management-mini-row" key={item.id}><span>{item.membership_name}<small>{new Date(item.activated_at).toLocaleDateString()}</small></span><strong className={item.status}>{item.status.toUpperCase()}<small>{item.expires_at ? `Expires ${new Date(item.expires_at).toLocaleDateString()}` : 'No expiry recorded'}</small></strong></div>) : <p>No membership records.</p>}</aside>}
        </div>}
      <footer className="management-footer">AZUREX NETWORK <span>PLAYER DATA IS READ-ONLY IN THIS VIEW.</span></footer>
    </section>
  </main>
}
