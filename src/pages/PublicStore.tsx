import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'

type StorePrice = { id: string; currency: string; amount: number }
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

export default function PublicStore() {
  const [products, setProducts] = useState<StoreProduct[]>([])
  const [categories, setCategories] = useState<StoreCategory[]>([])
  const [selectedParentId, setSelectedParentId] = useState('ALL')
  const [selectedChildId, setSelectedChildId] = useState('ALL')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadProducts = useCallback(async () => {
    setLoading(true)
    setError('')
    const [productsResult, categoriesResult] = await Promise.all([
      supabase.from('store_products')
        .select('id, name, slug, description, category, image_url, stock_quantity, is_unlimited_stock')
        .eq('is_published', true)
        .order('created_at', { ascending: false }),
      supabase.from('store_categories')
        .select('id, name, parent_id, sort_order')
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true }),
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
    const productIds = loadedProducts.map((product) => product.id)
    let prices: StorePrice[] = []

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
        currency: price.currency,
        amount: Number(price.amount),
      }))
    }

    setProducts(loadedProducts.map((product) => ({
      ...product,
      prices: prices.filter((price: any) => price.product_id === product.id),
    })))
    setCategories(loadedCategories)
    setLoading(false)
  }, [])

  useEffect(() => {
    void loadProducts()
    const channel = supabase
      .channel('public-store-hierarchical-catalogue')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_products' }, () => void loadProducts())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_prices' }, () => void loadProducts())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'store_categories' }, () => void loadProducts())
      .subscribe()
    return () => { void supabase.removeChannel(channel) }
  }, [loadProducts])

  const mainCategories = useMemo(
    () => categories.filter((category) => !category.parent_id),
    [categories],
  )
  const selectedParent = mainCategories.find((category) => category.id === selectedParentId)
  const subcategories = useMemo(
    () => categories.filter((category) => category.parent_id === selectedParentId),
    [categories, selectedParentId],
  )
  const visibleProducts = useMemo(() => {
    if (selectedParentId === 'ALL') return products
    if (!selectedParent) return products
    if (selectedChildId !== 'ALL') {
      const child = categories.find((category) => category.id === selectedChildId)
      if (!child) return []
      return products.filter((product) => product.category === `${selectedParent.name} > ${child.name}`)
    }
    return products.filter((product) =>
      product.category === selectedParent.name || product.category?.startsWith(`${selectedParent.name} > `),
    )
  }, [products, categories, selectedParentId, selectedChildId, selectedParent])

  const formatPrice = (price: StorePrice) => `${price.currency.toUpperCase()} ${price.amount.toLocaleString()}`

  return (
    <main className="public-store-page">
      <header className="navbar">
        <Link to="/" className="brand"><img src="/images/azurex-logo.png" alt="AzureX Paradise" className="brand-logo" /></Link>
        <nav className="nav-links">
          <Link to="/">HOME</Link><Link to="/#announcements">NEWS</Link><Link to="/#connect">CONNECT</Link><Link to="/store" className="store-nav-active">STORE</Link>
        </nav>
        <Link to="/#connect" className="nav-button">JOIN AZUREX <span>↗</span></Link>
      </header>

      <section className="public-store-hero">
        <span className="eyebrow">THE OFFICIAL AZUREX MARKETPLACE</span>
        <h1>AZUREX <span>STORE.</span></h1>
        <p>Discover available products and items from the AzureX network. Your next adventure starts here.</p>
      </section>

      <section className="public-store-content">
        <div className="public-store-heading">
          <div><span className="eyebrow">EXPLORE THE MARKETPLACE</span><h2>AVAILABLE <span>PRODUCTS.</span></h2></div>
          <span className="public-store-count">{visibleProducts.length} PRODUCTS</span>
        </div>

        {!loading && !error && mainCategories.length > 0 && (
          <div className="public-store-category-browser">
            <div className="public-store-main-categories" aria-label="Main store categories">
              <button type="button" className={selectedParentId === 'ALL' ? 'active' : ''} onClick={() => { setSelectedParentId('ALL'); setSelectedChildId('ALL') }}>ALL PRODUCTS</button>
              {mainCategories.map((category) => (
                <button type="button" key={category.id} className={selectedParentId === category.id ? 'active' : ''} onClick={() => { setSelectedParentId(category.id); setSelectedChildId('ALL') }}>{category.name.toUpperCase()}</button>
              ))}
            </div>
            {selectedParent && subcategories.length > 0 && (
              <div className="public-store-subcategories">
                <span className="public-store-subcategory-label">{selectedParent.name.toUpperCase()} CATEGORIES</span>
                <div>
                  <button type="button" className={selectedChildId === 'ALL' ? 'active' : ''} onClick={() => setSelectedChildId('ALL')}>ALL {selectedParent.name.toUpperCase()}</button>
                  {subcategories.map((child) => (
                    <button type="button" key={child.id} className={selectedChildId === child.id ? 'active' : ''} onClick={() => setSelectedChildId(child.id)}>{child.name}</button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {loading ? <div className="public-store-message" role="status">LOADING STORE...</div>
          : error ? <div className="public-store-message" role="alert">{error}<button type="button" onClick={() => void loadProducts()}>TRY AGAIN</button></div>
          : visibleProducts.length === 0 ? (
            <div className="public-store-message">
              <h3>{selectedParentId === 'ALL' ? 'THE STORE IS CURRENTLY EMPTY.' : 'NO PRODUCTS IN THIS CATEGORY YET.'}</h3>
              <p>Choose another category or check back later.</p>
              {selectedParentId !== 'ALL' && <button type="button" onClick={() => { setSelectedParentId('ALL'); setSelectedChildId('ALL') }}>VIEW ALL PRODUCTS</button>}
            </div>
          ) : (
            <div className="public-store-grid">
              {visibleProducts.map((product) => (
                <article className="public-store-card" key={product.id}>
                  <div className="public-store-image">
                    {product.image_url ? <img src={product.image_url} alt={product.name} loading="lazy" decoding="async" /> : <div className="public-store-image-placeholder">AZUREX</div>}
                    {product.category && <span className="public-store-category">{product.category.replace(' > ', ' / ')}</span>}
                  </div>
                  <div className="public-store-card-content">
                    <h3>{product.name}</h3>
                    {product.description && <p>{product.description}</p>}
                    <div className="public-store-prices">{product.prices.length > 0 ? product.prices.map((price) => <strong key={price.id}>{formatPrice(price)}</strong>) : <span>PRICE UNAVAILABLE</span>}</div>
                    <div className="public-store-stock">{product.is_unlimited_stock ? 'IN STOCK' : (product.stock_quantity ?? 0) > 0 ? `${product.stock_quantity} AVAILABLE` : 'OUT OF STOCK'}</div>
                  </div>
                </article>
              ))}
            </div>
          )}
      </section>

      <footer className="footer">
        <Link to="/" className="footer-brand"><img src="/images/azurex-logo.png" alt="AzureX Paradise" className="footer-logo" loading="lazy" decoding="async" /></Link>
        <p>© {new Date().getFullYear()} AZUREX NETWORK. ALL RIGHTS RESERVED.</p>
        <Link to="/">BACK TO HOME ↑</Link>
      </footer>
    </main>
  )
}
