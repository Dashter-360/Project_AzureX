
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import './Owner.css'

type Currency = 'LKR' | 'USD' | 'EUR' | 'GBP' | 'INR' | 'AUD' | 'CAD'

type Product = {
  id: string
  name: string
  slug: string
  description: string
  category: string
  image_url: string | null
  stock_quantity: number | null
  is_unlimited_stock: boolean
  is_published: boolean
  created_at: string
}

type StoreCategory = {
  id: string
  name: string
  parent_id: string | null
  sort_order: number
}

type Price = {
  id?: string
  product_id: string
  currency: Currency
  amount: number
}

type ProductForm = {
  name: string
  slug: string
  description: string
  category: string
  stock_quantity: string
  is_unlimited_stock: boolean
  is_published: boolean
  prices: Record<Currency, string>
}

const CURRENCIES: Currency[] = [
  'LKR', 'USD', 'EUR', 'GBP', 'INR', 'AUD', 'CAD',
]

const emptyPrices = (): Record<Currency, string> => ({
  LKR: '',
  USD: '',
  EUR: '',
  GBP: '',
  INR: '',
  AUD: '',
  CAD: '',
})

const emptyForm = (): ProductForm => ({
  name: '',
  slug: '',
  description: '',
  category: '',
  stock_quantity: '',
  is_unlimited_stock: true,
  is_published: false,
  prices: emptyPrices(),
})

const MEMBERSHIP_PRESETS = [
  {
    tier: 'Bronze',
    name: 'AzureX Bronze Lifetime Membership',
    slug: 'azurex-bronze-lifetime-membership',
    description:
      'BRONZE LIFETIME MEMBERSHIP\n\nA starter AzureX community membership. Edit this description to add the final benefits, exclusive perks, access details, and rewards included with this tier.',
    category: 'Bronze',
  },
  {
    tier: 'Silver',
    name: 'AzureX Silver Lifetime Membership',
    slug: 'azurex-silver-lifetime-membership',
    description:
      'SILVER LIFETIME MEMBERSHIP\n\nAn enhanced AzureX community membership. Edit this description to add the final benefits, exclusive perks, access details, and rewards included with this tier.',
    category: 'Silver',
  },
  {
    tier: 'Gold',
    name: 'AzureX Gold Lifetime Membership',
    slug: 'azurex-gold-lifetime-membership',
    description:
      'GOLD LIFETIME MEMBERSHIP\n\nThe premium AzureX community membership. Edit this description to add the final benefits, exclusive perks, access details, and rewards included with this tier.',
    category: 'Gold',
  },
]

function makeSlug(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
}

export default function StoreManager() {
  const navigate = useNavigate()

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [publishingId, setPublishingId] = useState<string | null>(null)
  const [email, setEmail] = useState('')
  const [products, setProducts] = useState<Product[]>([])
  const [prices, setPrices] = useState<Price[]>([])
  const [categories, setCategories] = useState<StoreCategory[]>([])
  const [expandedCategoryIds, setExpandedCategoryIds] = useState<string[]>([])
  const [newCategory, setNewCategory] = useState('')
  const [newSubcategory, setNewSubcategory] = useState('')
  const [subcategoryParentId, setSubcategoryParentId] = useState('')
  const [categoryParent, setCategoryParent] = useState('')
  const [categoryChild, setCategoryChild] = useState('')
  const [categorySaving, setCategorySaving] = useState(false)
  const [form, setForm] = useState<ProductForm>(emptyForm())
  const [editingId, setEditingId] = useState<string | null>(null)
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [pendingDelete, setPendingDelete] = useState<
    | { type: 'product'; product: Product }
    | { type: 'category'; category: StoreCategory }
    | null
  >(null)
  const [deleting, setDeleting] = useState(false)

  const loadProducts = useCallback(async () => {
    const { data: productData, error: productError } = await supabase
      .from('store_products')
      .select('*')
      .order('created_at', { ascending: false })

    if (productError) throw productError

    const { data: priceData, error: priceError } = await supabase
      .from('store_prices')
      .select('*')

    if (priceError) throw priceError

    const { data: categoryData, error: categoryError } = await supabase
      .from('store_categories')
      .select('id, name, parent_id, sort_order')
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true })

    if (categoryError) throw categoryError

    const loadedProducts = (productData ?? []) as Product[]
    const loadedPrices = (priceData ?? []) as Price[]
    const loadedCategories = (categoryData ?? []) as StoreCategory[]

    setProducts(loadedProducts)
    setPrices(loadedPrices)
    setCategories(loadedCategories)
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
        await loadProducts()
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : 'Could not load products.',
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
  }, [navigate, loadProducts])

  function toggleCategory(categoryId: string) {
    setExpandedCategoryIds((current) =>
      current.includes(categoryId)
        ? current.filter((id) => id !== categoryId)
        : [...current, categoryId],
    )
  }

  function updateField<K extends keyof ProductForm>(
    field: K,
    value: ProductForm[K],
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }))
  }

  function updatePrice(currency: Currency, value: string) {
    setForm((current) => ({
      ...current,
      prices: {
        ...current.prices,
        [currency]: value,
      },
    }))
  }

  async function handleAddCategory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = newCategory.trim()
    if (!name) return
    if (categories.some((item) => !item.parent_id && item.name.toLowerCase() === name.toLowerCase())) {
      setError('That main category already exists.')
      return
    }
    setCategorySaving(true)
    setError('')
    setMessage('')
    try {
      const { error: insertError } = await supabase
        .from('store_categories')
        .insert({ name, parent_id: null, sort_order: categories.filter((item) => !item.parent_id).length })
      if (insertError) throw insertError
      setNewCategory('')
      await loadProducts()
      setMessage(`Category "${name}" added.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add category.')
    } finally {
      setCategorySaving(false)
    }
  }

  async function handleAddSubcategory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = newSubcategory.trim()
    if (!name || !subcategoryParentId) return
    if (categories.some((item) => item.parent_id === subcategoryParentId && item.name.toLowerCase() === name.toLowerCase())) {
      setError('That subcategory already exists under this category.')
      return
    }
    setCategorySaving(true)
    setError('')
    setMessage('')
    try {
      const { error: insertError } = await supabase
        .from('store_categories')
        .insert({ name, parent_id: subcategoryParentId, sort_order: categories.filter((item) => item.parent_id === subcategoryParentId).length })
      if (insertError) throw insertError
      setNewSubcategory('')
      await loadProducts()
      setMessage(`Subcategory "${name}" added.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add subcategory.')
    } finally {
      setCategorySaving(false)
    }
  }

  async function handleRenameCategory(category: StoreCategory) {
    const nextName = window.prompt(`Rename "${category.name}" to:`, category.name)?.trim()
    if (!nextName || nextName === category.name) return
    if (categories.some((item) => item.id !== category.id && item.parent_id === category.parent_id && item.name.toLowerCase() === nextName.toLowerCase())) {
      setError('A category with that name already exists at this level.')
      return
    }
    setError('')
    setMessage('')
    try {
      const parent = category.parent_id ? categories.find((item) => item.id === category.parent_id) : null
      const oldPath = parent ? `${parent.name} > ${category.name}` : category.name
      const newPath = parent ? `${parent.name} > ${nextName}` : nextName
      const { error: renameError } = await supabase.from('store_categories').update({ name: nextName }).eq('id', category.id)
      if (renameError) throw renameError
      if (category.parent_id) {
        const { error: productError } = await supabase.from('store_products').update({ category: newPath }).eq('category', oldPath)
        if (productError) throw productError
        if (form.category === oldPath) updateField('category', newPath)
      } else {
        const children = categories.filter((item) => item.parent_id === category.id)
        for (const child of children) {
          const { error: productError } = await supabase.from('store_products').update({ category: `${nextName} > ${child.name}` }).eq('category', `${category.name} > ${child.name}`)
          if (productError) throw productError
        }
        const { error: legacyProductError } = await supabase.from('store_products').update({ category: nextName }).eq('category', category.name)
        if (legacyProductError) throw legacyProductError
        if (categoryParent === category.name) setCategoryParent(nextName)
        if (form.category === category.name) updateField('category', nextName)
        else if (form.category.startsWith(`${category.name} > `)) updateField('category', form.category.replace(`${category.name} > `, `${nextName} > `))
      }
      await loadProducts()
      setMessage(`Renamed to "${nextName}".`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not rename category.')
    }
  }

  function handleDeleteCategory(category: StoreCategory) {
    const childIds = category.parent_id ? [] : categories.filter((item) => item.parent_id === category.id).map((item) => item.id)
    const parent = category.parent_id ? categories.find((item) => item.id === category.parent_id) : null
    const path = parent ? `${parent.name} > ${category.name}` : category.name
    const assignedProducts = products.filter((product) => product.category === path || (!category.parent_id && product.category.startsWith(`${category.name} > `)))
    if (childIds.length > 0 || assignedProducts.length > 0) {
      setError(childIds.length > 0
        ? 'Delete or move this category’s subcategories before deleting it.'
        : `Move or reassign the ${assignedProducts.length} product(s) before deleting this category.`)
      return
    }
    setPendingDelete({ type: 'category', category })
  }


function applyMembershipPreset(preset: MembershipPreset) {
  const membershipRoot = categories.find(
    (item) =>
      !item.parent_id &&
      item.name.trim().toLowerCase() === 'memberships',
  )

  const membershipChild = membershipRoot
    ? categories.find(
        (item) =>
          item.parent_id === membershipRoot.id &&
          item.name.trim().toLowerCase() ===
            preset.category.toLowerCase(),
      )
    : undefined

  if (!membershipRoot || !membershipChild) {
    setError(
      `Create Memberships > ${preset.category} in Store Categories first.`,
    )
    return
  }

  const prices = emptyPrices()
  prices.LKR = preset.lkr
  prices.USD = preset.usd

  setForm({
    ...emptyForm(),
    name: preset.name,
    slug: preset.slug,
    description: preset.description,
    category: `Memberships > ${preset.category}`,
    is_unlimited_stock: true,
    is_published: false,
    prices,
  })

  setCategoryParent(membershipRoot.name)
  setCategoryChild(membershipChild.name)
  setEditingId(null)
  setImageFile(null)
  setError('')
  setMessage(`${preset.tier} preset loaded. Customize it before saving.`)

  window.scrollTo({ top: 0, behavior: 'smooth' })
}


  function resetForm() {
    setForm(emptyForm())
    setCategoryParent('')
    setCategoryChild('')
    setEditingId(null)
    setImageFile(null)
    setMessage('')
    setError('')
  }


type MembershipPreset = {
  tier: string
  name: string
  slug: string
  description: string
  category: string
  lkr: string
  usd: string
}

const MEMBERSHIP_PRESETS: MembershipPreset[] = [
  {
    tier: 'Bronze',
    name: 'AzureX Bronze Lifetime Membership',
    slug: 'azurex-bronze-lifetime-membership',
    category: 'Bronze',
    lkr: '1500',
    usd: '5',
    description: `AZUREX BRONZE LIFETIME MEMBERSHIP

YOUR COMMUNITY JOURNEY STARTS HERE.

BENEFITS:
• Bronze community member status
• Exclusive Bronze member role
• Access to Bronze member-only announcements
• Special in-game recognition
• Lifetime membership access

PAYMENT:
One-time payment. No recurring subscription.

Membership benefits are activated after payment verification by the AzureX team.`,
  },
  {
    tier: 'Silver',
    name: 'AzureX Silver Lifetime Membership',
    slug: 'azurex-silver-lifetime-membership',
    category: 'Silver',
    lkr: '3000',
    usd: '10',
    description: `AZUREX SILVER LIFETIME MEMBERSHIP

UNLOCK MORE FROM THE AZUREX COMMUNITY.

BENEFITS:
• All Bronze membership benefits
• Exclusive Silver member role
• Priority community support
• Access to Silver-exclusive events
• Special in-game recognition
• Lifetime membership access

PAYMENT:
One-time payment. No recurring subscription.

Membership benefits are activated after payment verification by the AzureX team.`,
  },
  {
    tier: 'Gold',
    name: 'AzureX Gold Lifetime Membership',
    slug: 'azurex-gold-lifetime-membership',
    category: 'Gold',
    lkr: '5000',
    usd: '15',
    description: `AZUREX GOLD LIFETIME MEMBERSHIP

THE PREMIUM AZUREX COMMUNITY EXPERIENCE.

BENEFITS:
• All Bronze and Silver membership benefits
• Exclusive Gold member role
• Priority support and assistance
• Access to exclusive Gold events
• Premium in-game recognition
• Special community privileges
• Lifetime membership access

PAYMENT:
One-time payment. No recurring subscription.

Membership benefits are activated after payment verification by the AzureX team.`,
  },
]


  function applyMembershipPreset(
  preset: (typeof MEMBERSHIP_PRESETS)[number],
) {
  const membershipRoot = categories.find(
    (item) =>
      !item.parent_id &&
      item.name.trim().toLowerCase() === 'memberships',
  )

  const membershipChild = membershipRoot
    ? categories.find(
        (item) =>
          item.parent_id === membershipRoot.id &&
          item.name.trim().toLowerCase() ===
            preset.category.toLowerCase(),
      )
    : undefined

  if (!membershipRoot || !membershipChild) {
    setError(
      `Please create the Memberships category and its ${preset.tier} subcategory first.`,
    )
    return
  }

  setForm({
    ...emptyForm(),
    name: preset.name,
    slug: preset.slug,
    description: preset.description,
    is_unlimited_stock: true,
    is_published: false,
  })

  setCategoryParent(membershipRoot.name)
  setCategoryChild(membershipChild.name)
  setEditingId(null)
  setImageFile(null)
  setMessage(`${preset.tier} membership template loaded. Edit it before saving.`)
  setError('')

  window.scrollTo({
    top: 0,
    behavior: 'smooth',
  })
}

  function startEditing(product: Product) {
    const productPrices = emptyPrices()

    prices
      .filter((price) => price.product_id === product.id)
      .forEach((price) => {
        productPrices[price.currency] = String(price.amount)
      })

    setForm({
      name: product.name,
      slug: product.slug,
      description: product.description,
      category: product.category,
      stock_quantity: product.stock_quantity?.toString() ?? '',
      is_unlimited_stock: product.is_unlimited_stock,
      is_published: product.is_published,
      prices: productPrices,
    })

    const [parentName, childName] = product.category.includes(' > ')
      ? product.category.split(' > ', 2)
      : [product.category, '']
    setCategoryParent(parentName)
    setCategoryChild(childName)
    setEditingId(product.id)
    setImageFile(null)
    setMessage('')
    setError('')

    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function uploadImage(): Promise<string | null> {
    if (!imageFile) return null

    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif',
    ]

    if (!allowedTypes.includes(imageFile.type)) {
      throw new Error('Please select a JPG, PNG, WEBP, or GIF image.')
    }

    if (imageFile.size > 5 * 1024 * 1024) {
      throw new Error('The image must be smaller than 5MB.')
    }

    const safeName = imageFile.name
      .toLowerCase()
      .replace(/[^a-z0-9.-]/g, '-')

    const filePath = `${crypto.randomUUID()}-${safeName}`

    const { error: uploadError } = await supabase.storage
      .from('store-products')
      .upload(filePath, imageFile, {
        cacheControl: '3600',
        upsert: false,
      })

    if (uploadError) throw uploadError

    const { data } = supabase.storage
      .from('store-products')
      .getPublicUrl(filePath)

    return data.publicUrl
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setError('')
    setMessage('')

    const name = form.name.trim()
    const category = categoryParent && categoryChild ? `${categoryParent} > ${categoryChild}` : ''
    const slug = form.slug.trim() || makeSlug(name)

    if (!name) {
      setError('Product name is required.')
      return
    }

    if (!category) {
      setError('Please enter a category.')
      return
    }

    if (!slug) {
      setError('Please enter a valid product slug.')
      return
    }

    if (
      !form.is_unlimited_stock &&
      (
        form.stock_quantity.trim() === '' ||
        !Number.isInteger(Number(form.stock_quantity)) ||
        Number(form.stock_quantity) < 0
      )
    ) {
      setError('Enter a valid stock quantity of zero or more.')
      return
    }

    const enteredPrices: Price[] = []

    for (const currency of CURRENCIES) {
      const value = form.prices[currency].trim()

      if (!value) continue

      const amount = Number(value)

      if (!Number.isFinite(amount) || amount < 0) {
        setError(`Enter a valid ${currency} price.`)
        return
      }

      enteredPrices.push({
        product_id: editingId ?? '',
        currency,
        amount,
      })
    }

    if (form.is_published && enteredPrices.length === 0) {
      setError('Add at least one currency price before publishing.')
      return
    }

    setSaving(true)

    try {
      const imageUrl = await uploadImage()

      const productPayload = {
        name,
        slug,
        description: form.description.trim(),
        category,
        stock_quantity: form.is_unlimited_stock
          ? null
          : Number(form.stock_quantity),
        is_unlimited_stock: form.is_unlimited_stock,
        is_published: form.is_published,
        ...(imageUrl ? { image_url: imageUrl } : {}),
      }

      let productId = editingId

      if (editingId) {
        const { error: updateError } = await supabase
          .from('store_products')
          .update(productPayload)
          .eq('id', editingId)

        if (updateError) throw updateError
      } else {
        const { data, error: insertError } = await supabase
          .from('store_products')
          .insert(productPayload)
          .select('id')
          .single()

        if (insertError) throw insertError
        productId = data.id
      }

      if (!productId) {
        throw new Error('Could not identify the saved product.')
      }

      const finalPrices = enteredPrices.map((price) => ({
        ...price,
        product_id: productId,
      }))

      if (finalPrices.length > 0) {
        const { error: priceError } = await supabase
          .from('store_prices')
          .upsert(finalPrices, {
            onConflict: 'product_id,currency',
          })

        if (priceError) throw priceError
      }

      const enteredCurrencies = finalPrices.map((price) => price.currency)

      const removedCurrencies = CURRENCIES.filter(
        (currency) => !enteredCurrencies.includes(currency),
      )

      if (removedCurrencies.length > 0) {
        const { error: deletePriceError } = await supabase
          .from('store_prices')
          .delete()
          .eq('product_id', productId)
          .in('currency', removedCurrencies)

        if (deletePriceError) throw deletePriceError
      }

      await loadProducts()
      resetForm()

      setMessage(
        editingId
          ? 'Product updated successfully.'
          : 'Product created successfully.',
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Something went wrong while saving.',
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleTogglePublish(product: Product) {
    setError('')
    setMessage('')

    const nextPublishedState = !product.is_published

    if (nextPublishedState) {
      const hasPrice = prices.some(
        (price) => price.product_id === product.id,
      )

      if (!hasPrice) {
        setError('Add at least one currency price before publishing.')
        return
      }
    }

    setPublishingId(product.id)

    try {
      const { error: updateError } = await supabase
        .from('store_products')
        .update({ is_published: nextPublishedState })
        .eq('id', product.id)

      if (updateError) throw updateError

      await loadProducts()

      setMessage(
        nextPublishedState
          ? `${product.name} published successfully.`
          : `${product.name} unpublished successfully.`,
      )
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not update the publishing status.',
      )
    } finally {
      setPublishingId(null)
    }
  }

  function handleDelete(product: Product) {
    setPendingDelete({ type: 'product', product })
  }

  async function confirmPendingDelete() {
    if (!pendingDelete || deleting) return

    setDeleting(true)
    setError('')
    setMessage('')

    try {
      if (pendingDelete.type === 'product') {
        const product = pendingDelete.product
        const { error: deleteError } = await supabase
          .from('store_products')
          .delete()
          .eq('id', product.id)

        if (deleteError) throw deleteError
        if (editingId === product.id) resetForm()
        setMessage(`"${product.name}" deleted successfully.`)
      } else {
        const category = pendingDelete.category
        const { error: deleteError } = await supabase
          .from('store_categories')
          .delete()
          .eq('id', category.id)

        if (deleteError) throw deleteError
        setMessage(`Category "${category.name}" deleted.`)
      }

      setPendingDelete(null)
      await loadProducts()
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'The item could not be deleted.',
      )
    } finally {
      setDeleting(false)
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
          <Link className="owner-nav-link active" to="/owner/store">
            Store
          </Link>
          <Link className="owner-nav-link" to="/owner/discounts">
            Discounts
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
            <p className="owner-dashboard-eyebrow">AZUREX CONTROL CENTER</p>
            <h1>Store Manager</h1>
            <p>Manage virtual products, categories, prices, and stock.</p>
          </div>
          <span className="owner-secure-label">OWNER ACCESS</span>
        </header>

        {message && <p className="store-message">{message}</p>}
        {error && <p className="store-error">{error}</p>}

        <section className="store-category-manager">
          <div className="store-products-heading">
            <div>
              <h2>
                Store Categories
              </h2>
              <p>Organise your store into main categories and subcategories.</p>
            </div>
            <div className="store-category-heading-actions">
              <span className="store-category-total">{categories.filter((item) => !item.parent_id).length} MAIN CATEGORIES</span>
            </div>
          </div>

          <form className="store-category-add" onSubmit={handleAddCategory}>
            <input value={newCategory} onChange={(event) => setNewCategory(event.target.value)} placeholder="New main category (e.g. Survival)" maxLength={60} required />
            <button type="submit" disabled={categorySaving}>{categorySaving ? 'ADDING...' : 'ADD CATEGORY'}</button>
          </form>

          <form className="store-category-add store-subcategory-add" onSubmit={handleAddSubcategory}>
            <select value={subcategoryParentId} onChange={(event) => setSubcategoryParentId(event.target.value)} required>
              <option value="">Choose parent category</option>
              {categories.filter((item) => !item.parent_id).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
            <input value={newSubcategory} onChange={(event) => setNewSubcategory(event.target.value)} placeholder="New subcategory (e.g. Crate Keys)" maxLength={60} required />
            <button type="submit" disabled={categorySaving || !subcategoryParentId}>{categorySaving ? 'ADDING...' : 'ADD SUBCATEGORY'}</button>
          </form>

        <div className="store-category-tree">
          {categories
            .filter((item) => !item.parent_id)
            .map((parent) => {
              const children = categories.filter(
                (item) => item.parent_id === parent.id,
              )

              const parentProductCount = products.filter(
                (product) =>
                  product.category === parent.name ||
                  product.category.startsWith(`${parent.name} > `),
              ).length

              const isCollapsed = !expandedCategoryIds.includes(parent.id)

              return (
                <article className="store-category-parent" key={parent.id}>
                  <div className="store-category-parent-heading">
                    <button
                      type="button"
                      className="store-category-collapse"
                      onClick={() => toggleCategory(parent.id)}
                      aria-expanded={!isCollapsed}
                    >
                      <span className="store-category-arrow">
                        {isCollapsed ? '▶' : '▼'}
                      </span>

                      <span className="store-category-title">
                        <strong>{parent.name}</strong>
                        <small>
                          {parentProductCount} product(s) across this category
                        </small>
                      </span>
                    </button>

                    <div className="store-category-actions">
                      <button
                        type="button"
                        onClick={() => handleRenameCategory(parent)}
                      >
                        RENAME
                      </button>

                      <button
                        type="button"
                        className="store-category-delete"
                        onClick={() => handleDeleteCategory(parent)}
                      >
                        DELETE
                      </button>
                    </div>
                  </div>

                  {!isCollapsed && (
                    <>
                      {children.length > 0 ? (
                        <div className="store-category-children">
                          {children.map((child) => {
                            const path = `${parent.name} > ${child.name}`

                            const count = products.filter(
                              (product) => product.category === path,
                            ).length

                            return (
                              <div className="store-category-child" key={child.id}>
                                <div>
                                  <span>↳</span>
                                  <strong>{child.name}</strong>
                                  <small>{count} product(s)</small>
                                </div>

                                <div className="store-category-actions">
                                  <button
                                    type="button"
                                    onClick={() => handleRenameCategory(child)}
                                  >
                                    RENAME
                                  </button>

                                  <button
                                    type="button"
                                    className="store-category-delete"
                                    onClick={() => handleDeleteCategory(child)}
                                  >
                                    DELETE
                                  </button>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      ) : (
                        <p className="store-category-no-children">
                          No subcategories yet. Add one above.
                        </p>
                      )}
                    </>
                  )}
                </article>
              )
            })}
        </div>
        </section>

        <section className="store-membership-presets">
          <div className="store-membership-presets-heading">
            <div>
              <span>AZUREX COMMUNITY EXCLUSIVE</span>
              <h2>Membership Templates</h2>
              <p>
                Choose a premade membership design. Each template loads into
                the product editor, where you can customize it before saving.
              </p>
            </div>
            <strong>EDITABLE PRESETS</strong>
          </div>

          <div className="store-membership-presets-grid">
            {MEMBERSHIP_PRESETS.map((preset) => (
              <article
                className={`store-membership-preset-card ${preset.tier.toLowerCase()}`}
                key={preset.tier}
              >
                <span className="store-membership-preset-tier">
                  {preset.tier.toUpperCase()} MEMBERSHIP
                </span>

                <h3>{preset.name}</h3>

                <p>
                  Lifetime access · One-time payment · Owner-verified activation
                </p>

                <button
                  type="button"
                  onClick={() => applyMembershipPreset(preset)}
                >
                  USE THIS TEMPLATE
                </button>
              </article>
            ))}
          </div>
        </section>


<section className="store-membership-presets">
  <div className="store-membership-presets-heading">
    <div>
      <span>AZUREX COMMUNITY EXCLUSIVE</span>
      <h2>PREMADE MEMBERSHIP SETUPS</h2>
      <p>
        Choose a membership tier to load a complete editable product
        setup into the product editor.
      </p>
    </div>
    <strong>3 READY-MADE SETUPS</strong>
  </div>

  <div className="store-membership-presets-grid">
    {MEMBERSHIP_PRESETS.map((preset) => (
      <article
        className={`store-membership-preset-card ${preset.tier.toLowerCase()}`}
        key={preset.tier}
      >
        <span className="store-membership-preset-tier">
          {preset.tier.toUpperCase()} TIER
        </span>

        <h3>{preset.name}</h3>

        <div className="store-membership-preset-prices">
          <strong>LKR {Number(preset.lkr).toLocaleString('en-LK')}</strong>
          <span>USD {preset.usd}</span>
        </div>

        <ul>
          {preset.tier === 'Bronze' && (
            <>
              <li>Exclusive Bronze role</li>
              <li>Member announcements</li>
              <li>In-game recognition</li>
            </>
          )}

          {preset.tier === 'Silver' && (
            <>
              <li>All Bronze benefits</li>
              <li>Priority community support</li>
              <li>Silver-exclusive events</li>
            </>
          )}

          {preset.tier === 'Gold' && (
            <>
              <li>All Silver benefits</li>
              <li>Priority support</li>
              <li>Gold-exclusive privileges</li>
            </>
          )}
        </ul>

        <span className="store-membership-preset-lifetime">
          ONE-TIME PAYMENT · LIFETIME
        </span>

        <button
          type="button"
          onClick={() => applyMembershipPreset(preset)}
        >
          USE THIS SETUP
        </button>
      </article>
    ))}
  </div>
</section>


        <section className="store-editor">
          <div className="store-editor-heading">
            <div>
              <h2>{editingId ? 'Edit Product' : 'Add New Product'}</h2>
              <p>Create and manage AzureX virtual items.</p>
            </div>
            {editingId && (
              <button type="button" onClick={resetForm}>
                Cancel Editing
              </button>
            )}
          </div>

          <form onSubmit={handleSave} className="store-form">
            <div className="store-form-grid">
              <label>
                Product Name
                <input
                  value={form.name}
                  onChange={(event) => {
                    const name = event.target.value
                    setForm((current) => ({
                      ...current,
                      name,
                      slug: editingId ? current.slug : makeSlug(name),
                    }))
                  }}
                  placeholder="Example: VIP Rank"
                  required
                />
              </label>

              <label>
                Product Slug
                <input
                  value={form.slug}
                  onChange={(event) =>
                    updateField('slug', makeSlug(event.target.value))
                  }
                  placeholder="vip-rank"
                  required
                />
              </label>

              <label>
                Main Category
                <select value={categoryParent} onChange={(event) => { setCategoryParent(event.target.value); setCategoryChild(''); updateField('category', '') }} required>
                  <option value="">Select a game mode</option>
                  {categories.filter((item) => !item.parent_id).map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}
                </select>
              </label>

              <label>
                Subcategory
                <select value={categoryChild} onChange={(event) => { setCategoryChild(event.target.value); updateField('category', categoryParent && event.target.value ? `${categoryParent} > ${event.target.value}` : '') }} required disabled={!categoryParent}>
                  <option value="">Select a subcategory</option>
                  {categories.filter((item) => item.parent_id === categories.find((parent) => !parent.parent_id && parent.name === categoryParent)?.id).map((item) => <option key={item.id} value={item.name}>{item.name}</option>)}
                </select>
                <small>Choose a game mode first, then its subcategory.</small>
              </label>

              <label>
                Product Image
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(event) =>
                    setImageFile(event.target.files?.[0] ?? null)
                  }
                />
                <small>JPG, PNG, WEBP, or GIF. Maximum 5MB.</small>
              </label>
            </div>

            <label>
              Description
              <textarea
                value={form.description}
                onChange={(event) =>
                  updateField('description', event.target.value)
                }
                rows={4}
                placeholder="Describe what the player receives..."
              />
            </label>

            <div className="store-stock-options">
              <label className="store-checkbox">
                <input
                  type="checkbox"
                  checked={form.is_unlimited_stock}
                  onChange={(event) =>
                    updateField('is_unlimited_stock', event.target.checked)
                  }
                />
                Unlimited stock
              </label>

              {!form.is_unlimited_stock && (
                <label>
                  Stock Quantity
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={form.stock_quantity}
                    onChange={(event) =>
                      updateField('stock_quantity', event.target.value)
                    }
                    required
                  />
                </label>
              )}
            </div>

            <h3>Product Prices</h3>
            <p className="store-help">
              Set the actual price for each currency. Leave unused currencies empty.
            </p>

            <div className="store-price-grid">
              {CURRENCIES.map((currency) => (
                <label key={currency}>
                  {currency}
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.prices[currency]}
                    onChange={(event) =>
                      updatePrice(currency, event.target.value)
                    }
                    placeholder="0.00"
                  />
                </label>
              ))}
            </div>

            <button
              className="store-save-button"
              type="submit"
              disabled={saving}
            >
              {saving
                ? 'SAVING...'
                : editingId
                  ? 'SAVE CHANGES'
                  : 'CREATE PRODUCT'}
            </button>
          </form>
        </section>

        <section className="store-products-section">
          <div className="store-products-heading">
            <div>
              <h2>Products</h2>
              <p>{products.length} product(s) in your store</p>
            </div>
            <button type="button" onClick={() => loadProducts()}>
              Refresh
            </button>
          </div>

          {products.length === 0 ? (
            <div className="store-empty">
              <h3>No products yet</h3>
              <p>Create your first virtual product using the form above.</p>
            </div>
          ) : (
            <div className="store-product-list">
              {products.map((product) => {
                const productPrices = prices.filter(
                  (price) => price.product_id === product.id,
                )

                return (
                  <article className="store-product-card" key={product.id}>
                    {product.image_url ? (
                      <img src={product.image_url} alt={product.name} />
                    ) : (
                      <div className="store-product-placeholder">AZUREX</div>
                    )}

                    <div className="store-product-info">
                      <div className="store-product-title">
                        <h3>{product.name}</h3>
                        <span
                          className={
                            product.is_published ? 'published' : 'unpublished'
                          }
                        >
                          {product.is_published ? 'PUBLISHED' : 'DRAFT'}
                        </span>
                      </div>

                      <p>{product.category}</p>
                      <p className="store-product-description">
                        {product.description || 'No description provided.'}
                      </p>

                      <p className="store-product-stock">
                        {product.is_unlimited_stock
                          ? 'Unlimited stock'
                          : `${product.stock_quantity ?? 0} in stock`}
                      </p>

                      <div className="store-product-prices">
                        {productPrices.length > 0
                          ? productPrices.map((price) => (
                              <span key={price.currency}>
                                {price.currency} {Number(price.amount).toFixed(2)}
                              </span>
                            ))
                          : <span>No prices set</span>}
                      </div>

                      <div className="store-product-actions">
                        <button
                          type="button"
                          onClick={() => handleTogglePublish(product)}
                          disabled={publishingId === product.id}
                          className={
                            product.is_published
                              ? 'store-unpublish-button'
                              : 'store-publish-button'
                          }
                        >
                          {publishingId === product.id
                            ? 'PLEASE WAIT...'
                            : product.is_published
                              ? 'UNPUBLISH'
                              : 'PUBLISH'}
                        </button>

                        <button
                          type="button"
                          onClick={() => startEditing(product)}
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          className="store-delete-button"
                          onClick={() => handleDelete(product)}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      </section>

      {pendingDelete && (
        <div
          className="store-confirm-backdrop"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !deleting) {
              setPendingDelete(null)
            }
          }}
        >
          <section
            className="store-confirm-modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="store-confirm-title"
            aria-describedby="store-confirm-description"
          >
            <div className="store-confirm-icon">!</div>
            <p className="store-confirm-eyebrow">CONFIRM DELETION</p>
            <h2 id="store-confirm-title">
              {pendingDelete.type === 'product'
                ? 'Delete this product?'
                : pendingDelete.category.parent_id ? 'Delete this subcategory?' : 'Delete this main category?'}
            </h2>
            <p id="store-confirm-description">
              {pendingDelete.type === 'product'
                ? `You are about to permanently delete "${pendingDelete.product.name}" and its related price records. This action cannot be undone.`
                : `You are about to permanently delete the "${pendingDelete.category.name}" category. This action cannot be undone.`}
            </p>
            <div className="store-confirm-actions">
              <button
                type="button"
                className="store-confirm-cancel"
                onClick={() => setPendingDelete(null)}
                disabled={deleting}
              >
                CANCEL
              </button>
              <button
                type="button"
                className="store-confirm-delete"
                onClick={confirmPendingDelete}
                disabled={deleting}
              >
                {deleting ? 'DELETING...' : 'YES, DELETE'}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  )
}
  