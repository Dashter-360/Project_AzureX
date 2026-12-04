
import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import './Owner.css'

type OrderStatus = 'pending' | 'processing' | 'completed' | 'cancelled'
type PaymentStatus = 'pending' | 'paid' | 'failed' | 'refunded'

type Order = {
  id: string
  order_number: number
  customer_email: string
  customer_user_id: string | null
  currency: string
  subtotal: number
  total: number
  payment_provider: string
  payment_status: PaymentStatus
  order_status: OrderStatus
  payment_reference: string | null
  created_at: string
  updated_at: string
}

type OrderItem = {
  id: string
  order_id: string
  product_id: string | null
  product_name: string
  quantity: number
  unit_price: number
  line_total: number
  created_at: string
}

const ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'processing',
  'completed',
  'cancelled',
]

const PAYMENT_STATUSES: PaymentStatus[] = [
  'pending',
  'paid',
  'failed',
  'refunded',
]

function formatMoney(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat('en', {
      style: 'currency',
      currency,
    }).format(Number(amount))
  } catch {
    return `${currency} ${Number(amount).toFixed(2)}`
  }
}

function formatDate(value: string) {
  return new Date(value).toLocaleString()
}

function statusLabel(value: string) {
  return value.replace(/_/g, ' ').toUpperCase()
}

export default function OrdersManager() {
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [email, setEmail] = useState('')
  const [orders, setOrders] = useState<Order[]>([])
  const [items, setItems] = useState<OrderItem[]>([])
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)

  const [search, setSearch] = useState('')
  const [paymentFilter, setPaymentFilter] = useState('all')
  const [orderFilter, setOrderFilter] = useState('all')

  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const loadOrders = useCallback(async () => {
    const { data: orderData, error: orderError } = await supabase
      .from('store_orders')
      .select('*')
      .order('created_at', { ascending: false })

    if (orderError) throw orderError

    const { data: itemData, error: itemError } = await supabase
      .from('store_order_items')
      .select('*')
      .order('created_at', { ascending: true })

    if (itemError) throw itemError

    const loadedOrders = (orderData ?? []) as Order[]
    const loadedItems = (itemData ?? []) as OrderItem[]

    setOrders(loadedOrders)
    setItems(loadedItems)

    setSelectedOrder((current) => {
      if (!current) return null
      return loadedOrders.find((order) => order.id === current.id) ?? null
    })
  }, [])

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

      if (!active) return

      setEmail(sessionData.session.user.email ?? '')

      try {
        await loadOrders()
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Could not load orders.',
          )
        }
      }

      if (active) setLoading(false)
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
  }, [navigate, loadOrders])

  const filteredOrders = useMemo(() => {
    const term = search.trim().toLowerCase()

    return orders.filter((order) => {
      const matchesSearch =
        !term ||
        String(order.order_number).includes(term) ||
        order.customer_email.toLowerCase().includes(term)

      const matchesPayment =
        paymentFilter === 'all' ||
        order.payment_status === paymentFilter

      const matchesOrder =
        orderFilter === 'all' ||
        order.order_status === orderFilter

      return matchesSearch && matchesPayment && matchesOrder
    })
  }, [orders, search, paymentFilter, orderFilter])

  const selectedItems = selectedOrder
    ? items.filter((item) => item.order_id === selectedOrder.id)
    : []

  async function handleRefresh() {
    setError('')
    setMessage('')

    try {
      await loadOrders()
      setMessage('Orders refreshed successfully.')
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not refresh orders.',
      )
    }
  }

  async function handleStatusChange(nextStatus: OrderStatus) {
    if (!selectedOrder || saving) return

    // Fulfilment must not proceed before payment is verified.
    if (
      selectedOrder.payment_status !== 'paid' &&
      (nextStatus === 'processing' || nextStatus === 'completed')
    ) {
      setError('This order cannot be processed until payment is verified.')
      return
    }

    if (selectedOrder.order_status === nextStatus) return

    setSaving(true)
    setError('')
    setMessage('')

    try {
      const { error: updateError } = await supabase
        .from('store_orders')
        .update({ order_status: nextStatus })
        .eq('id', selectedOrder.id)

      if (updateError) throw updateError

      await loadOrders()
      setMessage(`Order #${selectedOrder.order_number} updated successfully.`)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not update this order.',
      )
    } finally {
      setSaving(false)
    }
  }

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
          <Link className="owner-nav-link" to="/owner/dashboard">
            Overview
          </Link>
          <Link className="owner-nav-link" to="/owner/store">
            Store
          </Link>
          <Link className="owner-nav-link active" to="/owner/orders">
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
            <p className="owner-dashboard-eyebrow">
              AZUREX CONTROL CENTER
            </p>
            <h1>Orders Manager</h1>
            <p>Review purchases and manage order fulfilment.</p>
          </div>
          <span className="owner-secure-label">OWNER ACCESS</span>
        </header>

        {message && <p className="store-message">{message}</p>}
        {error && <p className="store-error">{error}</p>}

        <section className="orders-panel">
          <div className="orders-heading">
            <div>
              <h2>All Orders</h2>
              <p>{filteredOrders.length} order(s) found</p>
            </div>

            <button
                className="orders-refresh-button"
                type="button"
                onClick={handleRefresh}
                disabled={saving}
            >
            <span className="orders-refresh-icon">↻</span>
                Refresh Orders
            </button>
          </div>

          <div className="orders-filters">
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search order number or customer email..."
              aria-label="Search orders"
            />

            <select
              value={paymentFilter}
              onChange={(event) => setPaymentFilter(event.target.value)}
              aria-label="Filter by payment status"
            >
              <option value="all">All payment statuses</option>
              {PAYMENT_STATUSES.map((status) => (
                <option key={status} value={status}>
                  Payment: {statusLabel(status)}
                </option>
              ))}
            </select>

            <select
              value={orderFilter}
              onChange={(event) => setOrderFilter(event.target.value)}
              aria-label="Filter by order status"
            >
              <option value="all">All order statuses</option>
              {ORDER_STATUSES.map((status) => (
                <option key={status} value={status}>
                  Order: {statusLabel(status)}
                </option>
              ))}
            </select>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="store-empty">
              <h3>No orders found</h3>
              <p>
                Orders will appear here when customers make purchases.
                Try changing your search or filters.
              </p>
            </div>
          ) : (
            <div className="orders-table-wrap">
              <table className="orders-table">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Customer</th>
                    <th>Date</th>
                    <th>Total</th>
                    <th>Payment</th>
                    <th>Order status</th>
                    <th></th>
                  </tr>
                </thead>

                <tbody>
                  {filteredOrders.map((order) => (
                    <tr key={order.id}>
                      <td>#{order.order_number}</td>
                      <td className="orders-customer">
                        {order.customer_email}
                      </td>
                      <td>{formatDate(order.created_at)}</td>
                      <td>
                        {formatMoney(Number(order.total), order.currency)}
                      </td>
                      <td>
                        <span className={`orders-status ${order.payment_status}`}>
                          {statusLabel(order.payment_status)}
                        </span>
                      </td>
                      <td>
                        <span className={`orders-status ${order.order_status}`}>
                          {statusLabel(order.order_status)}
                        </span>
                      </td>
                      <td>
                        <button
                          className="orders-view-button"
                          type="button"
                          onClick={() => {
                            setSelectedOrder(order)
                            setMessage('')
                            setError('')
                          }}
                        >
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {selectedOrder && (
          <section className="orders-panel orders-detail">
            <div className="orders-heading">
              <div>
                <h2>Order #{selectedOrder.order_number}</h2>
                <p>Placed {formatDate(selectedOrder.created_at)}</p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
              >
                Close details
              </button>
            </div>

            <div className="orders-detail-grid">
              <div>
                <span>Customer</span>
                <strong>{selectedOrder.customer_email}</strong>
              </div>
              <div>
                <span>Payment provider</span>
                <strong>{statusLabel(selectedOrder.payment_provider)}</strong>
              </div>
              <div>
                <span>Payment reference</span>
                <strong>
                  {selectedOrder.payment_reference || 'Not available'}
                </strong>
              </div>
              <div>
                <span>Payment status</span>
                <strong>
                  <span className={`orders-status ${selectedOrder.payment_status}`}>
                    {statusLabel(selectedOrder.payment_status)}
                  </span>
                </strong>
              </div>
            </div>

            <h3 className="orders-subheading">Purchased Items</h3>

            {selectedItems.length === 0 ? (
              <p className="orders-muted">No item records found for this order.</p>
            ) : (
              <div className="orders-items">
                {selectedItems.map((item) => (
                  <div className="orders-item" key={item.id}>
                    <div>
                      <strong>{item.product_name}</strong>
                      <span>
                        {item.quantity} ×{' '}
                        {formatMoney(Number(item.unit_price), selectedOrder.currency)}
                      </span>
                    </div>
                    <strong>
                      {formatMoney(Number(item.line_total), selectedOrder.currency)}
                    </strong>
                  </div>
                ))}
              </div>
            )}

            <div className="orders-totals">
              <div>
                <span>Subtotal</span>
                <strong>
                  {formatMoney(Number(selectedOrder.subtotal), selectedOrder.currency)}
                </strong>
              </div>
              <div className="orders-grand-total">
                <span>Total</span>
                <strong>
                  {formatMoney(Number(selectedOrder.total), selectedOrder.currency)}
                </strong>
              </div>
            </div>

            <div className="orders-fulfilment">
              <div>
                <h3>Fulfilment Status</h3>
                <p>
                  Update the order progress. Payment status is read-only.
                </p>
              </div>

              <select
                value={selectedOrder.order_status}
                disabled={saving}
                onChange={(event) =>
                  handleStatusChange(event.target.value as OrderStatus)
                }
                aria-label="Change fulfilment status"
              >
                {ORDER_STATUSES.map((status) => {
                  const requiresPayment =
                    status === 'processing' || status === 'completed'

                  const blocked =
                    requiresPayment &&
                    selectedOrder.payment_status !== 'paid'

                  return (
                    <option
                      key={status}
                      value={status}
                      disabled={blocked}
                    >
                      {statusLabel(status)}
                      {blocked ? ' — payment required' : ''}
                    </option>
                  )
                })}
              </select>
            </div>

            {selectedOrder.payment_status !== 'paid' && (
              <p className="orders-warning">
                This order cannot be processed or completed until its payment
                has been verified by the payment system.
              </p>
            )}
          </section>
        )}
      </section>
    </main>
  )
}
