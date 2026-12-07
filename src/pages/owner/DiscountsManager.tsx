
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import './Owner.css'

type Currency = 'LKR' | 'USD' | 'EUR' | 'GBP' | 'INR' | 'AUD' | 'CAD'
type DiscountType = 'percentage' | 'fixed'

type Product = {
  id: string
  name: string
  is_published: boolean
}

type ProductDiscount = {
  id: string
  product_id: string
  currency: Currency
  discount_type: DiscountType
  discount_value: number
  starts_at: string | null
  ends_at: string | null
  is_active: boolean
}

type Coupon = {
  id: string
  code: string
  discount_type: DiscountType
  discount_value: number
  starts_at: string | null
  ends_at: string | null
  is_active: boolean
  usage_limit: number | null
  usage_count: number
  minimum_subtotal: number
}

type ProductDiscountForm = {
  product_id: string
  currency: Currency
  discount_type: DiscountType
  discount_value: string
  starts_at: string
  ends_at: string
  is_active: boolean
}

type CouponForm = {
  code: string
  discount_type: DiscountType
  discount_value: string
  starts_at: string
  ends_at: string
  usage_limit: string
  minimum_subtotal: string
  is_active: boolean
  currency_values: Record<Currency, string>
  product_ids: string[]
}

const CURRENCIES: Currency[] = [
  'LKR', 'USD', 'EUR', 'GBP', 'INR', 'AUD', 'CAD',
]

const emptyCurrencyValues = (): Record<Currency, string> => ({
  LKR: '',
  USD: '',
  EUR: '',
  GBP: '',
  INR: '',
  AUD: '',
  CAD: '',
})

const emptyProductDiscount = (): ProductDiscountForm => ({
  product_id: '',
  currency: 'LKR',
  discount_type: 'percentage',
  discount_value: '',
  starts_at: '',
  ends_at: '',
  is_active: true,
})

const emptyCoupon = (): CouponForm => ({
  code: '',
  discount_type: 'percentage',
  discount_value: '',
  starts_at: '',
  ends_at: '',
  usage_limit: '',
  minimum_subtotal: '',
  is_active: true,
  currency_values: emptyCurrencyValues(),
  product_ids: [],
})

function toDateInput(value: string | null) {
  if (!value) return ''
  const date = new Date(value)
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 16)
}

function toIso(value: string) {
  return value ? new Date(value).toISOString() : null
}

function formatDate(value: string | null) {
  if (!value) return 'No date limit'
  return new Date(value).toLocaleString()
}

export default function DiscountsManager() {
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [email, setEmail] = useState('')
  const [products, setProducts] = useState<Product[]>([])
  const [productDiscounts, setProductDiscounts] = useState<ProductDiscount[]>([])
  const [coupons, setCoupons] = useState<Coupon[]>([])
  const [couponCurrencyValues, setCouponCurrencyValues] = useState<
    Record<string, Partial<Record<Currency, number>>>
  >({})
  const [couponProductIds, setCouponProductIds] = useState<
    Record<string, string[]>
  >({})
  const [productForm, setProductForm] = useState<ProductDiscountForm>(
    emptyProductDiscount(),
  )
  const [couponForm, setCouponForm] = useState<CouponForm>(emptyCoupon())
  const [editingDiscountId, setEditingDiscountId] = useState<string | null>(null)
  const [editingCouponId, setEditingCouponId] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'products' | 'coupons'>('products')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [deletingId, setDeletingId] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    const [
      productsResult,
      discountsResult,
      couponsResult,
      valuesResult,
      restrictionsResult,
    ] = await Promise.all([
      supabase
        .from('store_products')
        .select('id, name, is_published')
        .order('name'),
      supabase
        .from('store_product_discounts')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase
        .from('store_coupons')
        .select('*')
        .order('created_at', { ascending: false }),
      supabase
        .from('store_coupon_currency_values')
        .select('coupon_id, currency, amount'),
      supabase
        .from('store_coupon_products')
        .select('coupon_id, product_id'),
    ])

    if (productsResult.error) throw productsResult.error
    if (discountsResult.error) throw discountsResult.error
    if (couponsResult.error) throw couponsResult.error
    if (valuesResult.error) throw valuesResult.error
    if (restrictionsResult.error) throw restrictionsResult.error

    setProducts((productsResult.data ?? []) as Product[])
    setProductDiscounts((discountsResult.data ?? []) as ProductDiscount[])
    setCoupons((couponsResult.data ?? []) as Coupon[])

    const values: Record<string, Partial<Record<Currency, number>>> = {}
    for (const row of valuesResult.data ?? []) {
      const item = row as {
        coupon_id: string
        currency: Currency
        amount: number
      }
      values[item.coupon_id] = values[item.coupon_id] ?? {}
      values[item.coupon_id][item.currency] = Number(item.amount)
    }
    setCouponCurrencyValues(values)

    const restrictions: Record<string, string[]> = {}
    for (const row of restrictionsResult.data ?? []) {
      const item = row as { coupon_id: string; product_id: string }
      restrictions[item.coupon_id] = restrictions[item.coupon_id] ?? []
      restrictions[item.coupon_id].push(item.product_id)
    }
    setCouponProductIds(restrictions)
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
        await loadData()
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Could not load discounts.')
        }
      }

      if (active) setLoading(false)
    }

    checkOwnerAccess()

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(event => {
      if (event === 'SIGNED_OUT' && active) {
        navigate('/owner', { replace: true })
      }
    })

    return () => {
      active = false
      subscription.unsubscribe()
    }
  }, [navigate, loadData])

  function resetProductForm() {
    setProductForm(emptyProductDiscount())
    setEditingDiscountId(null)
  }

  function resetCouponForm() {
    setCouponForm(emptyCoupon())
    setEditingCouponId(null)
  }

  function editProductDiscount(item: ProductDiscount) {
    setProductForm({
      product_id: item.product_id,
      currency: item.currency,
      discount_type: item.discount_type,
      discount_value: String(item.discount_value),
      starts_at: toDateInput(item.starts_at),
      ends_at: toDateInput(item.ends_at),
      is_active: item.is_active,
    })
    setEditingDiscountId(item.id)
    setActiveTab('products')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function editCoupon(item: Coupon) {
    const values = emptyCurrencyValues()
    const savedValues = couponCurrencyValues[item.id] ?? {}

    for (const currency of CURRENCIES) {
      const value = savedValues[currency]
      if (value !== undefined) values[currency] = String(value)
    }

    setCouponForm({
      code: item.code,
      discount_type: item.discount_type,
      discount_value: String(item.discount_value),
      starts_at: toDateInput(item.starts_at),
      ends_at: toDateInput(item.ends_at),
      usage_limit: item.usage_limit === null ? '' : String(item.usage_limit),
      minimum_subtotal: String(item.minimum_subtotal ?? 0),
      is_active: item.is_active,
      currency_values: values,
      product_ids: couponProductIds[item.id] ?? [],
    })

    setEditingCouponId(item.id)
    setActiveTab('coupons')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function saveProductDiscount(
    event: React.FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault()
    setError('')
    setMessage('')

    const value = Number(productForm.discount_value)
    if (!productForm.product_id) {
      setError('Choose a product.')
      return
    }
    if (!Number.isFinite(value) || value <= 0) {
      setError('Enter a discount greater than zero.')
      return
    }
    if (productForm.discount_type === 'percentage' && value > 100) {
      setError('Percentage discounts cannot exceed 100%.')
      return
    }
    if (
      productForm.starts_at &&
      productForm.ends_at &&
      new Date(productForm.ends_at) <= new Date(productForm.starts_at)
    ) {
      setError('The end date must be later than the start date.')
      return
    }

    setSaving(true)

    try {
      const payload = {
        product_id: productForm.product_id,
        currency: productForm.currency,
        discount_type: productForm.discount_type,
        discount_value: value,
        starts_at: toIso(productForm.starts_at),
        ends_at: toIso(productForm.ends_at),
        is_active: productForm.is_active,
      }

      const result = editingDiscountId
        ? await supabase
            .from('store_product_discounts')
            .update(payload)
            .eq('id', editingDiscountId)
        : await supabase
            .from('store_product_discounts')
            .upsert(payload, { onConflict: 'product_id,currency' })

      if (result.error) throw result.error

      resetProductForm()
      await loadData()
      setMessage('Product discount saved successfully.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save product discount.')
    } finally {
      setSaving(false)
    }
  }

  async function saveCoupon(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setMessage('')

    const code = couponForm.code.trim().toUpperCase()
    const value = Number(couponForm.discount_value)
    const minimum = couponForm.minimum_subtotal.trim()
      ? Number(couponForm.minimum_subtotal)
      : 0
    const limit = couponForm.usage_limit.trim()
      ? Number(couponForm.usage_limit)
      : null

    if (!/^[A-Z0-9_-]{3,40}$/.test(code)) {
      setError('Coupon code must be 3–40 characters and use only letters, numbers, _ or -.')
      return
    }

    if (couponForm.discount_type === 'percentage') {
      if (!Number.isFinite(value) || value <= 0 || value > 100) {
        setError('Enter a percentage between 0 and 100.')
        return
      }
    } else {
      const hasCurrencyValue = CURRENCIES.some(currency => {
        const amount = Number(couponForm.currency_values[currency])
        return couponForm.currency_values[currency].trim() !== '' &&
          Number.isFinite(amount) && amount > 0
      })

      if (!hasCurrencyValue) {
        setError('Enter at least one fixed coupon amount with a currency.')
        return
      }
    }

    if (!Number.isFinite(minimum) || minimum < 0) {
      setError('Enter a valid minimum purchase amount.')
      return
    }

    if (limit !== null && (!Number.isInteger(limit) || limit < 1)) {
      setError('Usage limit must be a whole number greater than zero.')
      return
    }

    if (
      couponForm.starts_at &&
      couponForm.ends_at &&
      new Date(couponForm.ends_at) <= new Date(couponForm.starts_at)
    ) {
      setError('The end date must be later than the start date.')
      return
    }

    setSaving(true)

    try {
      const payload = {
        code,
        discount_type: couponForm.discount_type,
        // Fixed coupon amounts are stored per currency in the currency-values table.
        discount_value: couponForm.discount_type === 'percentage' ? value : 0,
        starts_at: toIso(couponForm.starts_at),
        ends_at: toIso(couponForm.ends_at),
        usage_limit: limit,
        minimum_subtotal: minimum,
        is_active: couponForm.is_active,
      }

      let couponId = editingCouponId

      if (editingCouponId) {
        const { error: updateError } = await supabase
          .from('store_coupons')
          .update(payload)
          .eq('id', editingCouponId)
        if (updateError) throw updateError
      } else {
        const { data, error: insertError } = await supabase
          .from('store_coupons')
          .insert(payload)
          .select('id')
          .single()
        if (insertError) throw insertError
        couponId = data.id
      }

      if (!couponId) throw new Error('Could not identify the saved coupon.')

      if (couponForm.discount_type === 'fixed') {
        const currencyRows = CURRENCIES
          .filter(currency => couponForm.currency_values[currency].trim() !== '')
          .map(currency => ({
            coupon_id: couponId,
            currency,
            amount: Number(couponForm.currency_values[currency]),
          }))

        if (currencyRows.some(row => !Number.isFinite(row.amount) || row.amount <= 0)) {
          throw new Error('Every fixed coupon amount must be greater than zero.')
        }

        const { error: deleteValuesError } = await supabase
          .from('store_coupon_currency_values')
          .delete()
          .eq('coupon_id', couponId)
        if (deleteValuesError) throw deleteValuesError

        if (currencyRows.length > 0) {
          const { error: valuesError } = await supabase
            .from('store_coupon_currency_values')
            .insert(currencyRows)
          if (valuesError) throw valuesError
        }
      } else {
        const { error: deleteValuesError } = await supabase
          .from('store_coupon_currency_values')
          .delete()
          .eq('coupon_id', couponId)
        if (deleteValuesError) throw deleteValuesError
      }

      const { error: deleteRestrictionsError } = await supabase
        .from('store_coupon_products')
        .delete()
        .eq('coupon_id', couponId)
      if (deleteRestrictionsError) throw deleteRestrictionsError

      if (couponForm.product_ids.length > 0) {
        const restrictionRows = couponForm.product_ids.map(productId => ({
          coupon_id: couponId,
          product_id: productId,
        }))

        const { error: restrictionsError } = await supabase
          .from('store_coupon_products')
          .insert(restrictionRows)
        if (restrictionsError) throw restrictionsError
      }

      resetCouponForm()
      await loadData()
      setMessage('Coupon saved successfully.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save coupon.')
    } finally {
      setSaving(false)
    }
  }

  async function toggleProductDiscount(item: ProductDiscount) {
    setError('')
    setMessage('')
    const { error: updateError } = await supabase
      .from('store_product_discounts')
      .update({ is_active: !item.is_active })
      .eq('id', item.id)

    if (updateError) {
      setError(updateError.message)
      return
    }

    await loadData()
    setMessage(`Product discount ${item.is_active ? 'deactivated' : 'activated'}.`)
  }

  async function toggleCoupon(item: Coupon) {
    setError('')
    setMessage('')
    const { error: updateError } = await supabase
      .from('store_coupons')
      .update({ is_active: !item.is_active })
      .eq('id', item.id)

    if (updateError) {
      setError(updateError.message)
      return
    }

    await loadData()
    setMessage(`Coupon ${item.is_active ? 'deactivated' : 'activated'}.`)
  }

  async function deleteProductDiscount(item: ProductDiscount) {
    if (!window.confirm('Delete this product discount permanently?')) return
    setDeletingId(item.id)
    setError('')
    const { error: deleteError } = await supabase
      .from('store_product_discounts')
      .delete()
      .eq('id', item.id)

    if (deleteError) setError(deleteError.message)
    else {
      await loadData()
      setMessage('Product discount deleted.')
    }
    setDeletingId(null)
  }

  async function deleteCoupon(item: Coupon) {
    if (!window.confirm(`Delete coupon "${item.code}" permanently?`)) return
    setDeletingId(item.id)
    setError('')

    const { error: deleteError } = await supabase
      .from('store_coupons')
      .delete()
      .eq('id', item.id)

    if (deleteError) setError(deleteError.message)
    else {
      if (editingCouponId === item.id) resetCouponForm()
      await loadData()
      setMessage(`Coupon "${item.code}" deleted.`)
    }

    setDeletingId(null)
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    navigate('/owner', { replace: true })
  }

  function productName(productId: string) {
    return products.find(product => product.id === productId)?.name ?? 'Unknown product'
  }

  function formatDiscount(type: DiscountType, value: number, currency?: Currency) {
    if (type === 'percentage') return `${value}%`
    return `${currency ?? ''} ${value.toLocaleString()}`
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
          <Link className="owner-nav-link" to="/owner/dashboard">Overview</Link>
          <Link className="owner-nav-link" to="/owner/store">Store</Link>
          <Link className="owner-nav-link active" to="/owner/discounts">Discounts</Link>
          <Link className="owner-nav-link" to="/owner/orders">Orders</Link>
          <Link className="owner-nav-link" to="/owner/announcements">Announcements</Link>
          <Link className="owner-nav-link" to="/owner/bank-accounts">Bank Accounts</Link>
        </nav>

        <div className="owner-sidebar-bottom">
          <span>{email}</span>
          <button type="button" onClick={handleLogout}>SIGN OUT</button>
          <a href="/">← Public website</a>
        </div>
      </aside>

      <section className="owner-dashboard-content discounts-page">
        <header className="owner-dashboard-header">
          <div>
            <p className="owner-dashboard-eyebrow">AZUREX CONTROL CENTER</p>
            <h1>Discounts Manager</h1>
            <p>Manage automatic product discounts and store coupon codes.</p>
          </div>
          <span className="owner-secure-label">OWNER ACCESS</span>
        </header>

        {message && <p className="store-message">{message}</p>}
        {error && <p className="store-error">{error}</p>}

        <div className="discounts-tabs">
          <button
            type="button"
            className={activeTab === 'products' ? 'discounts-tab active' : 'discounts-tab'}
            onClick={() => setActiveTab('products')}
          >
            PRODUCT DISCOUNTS
          </button>
          <button
            type="button"
            className={activeTab === 'coupons' ? 'discounts-tab active' : 'discounts-tab'}
            onClick={() => setActiveTab('coupons')}
          >
            COUPON CODES
          </button>
        </div>

        {activeTab === 'products' && (
          <>
            <section className="discounts-form-card">
              <div className="discounts-section-heading">
                <div>
                  <h2>{editingDiscountId ? 'Edit Product Discount' : 'Create Product Discount'}</h2>
                  <p>Set a discount for one product and one currency.</p>
                </div>
                {editingDiscountId && (
                  <button type="button" className="discounts-secondary-button" onClick={resetProductForm}>
                    CANCEL EDIT
                  </button>
                )}
              </div>

              <form className="discounts-form" onSubmit={saveProductDiscount}>
                <label>
                  Product
                  <select
                    value={productForm.product_id}
                    onChange={event => setProductForm(current => ({ ...current, product_id: event.target.value }))}
                    required
                  >
                    <option value="">Choose a product</option>
                    {products.map(product => (
                      <option key={product.id} value={product.id}>
                        {product.name}{product.is_published ? '' : ' (Draft)'}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  Currency
                  <select
                    value={productForm.currency}
                    onChange={event => setProductForm(current => ({ ...current, currency: event.target.value as Currency }))}
                  >
                    {CURRENCIES.map(currency => <option key={currency}>{currency}</option>)}
                  </select>
                </label>

                <label>
                  Discount Type
                  <select
                    value={productForm.discount_type}
                    onChange={event => setProductForm(current => ({ ...current, discount_type: event.target.value as DiscountType }))}
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed amount</option>
                  </select>
                </label>

                <label>
                  Discount Value
                  <input
                    type="number"
                    min="0.01"
                    max={productForm.discount_type === 'percentage' ? '100' : undefined}
                    step="0.01"
                    value={productForm.discount_value}
                    onChange={event => setProductForm(current => ({ ...current, discount_value: event.target.value }))}
                    placeholder={productForm.discount_type === 'percentage' ? '10' : '100'}
                    required
                  />
                </label>

                <label>
                  Start Date (optional)
                  <input
                    type="datetime-local"
                    value={productForm.starts_at}
                    onChange={event => setProductForm(current => ({ ...current, starts_at: event.target.value }))}
                  />
                </label>

                <label>
                  End Date (optional)
                  <input
                    type="datetime-local"
                    value={productForm.ends_at}
                    onChange={event => setProductForm(current => ({ ...current, ends_at: event.target.value }))}
                  />
                </label>

                <label className="discounts-checkbox">
                  <input
                    type="checkbox"
                    checked={productForm.is_active}
                    onChange={event => setProductForm(current => ({ ...current, is_active: event.target.checked }))}
                  />
                  Discount active
                </label>

                <div className="discounts-form-actions">
                  <button type="submit" disabled={saving}>
                    {saving ? 'SAVING...' : editingDiscountId ? 'SAVE CHANGES' : 'CREATE DISCOUNT'}
                  </button>
                </div>
              </form>
            </section>

            <section className="discounts-list-section">
              <div className="discounts-section-heading">
                <div>
                  <h2>Product Discounts</h2>
                  <p>{productDiscounts.length} discount rule(s) configured.</p>
                </div>
              </div>

              {productDiscounts.length === 0 ? (
                <p className="store-empty">No product discounts created yet.</p>
              ) : (
                <div className="discounts-list">
                  {productDiscounts.map(item => (
                    <article className="discounts-item" key={item.id}>
                      <div className="discounts-item-main">
                        <div>
                          <h3>{productName(item.product_id)}</h3>
                          <strong>{formatDiscount(item.discount_type, item.discount_value, item.currency)} off</strong>
                          <small>{item.currency} · {formatDate(item.starts_at)} – {formatDate(item.ends_at)}</small>
                        </div>
                        <span className={item.is_active ? 'discounts-status active' : 'discounts-status inactive'}>
                          {item.is_active ? 'ACTIVE' : 'INACTIVE'}
                        </span>
                      </div>
                      <div className="discounts-item-actions">
                        <button type="button" onClick={() => editProductDiscount(item)}>EDIT</button>
                        <button type="button" onClick={() => toggleProductDiscount(item)}>
                          {item.is_active ? 'DEACTIVATE' : 'ACTIVATE'}
                        </button>
                        <button type="button" className="danger" disabled={deletingId === item.id} onClick={() => deleteProductDiscount(item)}>
                          {deletingId === item.id ? 'DELETING...' : 'DELETE'}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {activeTab === 'coupons' && (
          <>
            <section className="discounts-form-card">
              <div className="discounts-section-heading">
                <div>
                  <h2>{editingCouponId ? 'Edit Coupon' : 'Create Coupon Code'}</h2>
                  <p>Configure coupon value, validity, limits and eligible products.</p>
                </div>
                {editingCouponId && (
                  <button type="button" className="discounts-secondary-button" onClick={resetCouponForm}>
                    CANCEL EDIT
                  </button>
                )}
              </div>

              <form className="discounts-form" onSubmit={saveCoupon}>
                <label>
                  Coupon Code
                  <input
                    value={couponForm.code}
                    onChange={event => setCouponForm(current => ({ ...current, code: event.target.value.toUpperCase().replace(/\s/g, '') }))}
                    placeholder="WELCOME10"
                    maxLength={40}
                    required
                  />
                </label>

                <label>
                  Discount Type
                  <select
                    value={couponForm.discount_type}
                    onChange={event => setCouponForm(current => ({ ...current, discount_type: event.target.value as DiscountType }))}
                  >
                    <option value="percentage">Percentage (%)</option>
                    <option value="fixed">Fixed amount by currency</option>
                  </select>
                </label>

                {couponForm.discount_type === 'percentage' ? (
                  <label>
                    Percentage
                    <input
                      type="number"
                      min="0.01"
                      max="100"
                      step="0.01"
                      value={couponForm.discount_value}
                      onChange={event => setCouponForm(current => ({ ...current, discount_value: event.target.value }))}
                      placeholder="10"
                      required
                    />
                  </label>
                ) : (
                  <div className="discounts-currency-values">
                    <strong>Fixed coupon amount by currency</strong>
                    <div className="discounts-currency-grid">
                      {CURRENCIES.map(currency => (
                        <label key={currency}>
                          {currency}
                          <input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={couponForm.currency_values[currency]}
                            onChange={event => setCouponForm(current => ({
                              ...current,
                              currency_values: {
                                ...current.currency_values,
                                [currency]: event.target.value,
                              },
                            }))}
                            placeholder="0.00"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                <label>
                  Minimum Purchase (optional)
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={couponForm.minimum_subtotal}
                    onChange={event => setCouponForm(current => ({ ...current, minimum_subtotal: event.target.value }))}
                    placeholder="0"
                  />
                </label>

                <label>
                  Usage Limit (optional)
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={couponForm.usage_limit}
                    onChange={event => setCouponForm(current => ({ ...current, usage_limit: event.target.value }))}
                    placeholder="Unlimited"
                  />
                </label>

                <label>
                  Start Date (optional)
                  <input
                    type="datetime-local"
                    value={couponForm.starts_at}
                    onChange={event => setCouponForm(current => ({ ...current, starts_at: event.target.value }))}
                  />
                </label>

                <label>
                  Expiry Date (optional)
                  <input
                    type="datetime-local"
                    value={couponForm.ends_at}
                    onChange={event => setCouponForm(current => ({ ...current, ends_at: event.target.value }))}
                  />
                </label>

                <label className="discounts-checkbox">
                  <input
                    type="checkbox"
                    checked={couponForm.is_active}
                    onChange={event => setCouponForm(current => ({ ...current, is_active: event.target.checked }))}
                  />
                  Coupon active
                </label>

                <div className="discounts-product-restrictions">
                  <strong>Eligible Products</strong>
                  <p>Leave everything unchecked to allow this coupon on all products.</p>
                  <div className="discounts-product-options">
                    {products.map(product => (
                      <label key={product.id}>
                        <input
                          type="checkbox"
                          checked={couponForm.product_ids.includes(product.id)}
                          onChange={event => setCouponForm(current => ({
                            ...current,
                            product_ids: event.target.checked
                              ? [...current.product_ids, product.id]
                              : current.product_ids.filter(id => id !== product.id),
                          }))}
                        />
                        {product.name}
                      </label>
                    ))}
                  </div>
                </div>

                <div className="discounts-form-actions">
                  <button type="submit" disabled={saving}>
                    {saving ? 'SAVING...' : editingCouponId ? 'SAVE COUPON' : 'CREATE COUPON'}
                  </button>
                </div>
              </form>
            </section>

            <section className="discounts-list-section">
              <div className="discounts-section-heading">
                <div>
                  <h2>Coupon Codes</h2>
                  <p>{coupons.length} coupon(s) configured.</p>
                </div>
              </div>

              {coupons.length === 0 ? (
                <p className="store-empty">No coupon codes created yet.</p>
              ) : (
                <div className="discounts-list">
                  {coupons.map(item => {
                    const fixedValues = couponCurrencyValues[item.id] ?? {}
                    const restrictedIds = couponProductIds[item.id] ?? []

                    return (
                      <article className="discounts-item" key={item.id}>
                        <div className="discounts-item-main">
                          <div>
                            <h3>{item.code}</h3>
                            <strong>
                              {item.discount_type === 'percentage'
                                ? `${item.discount_value}% off`
                                : CURRENCIES
                                    .filter(currency => fixedValues[currency] !== undefined)
                                    .map(currency => `${currency} ${fixedValues[currency]}`)
                                    .join(' · ') || 'Fixed amount not configured'}
                            </strong>
                            <small>
                              Used {item.usage_count} time(s)
                              {item.usage_limit === null ? ' · No usage limit' : ` / ${item.usage_limit}`}
                            </small>
                            <small>
                              Minimum purchase: {Number(item.minimum_subtotal ?? 0).toLocaleString()}
                            </small>
                            <small>{formatDate(item.starts_at)} – {formatDate(item.ends_at)}</small>
                            <small>
                              {restrictedIds.length === 0
                                ? 'Available for all products'
                                : `Restricted to ${restrictedIds.length} product(s)`}
                            </small>
                          </div>
                          <span className={item.is_active ? 'discounts-status active' : 'discounts-status inactive'}>
                            {item.is_active ? 'ACTIVE' : 'INACTIVE'}
                          </span>
                        </div>
                        <div className="discounts-item-actions">
                          <button type="button" onClick={() => editCoupon(item)}>EDIT</button>
                          <button type="button" onClick={() => toggleCoupon(item)}>
                            {item.is_active ? 'DEACTIVATE' : 'ACTIVATE'}
                          </button>
                          <button type="button" className="danger" disabled={deletingId === item.id} onClick={() => deleteCoupon(item)}>
                            {deletingId === item.id ? 'DELETING...' : 'DELETE'}
                          </button>
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </section>
    </main>
  )
}
