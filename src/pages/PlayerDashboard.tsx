import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import './PlayerDashboard.css'

type PlayerMembership = {
  id: string
  product_id: string | null
  image_url?: string | null
  membership_name: string
  status: 'active' | 'revoked'
  activated_at: string
  expires_at: string | null
}

type PurchaseOrder = {
  id: string
  order_number: number
  created_at: string
  currency: string
  total: number
  payment_status: string
  order_status: string
}

type PurchaseItem = {
  id: string
  order_id: string
  product_name: string
  quantity: number
  unit_price: number
  line_total: number
}

export default function PlayerDashboard() {
  const navigate = useNavigate()
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [loggingOut, setLoggingOut] = useState(false)
  const [copied, setCopied] = useState(false)

  const [memberships, setMemberships] = useState<PlayerMembership[]>([])
  const [, setMembershipsLoading] = useState(true)
  const [, setMembershipError] = useState('')

  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([])
  const [purchaseItems, setPurchaseItems] = useState<PurchaseItem[]>([])
  const [purchasesLoading, setPurchasesLoading] = useState(true)
  const [purchasesError, setPurchasesError] = useState('')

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
        .select('id, product_id, membership_name, status, activated_at, expires_at')
        .eq('user_id', user.id)
        .order('activated_at', { ascending: false })

      if (!active) return

      if (error) {
        console.error('Membership loading error:', error)
        setMembershipError('Unable to load your memberships. Please refresh the page.')
        setMemberships([])
      } else {
        const loadedMemberships = (data || []) as PlayerMembership[]
        const productIds = [...new Set(loadedMemberships.map((membership) => membership.product_id).filter((id): id is string => Boolean(id)))]
        let imageByProduct: Record<string, string> = {}

        if (productIds.length > 0) {
          const { data: products, error: productsError } = await supabase
            .from('store_products')
            .select('id, image_url')
            .in('id', productIds)

          if (!productsError) {
            imageByProduct = Object.fromEntries(
              (products ?? [])
                .filter((product) => Boolean(product.image_url))
                .map((product) => [product.id, product.image_url as string]),
            )
          }
        }

        setMemberships(loadedMemberships.map((membership) => ({
          ...membership,
          image_url: membership.product_id ? imageByProduct[membership.product_id] ?? null : null,
        })))
      }

      setMembershipsLoading(false)
    }

    void loadMemberships()

    const membershipChannel = supabase
      .channel(`player-memberships-${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'player_memberships', filter: `user_id=eq.${user.id}` },
        () => { void loadMemberships() },
      )
      .subscribe()

    const refreshMemberships = () => {
      if (document.visibilityState === 'visible') void loadMemberships()
    }
    window.addEventListener('focus', refreshMemberships)
    document.addEventListener('visibilitychange', refreshMemberships)

    return () => {
      active = false
      window.removeEventListener('focus', refreshMemberships)
      document.removeEventListener('visibilitychange', refreshMemberships)
      void supabase.removeChannel(membershipChannel)
    }
  }, [user?.id])


  useEffect(() => {
    if (!user) return

    let active = true

    const loadPurchaseHistory = async () => {
      setPurchasesLoading(true)
      setPurchasesError('')

      const { data: orderData, error: orderError } = await supabase
        .from('store_orders')
        .select('id, order_number, created_at, currency, total, payment_status, order_status')
        .eq('customer_user_id', user.id)
        .order('created_at', { ascending: false })

      if (!active) return

      if (orderError) {
        console.error('Purchase history loading error:', orderError)
        setPurchasesError('Unable to load your purchase history. Please refresh the page.')
        setPurchaseOrders([])
        setPurchaseItems([])
        setPurchasesLoading(false)
        return
      }

      const loadedOrders = (orderData ?? []) as PurchaseOrder[]
      setPurchaseOrders(loadedOrders)

      if (loadedOrders.length === 0) {
        setPurchaseItems([])
        setPurchasesLoading(false)
        return
      }

      const orderIds = loadedOrders.map((order) => order.id)
      const { data: itemData, error: itemError } = await supabase
        .from('store_order_items')
        .select('id, order_id, product_name, quantity, unit_price, line_total')
        .in('order_id', orderIds)
        .order('created_at', { ascending: true })

      if (!active) return

      if (itemError) {
        console.error('Purchase item loading error:', itemError)
        setPurchasesError('Your orders loaded, but their purchased items could not be loaded.')
        setPurchaseItems([])
      } else {
        setPurchaseItems((itemData ?? []) as PurchaseItem[])
      }

      setPurchasesLoading(false)
    }

    void loadPurchaseHistory()

    const purchaseChannel = supabase
      .channel(`player-purchases-${user.id}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'store_orders', filter: `customer_user_id=eq.${user.id}` },
        () => { void loadPurchaseHistory() },
      )
      .subscribe()

    const refreshPurchases = () => {
      if (document.visibilityState === 'visible') void loadPurchaseHistory()
    }
    window.addEventListener('focus', refreshPurchases)
    document.addEventListener('visibilitychange', refreshPurchases)

    return () => {
      active = false
      window.removeEventListener('focus', refreshPurchases)
      document.removeEventListener('visibilitychange', refreshPurchases)
      void supabase.removeChannel(purchaseChannel)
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
            <h1 className="player-dashboard-welcome-title">
              WELCOME, <span>{username.toUpperCase()}.</span>
              {activeMemberships.filter((membership) => membership.image_url).map((membership) => (
                <img
                  key={membership.id}
                  className="player-dashboard-membership-badge"
                  src={membership.image_url as string}
                  alt={membership.membership_name}
                  title={membership.membership_name}
                />
              ))}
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

          <section className="player-dashboard-panel player-dashboard-purchases">
            <div className="player-dashboard-panel-heading">
              <div>
                <span className="player-dashboard-eyebrow">YOUR AZUREX TRANSACTIONS</span>
                <h2>PURCHASE HISTORY</h2>
              </div>
              <span className="player-purchase-count">
                {purchasesLoading ? '...' : `${purchaseOrders.length} ORDERS`}
              </span>
            </div>

            {purchasesLoading ? (
              <div className="player-purchase-skeleton-list" role="status" aria-label="Loading purchase history">
                {Array.from({ length: 2 }, (_, index) => (
                  <div className="player-purchase-skeleton" key={index} aria-hidden="true">
                    <div className="player-purchase-skeleton-heading">
                      <span /><span />
                    </div>
                    <div className="player-purchase-skeleton-row"><span /><span /></div>
                    <div className="player-purchase-skeleton-row"><span /><span /></div>
                  </div>
                ))}
              </div>
            ) : purchasesError ? (
              <div className="player-purchase-empty player-purchase-error">{purchasesError}</div>
            ) : purchaseOrders.length === 0 ? (
              <div className="player-purchase-empty">
                <div className="player-purchase-empty-icon">▤</div>
                <h3>NO PURCHASES YET.</h3>
                <p>Your store orders will appear here, including orders waiting for payment verification.</p>
                <Link to="/store" className="player-membership-store-button">
                  EXPLORE THE STORE <span>↗</span>
                </Link>
              </div>
            ) : (
              <div className="player-purchase-list">
                {purchaseOrders.map((purchase) => {
                  const orderItems = purchaseItems.filter((item) => item.order_id === purchase.id)
                  const paymentStatus = purchase.payment_status.toLowerCase()
                  return (
                    <article className="player-purchase-card" key={purchase.id}>
                      <div className="player-purchase-header">
                        <div>
                          <strong>ORDER #{purchase.order_number}</strong>
                          <span>{formatDate(purchase.created_at)}</span>
                          <span>FULFILMENT: {purchase.order_status.replace(/_/g, ' ').toUpperCase()}</span>
                        </div>
                        <span className={`player-purchase-status ${paymentStatus}`}>
                          PAYMENT: {purchase.payment_status.replace(/_/g, ' ').toUpperCase()}
                        </span>
                      </div>

                      <div className="player-purchase-items">
                        {orderItems.length === 0 ? (
                          <p className="player-purchase-empty">No item details available for this order.</p>
                        ) : orderItems.map((item) => (
                          <div className="player-purchase-item" key={item.id}>
                            <div>
                              <strong>{item.product_name}</strong>
                              <span>{item.quantity} × {purchase.currency} {Number(item.unit_price).toLocaleString()}</span>
                            </div>
                            <strong>{purchase.currency} {Number(item.line_total).toLocaleString()}</strong>
                          </div>
                        ))}
                      </div>

                      <div className="player-purchase-footer">
                        <span>ORDER TOTAL</span>
                        <strong>{purchase.currency} {Number(purchase.total).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong>
                      </div>
                    </article>
                  )
                })}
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

              <Link to="/#smp">
                <span className="player-dashboard-shortcut-icon">⛏</span>
                <span>
                  <strong>AZUREX SMP WORLD</strong>
                  <small>Explore our current Survival Multiplayer world</small>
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