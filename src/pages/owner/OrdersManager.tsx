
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
  payment_receipt_path: string | null
  payment_submitted_at: string | null
  payment_verified_at: string | null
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

type ConfirmAction =
  | 'verify'
  | 'reject'
  | 'delete-selected'
  | 'delete-all'
  | null

const ORDER_STATUSES: OrderStatus[] = [
  'pending',
  'processing',
  'completed',
  'cancelled',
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
  const [productImages, setProductImages] = useState<Record<string, string>>({})
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)

  const [search, setSearch] = useState('')
  const [orderFilter, setOrderFilter] = useState('all')

  const [activeTab, setActiveTab] = useState<'receipts' | 'paid'>('receipts')

  const [selectedIds, setSelectedIds] = useState<string[]>([])

  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const [confirmAction, setConfirmAction] = useState<ConfirmAction>(null)

  const [receiptLoading, setReceiptLoading] = useState(false)
  const [receiptUrl, setReceiptUrl] = useState('')
  const [receiptOrderId, setReceiptOrderId] = useState('')
  const [receiptZoom, setReceiptZoom] = useState(1)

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
    const productIds = [...new Set(loadedItems.map((item) => item.product_id).filter((id): id is string => Boolean(id)))]

    if (productIds.length > 0) {
      const { data: productData, error: productError } = await supabase
        .from('store_products')
        .select('id, image_url')
        .in('id', productIds)

      if (productError) throw productError

      setProductImages(
        Object.fromEntries(
          (productData ?? [])
            .filter((product) => Boolean(product.image_url))
            .map((product) => [product.id, product.image_url as string]),
        ),
      )
    } else {
      setProductImages({})
    }

    setOrders(loadedOrders)
    setItems(loadedItems)

    setSelectedOrder((current) => {
      if (!current) return null
      return loadedOrders.find((order) => order.id === current.id) ?? null
    })

    setSelectedIds((current) =>
      current.filter((id) => loadedOrders.some((order) => order.id === id)),
    )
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

  // Keep payment-review receipts and verified paid orders in separate lists.
  // Only pending orders with an uploaded receipt need review.
  const receiptOrdersCount = useMemo(
    () =>
      orders.filter(
        (order) =>
          Boolean(order.payment_receipt_path) &&
          order.payment_status === 'pending',
      ).length,
    [orders],
  )

  const paidOrdersCount = useMemo(
    () => orders.filter((order) => order.payment_status === 'paid').length,
    [orders],
  )

  const filteredOrders = useMemo(() => {
    const term = search.trim().toLowerCase()

    return orders.filter((order) => {
      const matchesSearch =
        !term ||
        String(order.order_number).includes(term) ||
        order.customer_email.toLowerCase().includes(term)

      const matchesPayment =
        activeTab === 'receipts'
          ? Boolean(order.payment_receipt_path) &&
            order.payment_status === 'pending'
          : order.payment_status === 'paid'

      const matchesOrder =
        orderFilter === 'all' || order.order_status === orderFilter

      return matchesSearch && matchesPayment && matchesOrder
    })
  }, [orders, search, orderFilter, activeTab])

  const selectedItems = selectedOrder
    ? items.filter((item) => item.order_id === selectedOrder.id)
    : []

  const allVisibleSelected =
    filteredOrders.length > 0 &&
    filteredOrders.every((order) => selectedIds.includes(order.id))

  const receiptIsPdf =
    selectedOrder?.payment_receipt_path?.toLowerCase().endsWith('.pdf') ?? false

  function clearFilters() {
    setSearch('')
    setOrderFilter('all')
    setSelectedIds([])
    setMessage('Filters cleared.')
    setError('')
  }

  function toggleOrderSelection(id: string) {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((selectedId) => selectedId !== id)
        : [...current, id],
    )
  }

  function toggleVisibleSelection() {
    if (allVisibleSelected) {
      setSelectedIds((current) =>
        current.filter(
          (id) => !filteredOrders.some((order) => order.id === id),
        ),
      )
    } else {
      setSelectedIds((current) => [
        ...new Set([...current, ...filteredOrders.map((order) => order.id)]),
      ])
    }
  }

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

  async function handleViewReceipt() {
    if (!selectedOrder?.payment_receipt_path || receiptLoading) return

    setReceiptLoading(true)
    setError('')
    setMessage('')
    setReceiptUrl('')
    setReceiptOrderId('')
    setReceiptZoom(1)

    try {
      const { data, error: signedUrlError } = await supabase.storage
        .from('store-payment-receipts')
        .createSignedUrl(selectedOrder.payment_receipt_path, 60 * 10)

      if (signedUrlError) throw signedUrlError

      setReceiptUrl(data.signedUrl)
      setReceiptOrderId(selectedOrder.id)
      setMessage('Payment receipt loaded.')
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not load the payment receipt.',
      )
    } finally {
      setReceiptLoading(false)
    }
  }

  async function handleStatusChange(nextStatus: OrderStatus) {
    if (!selectedOrder || saving) return

    if (
      selectedOrder.payment_status !== 'paid' &&
      (nextStatus === 'processing' || nextStatus === 'completed')
    ) {
      setError('Verify payment before processing this order.')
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
      setMessage(`Order #${selectedOrder.order_number} updated.`)
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not update this order.',
      )
    } finally {
      setSaving(false)
    }
  }

  async function executeConfirmedAction() {
    if (!confirmAction || saving) return

    setSaving(true)
    setError('')
    setMessage('')

    try {
      if (confirmAction === 'verify' || confirmAction === 'reject') {
        if (!selectedOrder) throw new Error('No order selected.')

        if (!selectedOrder.payment_receipt_path) {
          throw new Error('This order has no submitted receipt.')
        }

        if (selectedOrder.payment_status === 'paid') {
          throw new Error('This payment has already been verified.')
        }

        const updateValues =
          confirmAction === 'verify'
            ? {
                payment_status: 'paid',
                payment_verified_at: new Date().toISOString(),
                order_status: selectedOrder.order_status === 'pending'
                  ? 'processing'
                  : selectedOrder.order_status,
              }
            : {
                payment_status: 'failed',
                payment_verified_at: null,
              }

        const { error: updateError } = await supabase
          .from('store_orders')
          .update(updateValues)
          .eq('id', selectedOrder.id)

        if (updateError) throw updateError

        await loadOrders()

        setMessage(
          confirmAction === 'verify'
            ? `Payment for order #${selectedOrder.order_number} verified.`
            : `Receipt for order #${selectedOrder.order_number} rejected.`,
        )
      }

      if (
        confirmAction === 'delete-selected' ||
        confirmAction === 'delete-all'
      ) {
        const ids =
          confirmAction === 'delete-all'
            ? orders.map((order) => order.id)
            : [...selectedIds]

        if (ids.length === 0) {
          throw new Error('There are no orders to delete.')
        }

        const ordersToDelete = orders.filter((order) =>
          ids.includes(order.id),
        )

        const receiptPaths = ordersToDelete
          .map((order) => order.payment_receipt_path)
          .filter((path): path is string => Boolean(path))

        // Order items are deleted automatically through ON DELETE CASCADE.
        const { data: deletedOrders, error: deleteError } = await supabase
          .from('store_orders')
          .delete()
          .in('id', ids)
          .select('id')

        if (deleteError) throw deleteError

        if (!deletedOrders || deletedOrders.length === 0) {
          throw new Error(
            'No orders were deleted. Check the owner access and store_orders DELETE RLS policy.',
          )
        }

        let cleanupWarning = ''

        if (receiptPaths.length > 0) {
          const { error: storageError } = await supabase.storage
            .from('store-payment-receipts')
            .remove(receiptPaths)

          if (storageError) {
            cleanupWarning =
              ' Some receipt files could not be removed from storage.'
          }
        }

        if (selectedOrder && ids.includes(selectedOrder.id)) {
          setSelectedOrder(null)
          setReceiptUrl('')
          setReceiptOrderId('')
        }

        setSelectedIds([])
        await loadOrders()

        setMessage(
          `${ids.length} order(s) permanently deleted.${cleanupWarning}`,
        )
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'The requested action failed.',
      )
    } finally {
      setSaving(false)
      setConfirmAction(null)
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
          <Link className="owner-nav-link" to="/owner/bank-accounts">
            Bank Accounts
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
            <p>Review payments, previous purchases and fulfilment.</p>
          </div>
          <span className="owner-secure-label">OWNER ACCESS</span>
        </header>

        {message && <p className="store-message">{message}</p>}
        {error && <p className="store-error">{error}</p>}

        <section className="orders-panel">
          <div className="orders-heading">
            <div>
              <h2>{activeTab === 'receipts' ? 'Uploaded Receipts' : 'Paid Orders'}</h2>
              <p>
                {filteredOrders.length} visible ·{' '}
                {activeTab === 'receipts' ? receiptOrdersCount : paidOrdersCount} total
              </p>
            </div>

            <div className="orders-toolbar">
              <button
                className="orders-refresh-button"
                type="button"
                onClick={handleRefresh}
                disabled={saving}
              >
                ↻ Refresh
              </button>

              <button
                className="orders-clear-button"
                type="button"
                onClick={clearFilters}
              >
                Clear Filters
              </button>
            </div>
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

          <div className="orders-tabs" role="tablist" aria-label="Order payment lists">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'receipts'}
              className={`orders-tab ${activeTab === 'receipts' ? 'active' : ''}`}
              onClick={() => {
                setActiveTab('receipts')
                setSelectedIds([])
                setSelectedOrder(null)
                setReceiptUrl('')
                setReceiptOrderId('')
                setReceiptZoom(1)
                setMessage('')
                setError('')
              }}
            >
              Uploaded Receipts <span>{receiptOrdersCount}</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'paid'}
              className={`orders-tab ${activeTab === 'paid' ? 'active' : ''}`}
              onClick={() => {
                setActiveTab('paid')
                setSelectedIds([])
                setSelectedOrder(null)
                setReceiptUrl('')
                setReceiptOrderId('')
                setReceiptZoom(1)
                setMessage('')
                setError('')
              }}
            >
              Paid Orders <span>{paidOrdersCount}</span>
            </button>
          </div>

          <p className="orders-muted orders-tab-description">
            {activeTab === 'receipts'
              ? 'Showing only orders with an uploaded receipt awaiting payment verification.'
              : 'Showing only orders with verified, paid payments.'}
          </p>

          <div className="orders-delete-toolbar">
            <label className="orders-select-all">
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={toggleVisibleSelection}
                disabled={filteredOrders.length === 0}
              />
              Select visible orders
            </label>

            <span>{selectedIds.length} selected</span>

            <button
              type="button"
              className="orders-delete-selected"
              disabled={selectedIds.length === 0 || saving}
              onClick={() => setConfirmAction('delete-selected')}
            >
              Delete Selected
            </button>

            <button
              type="button"
              className="orders-delete-all"
              disabled={orders.length === 0 || saving}
              onClick={() => setConfirmAction('delete-all')}
            >
              Delete All
            </button>
          </div>

          {filteredOrders.length === 0 ? (
            <div className="store-empty">
              <h3>No orders found</h3>
              <p>
                {activeTab === 'receipts'
                  ? 'There are no uploaded receipts awaiting verification.'
                  : 'There are no paid orders matching your search.'}
              </p>
            </div>
          ) : (
            <div className="orders-table-wrap">
              <table className="orders-table">
                <thead>
                  <tr>
                    <th>Select</th>
                    <th>Order</th>
                    <th>Customer</th>
                    <th>Purchased items</th>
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
                      <td>
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(order.id)}
                          onChange={() => toggleOrderSelection(order.id)}
                          aria-label={`Select order ${order.order_number}`}
                        />
                      </td>
                      <td>#{order.order_number}</td>
                      <td className="orders-customer">
                        {order.customer_email}
                      </td>
                      <td>
                        <div className="orders-list-items">
                          {items.filter((item) => item.order_id === order.id).map((item) => (
                            <div className="orders-list-item" key={item.id}>
                              {item.product_id && productImages[item.product_id] ? (
                                <img src={productImages[item.product_id]} alt="" loading="lazy" />
                              ) : (
                                <span className="orders-list-item-placeholder" aria-hidden="true">✦</span>
                              )}
                              <span>
                                <strong>{item.product_name}</strong>
                                <small>{item.quantity} × {formatMoney(Number(item.unit_price), order.currency)}</small>
                              </span>
                            </div>
                          ))}
                        </div>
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
                            setReceiptUrl('')
                            setReceiptOrderId('')
                            setReceiptZoom(1)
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
                onClick={() => {
                  setSelectedOrder(null)
                  setReceiptUrl('')
                  setReceiptOrderId('')
                }}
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
              <div>
                <span>Receipt submitted</span>
                <strong>
                  {selectedOrder.payment_submitted_at
                    ? formatDate(selectedOrder.payment_submitted_at)
                    : 'Not submitted'}
                </strong>
              </div>
              <div>
                <span>Payment verified</span>
                <strong>
                  {selectedOrder.payment_verified_at
                    ? formatDate(selectedOrder.payment_verified_at)
                    : 'Not verified'}
                </strong>
              </div>
            </div>

            <h3 className="orders-subheading">Payment Receipt</h3>

            {!selectedOrder.payment_receipt_path ? (
              <p className="orders-muted">
                The customer has not submitted a payment receipt.
              </p>
            ) : (
              <div className="orders-payment-review">
                <div className="orders-receipt-heading">
                  <p>Uploaded payment receipt</p>
                  <button
                    type="button"
                    className="orders-view-button"
                    onClick={() => void handleViewReceipt()}
                    disabled={receiptLoading}
                  >
                    {receiptLoading ? 'Loading...' : 'Load Receipt Preview'}
                  </button>
                </div>

                {receiptUrl && receiptOrderId === selectedOrder.id && (
                  <div className="orders-receipt-viewer">
                    <div className="orders-zoom-controls">
                      <button
                        type="button"
                        onClick={() =>
                          setReceiptZoom((zoom) => Math.max(0.5, zoom - 0.25))
                        }
                        disabled={receiptZoom <= 0.5}
                      >
                        −
                      </button>

                      <span>{Math.round(receiptZoom * 100)}%</span>

                      <button
                        type="button"
                        onClick={() =>
                          setReceiptZoom((zoom) => Math.min(3, zoom + 0.25))
                        }
                        disabled={receiptZoom >= 3}
                      >
                        +
                      </button>

                      <button
                        type="button"
                        onClick={() => setReceiptZoom(1)}
                      >
                        Reset
                      </button>
                    </div>

                    <div className="orders-receipt-canvas">
                      <div
                        className="orders-receipt-scaled"
                        style={{ transform: `scale(${receiptZoom})` }}
                      >
                        {receiptIsPdf ? (
                          <iframe
                            src={receiptUrl}
                            title={`Payment receipt for order ${selectedOrder.order_number}`}
                            className="orders-receipt-pdf"
                          />
                        ) : (
                          <img
                            src={receiptUrl}
                            alt={`Payment receipt for order ${selectedOrder.order_number}`}
                            className="orders-receipt-image"
                          />
                        )}
                      </div>
                    </div>

                    <a
                      href={receiptUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="orders-receipt-link"
                    >
                      Open original receipt in a new tab
                    </a>
                  </div>
                )}

                {selectedOrder.payment_status !== 'paid' &&
                  selectedOrder.payment_status !== 'refunded' && (
                    <div className="orders-payment-actions">
                      <button
                        type="button"
                        className="orders-verify-button"
                        disabled={saving}
                        onClick={() => setConfirmAction('verify')}
                      >
                        VERIFY PAYMENT
                      </button>

                      <button
                        type="button"
                        className="orders-reject-button"
                        disabled={saving}
                        onClick={() => setConfirmAction('reject')}
                      >
                        REJECT RECEIPT
                      </button>
                    </div>
                  )}

                {selectedOrder.payment_status === 'paid' && (
                  <p className="orders-payment-confirmed">
                    Payment has been verified.
                  </p>
                )}
              </div>
            )}

            <h3 className="orders-subheading">Purchased Items</h3>

            {selectedItems.length === 0 ? (
              <p className="orders-muted">
                No item records found for this order.
              </p>
            ) : (
              <div className="orders-items">
                {selectedItems.map((item) => (
                  <div className="orders-item" key={item.id}>
                    {item.product_id && productImages[item.product_id] ? (
                      <img className="orders-item-image" src={productImages[item.product_id]} alt="" loading="lazy" />
                    ) : (
                      <div className="orders-item-image orders-item-image-placeholder" aria-hidden="true">✦</div>
                    )}
                    <div className="orders-item-info">
                      <strong>{item.product_name}</strong>
                      <span>
                        {item.quantity} ×{' '}
                        {formatMoney(
                          Number(item.unit_price),
                          selectedOrder.currency,
                        )}
                      </span>
                    </div>
                    <strong>
                      {formatMoney(
                        Number(item.line_total),
                        selectedOrder.currency,
                      )}
                    </strong>
                  </div>
                ))}
              </div>
            )}

            <div className="orders-totals">
              <div>
                <span>Subtotal</span>
                <strong>
                  {formatMoney(
                    Number(selectedOrder.subtotal),
                    selectedOrder.currency,
                  )}
                </strong>
              </div>
              <div className="orders-grand-total">
                <span>Total</span>
                <strong>
                  {formatMoney(
                    Number(selectedOrder.total),
                    selectedOrder.currency,
                  )}
                </strong>
              </div>
            </div>

            <div className="orders-fulfilment">
              <div>
                <h3>Fulfilment Status</h3>
                <p>Payment must be verified before processing.</p>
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
                  const blocked =
                    (status === 'processing' || status === 'completed') &&
                    selectedOrder.payment_status !== 'paid'

                  return (
                    <option key={status} value={status} disabled={blocked}>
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
                has been verified.
              </p>
            )}
          </section>
        )}
      </section>

      {confirmAction && (
        <div
          className="orders-modal-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              setConfirmAction(null)
            }
          }}
        >
          <section
            className="orders-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="orders-confirm-title"
          >
            <h2 id="orders-confirm-title">
              {confirmAction === 'verify' && 'Verify Payment'}
              {confirmAction === 'reject' && 'Reject Receipt'}
              {confirmAction === 'delete-selected' && 'Delete Selected Orders'}
              {confirmAction === 'delete-all' && 'Delete ALL Orders'}
            </h2>

            {confirmAction === 'verify' && (
              <p>
                Confirm that you checked the receipt and received payment for
                order #{selectedOrder?.order_number}.
              </p>
            )}

            {confirmAction === 'reject' && (
              <p>
                Reject the submitted receipt for order #{selectedOrder?.order_number}?
                The payment will be marked as failed.
              </p>
            )}

            {confirmAction === 'delete-selected' && (
              <p>
                Permanently delete {selectedIds.length} selected order(s)?
                Their order items will also be deleted. This cannot be undone.
              </p>
            )}

            {confirmAction === 'delete-all' && (
              <p className="orders-danger-message">
                WARNING: This will permanently delete ALL {orders.length} orders,
                including paid and completed orders, and their associated items.
                This action cannot be undone.
              </p>
            )}

            <div className="orders-modal-actions">
              <button
                type="button"
                className="orders-modal-cancel"
                disabled={saving}
                onClick={() => setConfirmAction(null)}
              >
                Cancel
              </button>

              <button
                type="button"
                className="orders-modal-confirm"
                disabled={saving}
                onClick={() => void executeConfirmedAction()}
              >
                {saving
                  ? 'PLEASE WAIT...'
                  : confirmAction === 'verify'
                    ? 'VERIFY PAYMENT'
                    : confirmAction === 'reject'
                      ? 'REJECT RECEIPT'
                      : confirmAction === 'delete-all'
                        ? 'YES, DELETE ALL'
                        : 'CONFIRM DELETE'}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  )
}
