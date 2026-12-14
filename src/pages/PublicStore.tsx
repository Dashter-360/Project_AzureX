import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import RichContent from '../components/RichContent'
import './PublicStore.css'

type StorePrice = {
  id: string
  currency: string
  amount: number
}

type ProductDiscount = {
  id: string
  product_id: string
  currency: string
  discount_type: 'percentage' | 'fixed'
  discount_value: number
  starts_at: string | null
  ends_at: string | null
  is_active: boolean
}

type StoreProduct = {
  id: string
  name: string
  slug: string
  description: string | null
  category: string | null
  image_url: string | null
  stock_quantity: number | null
  is_unlimited_stock: boolean
  prices: StorePrice[]
}

type StoreCategory = {
  id: string
  name: string
  parent_id: string | null
  sort_order: number
}

type CartItem = {
  product: StoreProduct
  quantity: number
}

type BankAccount = {
  id: string
  bank_name: string
  account_name: string
  account_number: string
  branch: string | null
  currency: string
  logo_url: string | null
  is_active: boolean
  sort_order: number
}

type CreatedOrder = {
  order_id: string
  order_number: number
  currency: string
  subtotal: number
  automatic_discount: number
  coupon_code: string | null
  coupon_discount: number
  discount_total: number
  total: number
  payment_status: string
}

const CURRENCIES = ['LKR', 'USD', 'EUR', 'GBP', 'INR', 'AUD', 'CAD']

export default function PublicStore() {
  const location = useLocation()
  const isCartPage = location.pathname === '/cart'

  const [products, setProducts] = useState<StoreProduct[]>([])
  const [categories, setCategories] = useState<StoreCategory[]>([])
  const [discounts, setDiscounts] = useState<ProductDiscount[]>([])

  const [selectedParentId, setSelectedParentId] = useState('ALL')
  const [selectedChildId, setSelectedChildId] = useState('ALL')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const savedCart = localStorage.getItem('azurex-store-cart-v1')
      return savedCart ? JSON.parse(savedCart) as CartItem[] : []
    } catch {
      return []
    }
  })

  const [currency, setCurrency] = useState('LKR')
    useEffect(() => {
    localStorage.setItem(
      'azurex-store-cart-v1',
      JSON.stringify(cart),
    )
  }, [cart])
  const [cartNotice, setCartNotice] = useState('')
    useEffect(() => {
    if (!cartNotice) return

    const timeout = window.setTimeout(() => {
      setCartNotice('')
    }, 2600)

    return () => window.clearTimeout(timeout)
  }, [cartNotice])
  const [couponCode, setCouponCode] = useState('')

  const [checkoutLoading, setCheckoutLoading] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')

  const [order, setOrder] = useState<CreatedOrder | null>(null)
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([])
  const [receipt, setReceipt] = useState<File | null>(null)
  const [receiptLoading, setReceiptLoading] = useState(false)
  const [receiptMessage, setReceiptMessage] = useState('')

  const loadProducts = useCallback(async () => {
    setLoading(true)
    setError('')

    const [
      productsResult,
      categoriesResult,
      discountsResult,
    ] = await Promise.all([
      supabase
        .from('store_products')
        .select('id, name, slug, description, category, image_url, stock_quantity, is_unlimited_stock')
        .eq('is_published', true)
        .order('created_at', { ascending: false }),

      supabase
        .from('store_categories')
        .select('id, name, parent_id, sort_order')
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true }),

      supabase
        .from('store_product_discounts')
        .select('id, product_id, currency, discount_type, discount_value, starts_at, ends_at, is_active')
        .eq('is_active', true),
    ])

    if (productsResult.error) {
      setError('Unable to load the store right now. Please try again later.')
      setProducts([])
      setLoading(false)
      return
    }

    if (categoriesResult.error) {
      setError('Unable to load store categories. Please try again later.')
      setProducts([])
      setCategories([])
      setLoading(false)
      return
    }

    const loadedProducts = productsResult.data ?? []
    const loadedCategories = (categoriesResult.data ?? []) as StoreCategory[]

    if (discountsResult.error) {
      setError('Unable to load product discounts right now.')
      setProducts([])
      setCategories(loadedCategories)
      setDiscounts([])
      setLoading(false)
      return
    }

    setDiscounts(
      (discountsResult.data ?? []).map((discount) => ({
        ...discount,
        discount_value: Number(discount.discount_value),
      })) as ProductDiscount[],
    )

    const productIds = loadedProducts.map((product) => product.id)

    let prices: (StorePrice & { product_id: string })[] = []

    if (productIds.length > 0) {
      const { data, error: priceError } = await supabase
        .from('store_prices')
        .select('id, product_id, currency, amount')
        .in('product_id', productIds)

      if (priceError) {
        setError('Unable to load product prices right now.')
        setProducts([])
        setCategories(loadedCategories)
        setLoading(false)
        return
      }

      prices = (data ?? []).map((price) => ({
        id: price.id,
        product_id: price.product_id,
        currency: price.currency,
        amount: Number(price.amount),
      }))
    }

    setProducts(
      loadedProducts.map((product) => ({
        ...product,
        prices: prices
          .filter((price) => price.product_id === product.id)
          .map(({ id, currency, amount }) => ({
            id,
            currency,
            amount,
          })),
      })),
    )

    setCategories(loadedCategories)
    setLoading(false)
  }, [])

  // Refresh saved cart product snapshots with the latest published prices.
  // This ensures changing the single cart currency selector can use newly saved
  // currency prices even when the item was added to the cart earlier.
  useEffect(() => {
    if (products.length === 0 || cart.length === 0) return

    setCart((currentCart) =>
      currentCart.map((item) => {
        const latestProduct = products.find(
          (product) => product.id === item.product.id,
        )

        return latestProduct
          ? { ...item, product: latestProduct }
          : item
      }),
    )
  }, [products])

  useEffect(() => {
    void loadProducts()

    const channel = supabase
      .channel('public-store-hierarchical-catalogue')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'store_products' },
        () => void loadProducts(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'store_prices' },
        () => void loadProducts(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'store_categories' },
        () => void loadProducts(),
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'store_product_discounts' },
        () => void loadProducts(),
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [loadProducts])

  // Scroll to the requested cart section after the cart route has rendered.
  useEffect(() => {
    if (!isCartPage || location.hash !== '#store-cart' || order) return

    requestAnimationFrame(() => {
      document.getElementById('store-cart')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
    })
  }, [isCartPage, location.hash, location.pathname, order])

  // The Community section links directly to the highlighted membership showcase.
  useEffect(() => {
    if (location.hash !== '#memberships' || loading || categories.length === 0) return

    requestAnimationFrame(() => {
      document.getElementById('memberships')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      })
    })
  }, [location.hash, loading, categories])

  const membershipProducts = useMemo(
    () =>
      products.filter((product) => {
        const category = product.category?.trim().toLowerCase() ?? ''
        return category === 'memberships' || category.startsWith('memberships > ')
      }),
    [products],
  )

  const hasMembershipCategory = categories.some(
    (category) => !category.parent_id && category.name.trim().toLowerCase() === 'memberships',
  )

  const regularProducts = useMemo(
    () => products.filter((product) => !membershipProducts.some((item) => item.id === product.id)),
    [products, membershipProducts],
  )

  const mainCategories = useMemo(
    () =>
      categories.filter(
        (category) =>
          !category.parent_id && category.name.trim().toLowerCase() !== 'memberships',
      ),
    [categories],
  )

  const selectedParent = mainCategories.find(
    (category) => category.id === selectedParentId,
  )

  const subcategories = useMemo(
    () => categories.filter((category) => category.parent_id === selectedParentId),
    [categories, selectedParentId],
  )

  const visibleProducts = useMemo(() => {
    if (selectedParentId === 'ALL') return regularProducts
    if (!selectedParent) return regularProducts

    if (selectedChildId !== 'ALL') {
      const child = categories.find(
        (category) => category.id === selectedChildId,
      )

      if (!child) return []

      return regularProducts.filter(
        (product) =>
          product.category === `${selectedParent.name} > ${child.name}`,
      )
    }

    return regularProducts.filter(
      (product) =>
        product.category === selectedParent.name ||
        product.category?.startsWith(`${selectedParent.name} > `),
    )
  }, [
    regularProducts,
    categories,
    selectedParentId,
    selectedChildId,
    selectedParent,
  ])

  // Always resolve cart items against the latest products loaded from Supabase.
  // The localStorage cart is only a saved selection; its embedded price data can be stale.
  function getCurrentCartProduct(item: CartItem): StoreProduct {
    return products.find((product) => product.id === item.product.id) ?? item.product
  }

  const cartCount = cart.reduce(
    (total, item) => total + item.quantity,
    0,
  )

  const cartTotal = cart.reduce((total, item) => {
    const currentProduct = getCurrentCartProduct(item)
    const price = currentProduct.prices.find(
      (itemPrice) => itemPrice.currency.trim().toUpperCase() === currency,
    )

    return total + (price ? price.amount * item.quantity : 0)
  }, 0)

  const formatMoney = (
    amount: number,
    selectedCurrency = currency,
  ) =>
    `${selectedCurrency} ${amount.toLocaleString(undefined, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`

  const formatPrice = (price: StorePrice) =>
    `${price.currency.toUpperCase()} ${price.amount.toLocaleString()}`

  function getActiveDiscount(
    productId: string,
    selectedCurrency = currency,
  ) {
    const now = Date.now()

    return discounts.find((discount) => {
      if (
        discount.product_id !== productId ||
        discount.currency !== selectedCurrency ||
        !discount.is_active
      ) {
        return false
      }

      if (
        discount.starts_at &&
        new Date(discount.starts_at).getTime() > now
      ) {
        return false
      }

      if (
        discount.ends_at &&
        new Date(discount.ends_at).getTime() < now
      ) {
        return false
      }

      return true
    })
  }

  function getDiscountedPrice(
    product: StoreProduct,
    basePrice: number,
  ) {
    const discount = getActiveDiscount(product.id)

    if (!discount) return basePrice

    const saving =
      discount.discount_type === 'percentage'
        ? basePrice * (discount.discount_value / 100)
        : discount.discount_value

    return Math.max(
      0,
      Math.round((basePrice - saving) * 100) / 100,
    )
  }

  const cartAutomaticDiscount = cart.reduce((total, item) => {
    const currentProduct = getCurrentCartProduct(item)
    const price = currentProduct.prices.find(
      (itemPrice) => itemPrice.currency.trim().toUpperCase() === currency,
    )

    if (!price) return total

    const discountedPrice = getDiscountedPrice(
      currentProduct,
      price.amount,
    )

    return (
      total +
      (price.amount - discountedPrice) * item.quantity
    )
  }, 0)

  const cartEstimatedTotal = Math.max(
    0,
    cartTotal - cartAutomaticDiscount,
  )

  function addToCart(product: StoreProduct) {
    setCheckoutError('')
    setCartNotice(`${product.name} added to your cart.`)

    setCart((currentCart) => {
      const existing = currentCart.find(
        (item) => item.product.id === product.id,
      )

      if (existing) {
        return currentCart.map((item) =>
          item.product.id === product.id
            ? {
                ...item,
                quantity: item.quantity + 1,
              }
            : item,
        )
      }

      return [
        ...currentCart,
        {
          product,
          quantity: 1,
        },
      ]
    })
  }

  function changeQuantity(productId: string, change: number) {
    setCart((currentCart) =>
      currentCart
        .map((item) =>
          item.product.id === productId
            ? {
                ...item,
                quantity: item.quantity + change,
              }
            : item,
        )
        .filter((item) => item.quantity > 0),
    )
  }

  function removeFromCart(productId: string) {
    setCart((currentCart) =>
      currentCart.filter(
        (item) => item.product.id !== productId,
      ),
    )
  }

  async function startCheckout() {
    setCheckoutError('')
    setReceiptMessage('')

    if (cart.length === 0) {
      setCheckoutError('Your cart is empty.')
      return
    }

    const missingPrices = cart.filter((item) => {
      const currentProduct = getCurrentCartProduct(item)
      return !currentProduct.prices.some(
        (price) => price.currency.trim().toUpperCase() === currency,
      )
    })

    if (missingPrices.length > 0) {
      setCheckoutError(
        `Some products do not have a ${currency} price. Remove those products or choose another currency.`,
      )
      return
    }

    const {
      data: sessionData,
      error: sessionError,
    } = await supabase.auth.getSession()

    if (sessionError || !sessionData.session) {
      setCheckoutError(
        'Please log in before placing an order.',
      )
      return
    }

    setCheckoutLoading(true)

    try {
      const {
        data: accounts,
        error: accountsError,
      } = await supabase
        .from('store_bank_accounts')
        .select('id, bank_name, account_name, account_number, branch, currency, logo_url, is_active, sort_order')
        .eq('is_active', true)
        .eq('currency', currency)
        .order('sort_order', { ascending: true })

      if (accountsError) {
        throw new Error(
          'Unable to load bank account details. Please try again.',
        )
      }

      if (!accounts || accounts.length === 0) {
        throw new Error(
          `No active bank accounts are available for ${currency}. Please contact the server team.`,
        )
      }

      const items = cart.map((item) => ({
        product_id: item.product.id,
        quantity: item.quantity,
      }))

      const {
        data,
        error: orderError,
      } = await supabase.rpc(
        'create_manual_store_order',
        {
          p_currency: currency,
          p_items: items,
          p_coupon_code: couponCode.trim()
            ? couponCode.trim().toUpperCase()
            : null,
        },
      )

      if (orderError) {
        throw new Error(orderError.message)
      }

      if (!data?.order_id) {
        throw new Error(
          'The order could not be created. Please try again.',
        )
      }

      setOrder({
        order_id: data.order_id,
        order_number: data.order_number,
        currency: data.currency,
        subtotal: Number(data.subtotal),
        automatic_discount: Number(
          data.automatic_discount ?? 0,
        ),
        coupon_code: data.coupon_code ?? null,
        coupon_discount: Number(
          data.coupon_discount ?? 0,
        ),
        discount_total: Number(
          data.discount_total ?? 0,
        ),
        total: Number(data.total),
        payment_status: data.payment_status,
      })

      setCouponCode('')
      setBankAccounts(accounts as BankAccount[])
      setCart([])
      await loadProducts()
    } catch (err) {
      setCheckoutError(
        err instanceof Error
          ? err.message
          : 'Checkout failed. Please try again.',
      )
    } finally {
      setCheckoutLoading(false)
    }
  }

  async function submitReceipt() {
    if (!order || !receipt) {
      setReceiptMessage(
        'Please select your payment receipt first.',
      )
      return
    }

    if (receipt.size > 5 * 1024 * 1024) {
      setReceiptMessage(
        'The receipt must be smaller than 5 MB.',
      )
      return
    }

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf',
    ]

    if (!allowedTypes.includes(receipt.type)) {
      setReceiptMessage(
        'Please upload a JPG, PNG, WEBP, or PDF receipt.',
      )
      return
    }

    setReceiptLoading(true)
    setReceiptMessage('')

    try {
      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession()

      if (sessionError || !session) {
        throw new Error(
          'Your session has expired. Please log in again.',
        )
      }

      const safeFileName = receipt.name.replace(
        /[^a-zA-Z0-9._-]/g,
        '_',
      )

      const receiptPath =
        `${session.user.id}/${order.order_id}/${Date.now()}-${safeFileName}`

      const {
        error: uploadError,
      } = await supabase.storage
        .from('store-payment-receipts')
        .upload(receiptPath, receipt, {
          contentType: receipt.type,
          upsert: false,
        })

      if (uploadError) {
        throw new Error(uploadError.message)
      }

      const {
        error: submitError,
      } = await supabase.rpc(
        'submit_store_payment_receipt',
        {
          p_order_id: order.order_id,
          p_receipt_path: receiptPath,
        },
      )

      if (submitError) {
        throw new Error(submitError.message)
      }

      setReceiptMessage(
        'Your receipt has been submitted. Your payment is awaiting owner verification.',
      )

      setReceipt(null)
    } catch (err) {
      setReceiptMessage(
        err instanceof Error
          ? err.message
          : 'Receipt upload failed. Please try again.',
      )
    } finally {
      setReceiptLoading(false)
    }
  }

  function startNewOrder() {
    setOrder(null)
    setBankAccounts([])
    setReceipt(null)
    setReceiptMessage('')
    setCheckoutError('')
    setCouponCode('')
  }

  return (
    <main className={`public-store-page ${isCartPage ? 'is-cart-page' : ''}`}>
      <header className="navbar">
        <Link to="/" className="brand">
          <img
            src="/images/azurex-logo.png"
            alt="AzureX Paradise"
            className="brand-logo"
          />
        </Link>

        <nav className="nav-links">
          <Link to="/">HOME</Link>
          <Link to="/#announcements">NEWS</Link>
          <Link to="/#connect">CONNECT</Link>
          <Link to="/store" className={!isCartPage ? 'store-nav-active' : ''}>
            STORE
          </Link>

          <Link
            to="/cart#store-cart"
            className={`store-cart-nav ${isCartPage ? 'store-nav-active' : ''}`}
            aria-label={`Shopping cart with ${cartCount} items`}
          >
            <svg
              viewBox="0 0 24 24"
              width="23"
              height="23"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="9" cy="21" r="1" />
              <circle cx="20" cy="21" r="1" />
              <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
            </svg>
            <strong>{cartCount}</strong>
          </Link>
        </nav>

        <Link to="/#connect" className="nav-button">
          JOIN AZUREX <span>↗</span>
        </Link>
      </header>

      {cartNotice && (
        <div className="store-cart-toast" role="status" aria-live="polite">
          <span className="store-cart-toast-icon" aria-hidden="true">✓</span>
          <div className="store-cart-toast-message">
            <strong>ADDED TO CART</strong>
            <p>{cartNotice}</p>
          </div>
          <Link to="/cart#store-cart">VIEW CART ↗</Link>
          <button
            type="button"
            aria-label="Close notification"
            onClick={() => setCartNotice('')}
          >
            ×
          </button>
        </div>
      )}

      {!isCartPage && (
      <section className="public-store-hero">
        <span className="eyebrow">
          THE OFFICIAL AZUREX MARKETPLACE
        </span>

        <h1>
          AZUREX <span>STORE.</span>
        </h1>

        <p>
          Discover available products and items from the AzureX network.
          Your next adventure starts here.
        </p>
      </section>
      )}

      {hasMembershipCategory && !isCartPage && (
        <section className="public-store-memberships" id="memberships">
          <div className="public-store-membership-heading">
            <span className="eyebrow">AZUREX COMMUNITY EXCLUSIVE</span>
            <h2>CHOOSE YOUR <span>MEMBERSHIP.</span></h2>
            <p>Unlock lifetime community perks with a one-time purchase. Memberships are activated after your payment is verified by the AzureX team.</p>
          </div>

          {membershipProducts.length === 0 ? (
            <div className="public-store-membership-empty">
              Membership options are being prepared. Check back soon.
            </div>
          ) : (
            <div className="public-store-membership-grid">
              {membershipProducts.map((product) => {
                const selectedPrice = product.prices.find((price) => price.currency === currency)
                const outOfStock = !product.is_unlimited_stock && (product.stock_quantity ?? 0) <= 0
                const discount = selectedPrice ? getActiveDiscount(product.id, currency) : undefined
                const discountedPrice = selectedPrice
                  ? discount
                    ? Math.max(0, Math.round((selectedPrice.amount - (discount.discount_type === 'percentage' ? selectedPrice.amount * (discount.discount_value / 100) : discount.discount_value)) * 100) / 100)
                    : selectedPrice.amount
                  : null

                return (
                  <article className="public-store-membership-card" key={product.id}>
                    <div className="public-store-membership-card-top">
                      <span>AZUREX LIFETIME</span>
                      <span className="public-store-membership-tag">ONE-TIME</span>
                    </div>
                    {product.image_url ? (
                      <img src={product.image_url} alt={product.name} loading="lazy" decoding="async" />
                    ) : (
                      <div className="public-store-membership-placeholder">AZUREX</div>
                    )}
                    <div className="public-store-membership-card-content">
                      <h3>{product.name}</h3>
                      {product.description && <RichContent html={product.description} className="public-store-product-rich-description" />}
                      <div className="public-store-membership-price">
                        {selectedPrice && discountedPrice !== null ? (
                          <>
                            {discount && <span className="public-store-original-price">{formatPrice(selectedPrice)}</span>}
                            <strong>{formatMoney(discountedPrice)}</strong>
                            {discount && <small>{discount.discount_type === 'percentage' ? `${discount.discount_value}% OFF` : `${formatMoney(discount.discount_value)} OFF`}</small>}
                          </>
                        ) : (
                          <strong>PRICE NOT SET</strong>
                        )}
                      </div>
                      <ul>
                        <li>Lifetime membership</li>
                        <li>One-time payment</li>
                        <li>Owner-verified activation</li>
                      </ul>
                      <button
                        type="button"
                        className="store-add-button"
                        disabled={!selectedPrice || outOfStock}
                        onClick={() => addToCart(product)}
                      >
                        {!selectedPrice ? `NO ${currency} PRICE` : outOfStock ? 'OUT OF STOCK' : 'GET MEMBERSHIP'}
                      </button>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      )}

      <section className={`public-store-content ${isCartPage ? 'public-store-cart-content' : ''}`} id="store-products">
        {!isCartPage && (
          <>
        <div className="public-store-heading">
          <div>
            <span className="eyebrow">
              EXPLORE THE MARKETPLACE
            </span>

            <h2>
              AVAILABLE <span>PRODUCTS.</span>
            </h2>
          </div>

          <span className="public-store-count">
            {visibleProducts.length} PRODUCTS
          </span>
        </div>

        {!loading &&
          !error &&
          mainCategories.length > 0 && (
            <div className="public-store-category-browser">
              <div
                className="public-store-category-options"
                id="public-store-category-options"
              >
                <div
                  className="public-store-main-categories"
                  aria-label="Main store categories"
                >
                  <button
                    type="button"
                    className={selectedParentId === 'ALL' ? 'active' : ''}
                    onClick={() => {
                      setSelectedParentId('ALL')
                      setSelectedChildId('ALL')
                    }}
                  >
                    ALL PRODUCTS
                  </button>

                  {mainCategories.map((category) => (
                    <button
                      type="button"
                      key={category.id}
                      className={selectedParentId === category.id ? 'active' : ''}
                      onClick={() => {
                        setSelectedParentId(category.id)
                        setSelectedChildId('ALL')
                      }}
                    >
                      {category.name.toUpperCase()}
                    </button>
                  ))}
                </div>

                {selectedParent && subcategories.length > 0 && (
                  <div className="public-store-subcategories">
                    <span className="public-store-subcategory-label">
                      {selectedParent.name.toUpperCase()} CATEGORIES
                    </span>

                    <div>
                      <button
                        type="button"
                        className={selectedChildId === 'ALL' ? 'active' : ''}
                        onClick={() => setSelectedChildId('ALL')}
                      >
                        ALL {selectedParent.name.toUpperCase()}
                      </button>

                      {subcategories.map((child) => (
                        <button
                          type="button"
                          key={child.id}
                          className={selectedChildId === child.id ? 'active' : ''}
                          onClick={() => setSelectedChildId(child.id)}
                        >
                          {child.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

        {loading ? (
          <div className="public-store-skeleton-grid" role="status" aria-label="Loading store products">
            {Array.from({ length: 6 }, (_, index) => (
              <div className="public-store-skeleton-card" key={index} aria-hidden="true">
                <div className="public-store-skeleton-image" />
                <div className="public-store-skeleton-content">
                  <span className="public-store-skeleton-line is-title" />
                  <span className="public-store-skeleton-line" />
                  <span className="public-store-skeleton-line is-medium" />
                  <div className="public-store-skeleton-prices"><span /><span /></div>
                  <span className="public-store-skeleton-button" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div
            className="public-store-message"
            role="alert"
          >
            {error}

            <button
              type="button"
              onClick={() => void loadProducts()}
            >
              TRY AGAIN
            </button>
          </div>
        ) : visibleProducts.length === 0 ? (
          <div className="public-store-message">
            <h3>
              {selectedParentId === 'ALL'
                ? 'THE STORE IS CURRENTLY EMPTY.'
                : 'NO PRODUCTS IN THIS CATEGORY YET.'}
            </h3>

            <p>
              Choose another category or check back later.
            </p>

            {selectedParentId !== 'ALL' && (
              <button
                type="button"
                onClick={() => {
                  setSelectedParentId('ALL')
                  setSelectedChildId('ALL')
                }}
              >
                VIEW ALL PRODUCTS
              </button>
            )}
          </div>
        ) : (
          <div className="public-store-grid">
            {visibleProducts.map((product) => {
              const selectedPrice = product.prices.find(
                (price) => price.currency === currency,
              )

              const outOfStock =
                !product.is_unlimited_stock &&
                (product.stock_quantity ?? 0) <= 0

              return (
                <article
                  className="public-store-card"
                  key={product.id}
                >
                  <div className="public-store-image">
                    {product.image_url ? (
                      <img
                        src={product.image_url}
                        alt={product.name}
                        loading="lazy"
                        decoding="async"
                      />
                    ) : (
                      <div className="public-store-image-placeholder">
                        AZUREX
                      </div>
                    )}

                    {product.category && (
                      <span className="public-store-category">
                        {product.category.replace(' > ', ' / ')}
                      </span>
                    )}
                  </div>

                  <div className="public-store-card-content">
                    <h3>{product.name}</h3>

                    {product.description && (
                      <RichContent html={product.description} className="public-store-product-rich-description" />
                    )}

                    <div className="public-store-prices">
                      {selectedPrice ? (
                        (() => {
                          const discount = getActiveDiscount(product.id, currency)
                          const discountedPrice = discount
                            ? Math.max(
                                0,
                                Math.round(
                                  (
                                    selectedPrice.amount -
                                    (discount.discount_type === 'percentage'
                                      ? selectedPrice.amount * (discount.discount_value / 100)
                                      : discount.discount_value)
                                  ) * 100,
                                ) / 100,
                              )
                            : selectedPrice.amount

                          return (
                            <div
                              key={selectedPrice.id}
                              className="public-store-price-item"
                            >
                              {discount ? (
                                <>
                                  <span className="public-store-original-price">
                                    {formatPrice(selectedPrice)}
                                  </span>
                                  <strong className="public-store-discounted-price">
                                    {formatMoney(discountedPrice, currency)}
                                  </strong>
                                  <span className="public-store-discount-label">
                                    {discount.discount_type === 'percentage'
                                      ? `${discount.discount_value}% OFF`
                                      : `${formatMoney(discount.discount_value, currency)} OFF`}
                                  </span>
                                </>
                              ) : (
                                <strong>{formatPrice(selectedPrice)}</strong>
                              )}
                            </div>
                          )
                        })()
                      ) : (
                        <span>NO {currency} PRICE</span>
                      )}
                    </div>

                    <div className="public-store-stock">
                      {product.is_unlimited_stock
                        ? 'IN STOCK'
                        : (product.stock_quantity ?? 0) > 0
                          ? `${product.stock_quantity} AVAILABLE`
                          : 'OUT OF STOCK'}
                    </div>

                    <button
                      type="button"
                      className="store-add-button"
                      disabled={!selectedPrice || outOfStock}
                      onClick={() => addToCart(product)}
                    >
                      {!selectedPrice
                        ? `NO ${currency} PRICE`
                        : outOfStock
                          ? 'OUT OF STOCK'
                          : 'ADD TO CART'}
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}

          </>
        )}

        {!order && isCartPage && (
          <section className="store-cart-section store-cart-page" id="store-cart">
            <div className="store-cart-page-heading">
              <div>
                <span className="eyebrow">AZUREX MARKETPLACE / YOUR SELECTION</span>
                <h1>SHOPPING <span>CART.</span></h1>
                <p>Review your items before continuing to secure checkout.</p>
              </div>
              <Link to="/store" className="store-continue-shopping">← CONTINUE SHOPPING</Link>
            </div>

            <div className="store-cart-page-meta">
              <strong>{cartCount} {cartCount === 1 ? 'ITEM' : 'ITEMS'} IN YOUR CART</strong>
              <div className="store-currency-control">
                <label htmlFor="store-currency">Currency</label>
                <select
                  id="store-currency"
                  value={currency}
                  onChange={(event) => setCurrency(event.target.value)}
                >
                  {CURRENCIES.map((item) => (
                    <option key={item} value={item}>{item}</option>
                  ))}
                </select>
              </div>
            </div>

            {cart.length === 0 ? (
              <div className="store-cart-empty-state">
                <div className="store-cart-empty-icon" aria-hidden="true">🛒</div>
                <h2>YOUR CART IS WAITING.</h2>
                <p>Looks like you haven't added anything yet. Explore the AzureX marketplace and find something for your adventure.</p>
                <Link to="/store" className="store-cart-shop-button">EXPLORE THE STORE <span>↗</span></Link>
              </div>
            ) : (
              <div className="store-cart-layout">
                <div className="store-cart-main">
                  <div className="store-cart-items-heading">
                    <strong>PRODUCT</strong>
                    <strong>QUANTITY</strong>
                    <strong>SUBTOTAL</strong>
                  </div>

                  <div className="store-cart-items">
                    {cart.map((item) => {
                      const currentProduct = getCurrentCartProduct(item)
                      const price = currentProduct.prices.find(
                        (itemPrice) => itemPrice.currency.trim().toUpperCase() === currency,
                      )
                      const discountedPrice = price
                        ? getDiscountedPrice(currentProduct, price.amount)
                        : null
                      const discountAmount = price && discountedPrice !== null
                        ? Math.max(0, price.amount - discountedPrice)
                        : 0

                      return (
                        <article className="store-cart-item store-cart-product-card" key={currentProduct.id}>
                          <div className="store-cart-product">
                            {currentProduct.image_url ? (
                              <img src={currentProduct.image_url} alt={currentProduct.name} />
                            ) : (
                              <div className="store-cart-product-placeholder">AZUREX</div>
                            )}
                            <div className="store-cart-product-info">
                              <span className="store-cart-product-category">{currentProduct.category || 'AZUREX STORE'}</span>
                              <strong>{currentProduct.name}</strong>
                              {currentProduct.description && <RichContent html={currentProduct.description} className="store-cart-rich-description" />}
                              <button
                                type="button"
                                className="store-cart-remove"
                                onClick={() => removeFromCart(currentProduct.id)}
                              >
                                REMOVE ITEM
                              </button>
                            </div>
                          </div>

                          <div className="store-cart-product-quantity">
                            <span className="store-cart-mobile-label">QUANTITY</span>
                            <div className="store-cart-quantity">
                              <button
                                type="button"
                                aria-label={`Decrease ${currentProduct.name} quantity`}
                                onClick={() => changeQuantity(currentProduct.id, -1)}
                              >−</button>
                              <span>{item.quantity}</span>
                              <button
                                type="button"
                                aria-label={`Increase ${currentProduct.name} quantity`}
                                disabled={!currentProduct.is_unlimited_stock && item.quantity >= (currentProduct.stock_quantity ?? 0)}
                                onClick={() => changeQuantity(currentProduct.id, 1)}
                              >+</button>
                            </div>
                          </div>

                          <div className="store-cart-product-subtotal">
                            <span className="store-cart-mobile-label">SUBTOTAL</span>
                            {price && discountedPrice !== null ? (
                              <>
                                {discountAmount > 0 && <del>{formatMoney(price.amount * item.quantity)}</del>}
                                <strong>{formatMoney(discountedPrice * item.quantity)}</strong>
                              </>
                            ) : (
                              <strong className="store-cart-unavailable">No {currency} price</strong>
                            )}
                          </div>
                        </article>
                      )
                    })}
                  </div>
                  <div className="store-cart-secure-note">
                    <span aria-hidden="true">✦</span>
                    Your cart is saved on this device while you browse AzureX.
                  </div>
                </div>

                <aside className="store-cart-summary">
                  <div className="store-cart-summary-heading">
                    <span>ORDER SUMMARY</span>
                    <strong>✦</strong>
                  </div>

                  <div className="store-cart-summary-row">
                    <span>Subtotal</span>
                    <strong>{formatMoney(cartTotal)}</strong>
                  </div>

                  {cartAutomaticDiscount > 0 && (
                    <div className="store-cart-summary-row store-cart-summary-saving">
                      <span>Automatic savings</span>
                      <strong>-{formatMoney(cartAutomaticDiscount)}</strong>
                    </div>
                  )}

                  <div className="store-cart-summary-total">
                    <span>Estimated total</span>
                    <strong>{formatMoney(cartEstimatedTotal)}</strong>
                  </div>

                  <div className="store-coupon-section">
                    <label htmlFor="store-coupon-code">PROMO CODE</label>
                    <div className="store-coupon-input-row">
                      <input
                        id="store-coupon-code"
                        type="text"
                        placeholder="ENTER COUPON CODE"
                        value={couponCode}
                        onChange={(event) => setCouponCode(event.target.value.toUpperCase())}
                        maxLength={64}
                      />
                    </div>
                    <p>We'll validate your code at checkout and apply the best eligible discount.</p>
                  </div>

                  <p className="store-checkout-note">
                    Secure order creation. Payment is completed by manual bank transfer and verified by the AzureX team.
                  </p>

                  {checkoutError && <p className="store-checkout-error" role="alert">{checkoutError}</p>}

                  <button
                    type="button"
                    className="store-checkout-button"
                    disabled={checkoutLoading || cart.length === 0}
                    onClick={() => void startCheckout()}
                  >
                    {checkoutLoading ? 'CREATING ORDER...' : 'PROCEED TO CHECKOUT'}
                    {!checkoutLoading && <span>→</span>}
                  </button>

                  <p className="store-login-note">
                    You must be logged in to place an order. <Link to="/login">Log in</Link>.
                  </p>
                  <div className="store-cart-trust">
                    <span>✓ OWNER-VERIFIED PAYMENTS</span>
                    <span>✓ ORDER TRACKING IN YOUR DASHBOARD</span>
                  </div>
                </aside>
              </div>
            )}
          </section>
        )}

        {order && (
          <section className="store-payment-section">
            <div className="store-payment-heading">
              <span className="eyebrow">
                ORDER CREATED
              </span>

              <h2>
                COMPLETE YOUR <span>PAYMENT.</span>
              </h2>

              <p>
                Order number:{' '}
                <strong>#{order.order_number}</strong>
              </p>

              <div className="store-order-breakdown">
                <p>
                  Subtotal:
                  <strong>
                    {formatMoney(
                      order.subtotal,
                      order.currency,
                    )}
                  </strong>
                </p>

                {order.automatic_discount > 0 && (
                  <p>
                    Automatic discount:
                    <strong>
                      -
                      {formatMoney(
                        order.automatic_discount,
                        order.currency,
                      )}
                    </strong>
                  </p>
                )}

                {order.coupon_discount > 0 && (
                  <p>
                    Coupon ({order.coupon_code}):
                    <strong>
                      -
                      {formatMoney(
                        order.coupon_discount,
                        order.currency,
                      )}
                    </strong>
                  </p>
                )}

                {order.discount_total > 0 && (
                  <p>
                    Total savings:
                    <strong>
                      -
                      {formatMoney(
                        order.discount_total,
                        order.currency,
                      )}
                    </strong>
                  </p>
                )}

                <p className="store-order-final-total">
                  Amount to pay:
                  <strong>
                    {formatMoney(
                      order.total,
                      order.currency,
                    )}
                  </strong>
                </p>
              </div>
            </div>

            <div className="store-bank-account-list">
              <h3>
                TRANSFER TO ONE OF THESE BANK ACCOUNTS
              </h3>

              {bankAccounts.map((account) => (
                <article
                  className="store-bank-account"
                  key={account.id}
                >
                  {account.logo_url && (
                    <img
                      src={account.logo_url}
                      alt={`${account.bank_name} logo`}
                      loading="lazy"
                    />
                  )}

                  <div>
                    <h4>{account.bank_name}</h4>

                    <p>
                      <strong>Account name:</strong>{' '}
                      {account.account_name}
                    </p>

                    <p>
                      <strong>Account number:</strong>{' '}
                      {account.account_number}
                    </p>

                    {account.branch && (
                      <p>
                        <strong>Branch:</strong>{' '}
                        {account.branch}
                      </p>
                    )}

                    <p>
                      <strong>Currency:</strong>{' '}
                      {account.currency}
                    </p>
                  </div>
                </article>
              ))}
            </div>

            <div className="store-receipt-upload">
              <h3>UPLOAD YOUR PAYMENT RECEIPT</h3>

              <p>
                Transfer the exact order amount, then upload your bank
                receipt. Accepted formats: JPG, PNG, WEBP, or PDF.
                Maximum size: 5 MB.
              </p>

              <label htmlFor="store-payment-receipt">
                Select payment receipt
              </label>

              <input
                id="store-payment-receipt"
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
                onChange={(event) =>
                  setReceipt(
                    event.target.files?.[0] ?? null,
                  )
                }
              />

              {receipt && (
                <p className="store-receipt-filename">
                  Selected: {receipt.name}
                </p>
              )}

              {receiptMessage && (
                <p
                  className="store-receipt-message"
                  role="status"
                >
                  {receiptMessage}
                </p>
              )}

              <button
                type="button"
                className="store-checkout-button"
                disabled={receiptLoading || !receipt}
                onClick={() => void submitReceipt()}
              >
                {receiptLoading
                  ? 'UPLOADING RECEIPT...'
                  : 'SUBMIT PAYMENT RECEIPT'}
              </button>
            </div>

            <button
              type="button"
              className="store-new-order-button"
              onClick={startNewOrder}
            >
              BACK TO STORE
            </button>
          </section>
        )}
      </section>

      <footer className="footer">
        <Link to="/" className="footer-brand">
          <img
            src="/images/azurex-logo.png"
            alt="AzureX Paradise"
            className="footer-logo"
            loading="lazy"
            decoding="async"
          />
        </Link>

        <p>
          © {new Date().getFullYear()} AZUREX NETWORK.
          ALL RIGHTS RESERVED.
        </p>

        <Link to="/">BACK TO HOME ↑</Link>
      </footer>
    </main>
  )
}