
import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import './Owner.css'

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

const CURRENCIES = ['LKR', 'USD', 'EUR', 'GBP', 'INR', 'AUD', 'CAD']

const emptyForm = {
  bank_name: '',
  account_name: '',
  account_number: '',
  branch: '',
  currency: 'LKR',
  is_active: true,
  sort_order: 0,
}

export default function BankAccountsManager() {
  const navigate = useNavigate()

  const [accounts, setAccounts] = useState<BankAccount[]>([])
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const loadAccounts = useCallback(async () => {
    const { data, error } = await supabase
      .from('store_bank_accounts')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('bank_name', { ascending: true })

    if (error) throw error
    setAccounts((data ?? []) as BankAccount[])
  }, [])

  useEffect(() => {
    let active = true

    async function checkOwner() {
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

      try {
        await loadAccounts()
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Could not load accounts.')
        }
      }

      if (active) setLoading(false)
    }

    checkOwner()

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
  }, [navigate, loadAccounts])

  function resetForm() {
    setForm(emptyForm)
    setEditingId(null)
    setLogoFile(null)

    const fileInput = document.getElementById(
      'bank-logo-input',
    ) as HTMLInputElement | null

    if (fileInput) fileInput.value = ''
  }

  function editAccount(account: BankAccount) {
    setEditingId(account.id)
    setForm({
      bank_name: account.bank_name,
      account_name: account.account_name,
      account_number: account.account_number,
      branch: account.branch ?? '',
      currency: account.currency,
      is_active: account.is_active,
      sort_order: account.sort_order,
    })
    setLogoFile(null)
    setMessage('')
    setError('')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSaving(true)
    setMessage('')
    setError('')

    try {
      let logoUrl: string | null = null

      if (editingId) {
        logoUrl =
          accounts.find((account) => account.id === editingId)?.logo_url ?? null
      }

      if (logoFile) {
        if (!logoFile.type.startsWith('image/')) {
          throw new Error('Please select an image file for the bank logo.')
        }

        if (logoFile.size > 3 * 1024 * 1024) {
          throw new Error('The bank logo must be smaller than 3 MB.')
        }

        const extension = logoFile.name.split('.').pop() || 'png'
        const filePath = `${crypto.randomUUID()}.${extension}`

        const { error: uploadError } = await supabase.storage
          .from('bank-logos')
          .upload(filePath, logoFile, {
            cacheControl: '3600',
            upsert: false,
          })

        if (uploadError) throw uploadError

        const { data: publicUrlData } = supabase.storage
          .from('bank-logos')
          .getPublicUrl(filePath)

        logoUrl = publicUrlData.publicUrl
      }

      const accountData = {
        bank_name: form.bank_name.trim(),
        account_name: form.account_name.trim(),
        account_number: form.account_number.trim(),
        branch: form.branch.trim() || null,
        currency: form.currency,
        logo_url: logoUrl,
        is_active: form.is_active,
        sort_order: Number(form.sort_order) || 0,
        updated_at: new Date().toISOString(),
      }

      if (editingId) {
        const { error: updateError } = await supabase
          .from('store_bank_accounts')
          .update(accountData)
          .eq('id', editingId)

        if (updateError) throw updateError
        setMessage('Bank account updated successfully.')
      } else {
        const { error: insertError } = await supabase
          .from('store_bank_accounts')
          .insert(accountData)

        if (insertError) throw insertError
        setMessage('Bank account added successfully.')
      }

      resetForm()
      await loadAccounts()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save bank account.')
    } finally {
      setSaving(false)
    }
  }

  async function toggleActive(account: BankAccount) {
    setSaving(true)
    setMessage('')
    setError('')

    const { error: updateError } = await supabase
      .from('store_bank_accounts')
      .update({
        is_active: !account.is_active,
        updated_at: new Date().toISOString(),
      })
      .eq('id', account.id)

    if (updateError) {
      setError(updateError.message)
    } else {
      setMessage(
        account.is_active
          ? 'Bank account deactivated.'
          : 'Bank account activated.',
      )
      await loadAccounts()
    }

    setSaving(false)
  }

  async function deleteAccount(account: BankAccount) {
    const confirmed = window.confirm(
      `Delete the ${account.bank_name} account ending ${account.account_number.slice(-4)}?`,
    )

    if (!confirmed) return

    setSaving(true)
    setMessage('')
    setError('')

    const { error: deleteError } = await supabase
      .from('store_bank_accounts')
      .delete()
      .eq('id', account.id)

    if (deleteError) {
      setError(deleteError.message)
    } else {
      setMessage('Bank account deleted.')
      if (editingId === account.id) resetForm()
      await loadAccounts()
    }

    setSaving(false)
  }

  if (loading) {
    return (
      <main className="owner-page">
        <p className="orders-muted">Loading bank accounts...</p>
      </main>
    )
  }

  return (
    <main className="owner-page">
      <section className="owner-content">
        <header className="owner-header">
          <div>
            <p className="owner-eyebrow">AZUREX CONTROL CENTER</p>
            <h1>Bank Accounts</h1>
            <p>Manage the bank details shown to customers during checkout.</p>
          </div>
          <span className="owner-secure-label">OWNER ACCESS</span>
        </header>

        <p>
          <Link to="/owner/orders">← Back to Orders</Link>
        </p>

        {message && <p className="store-message">{message}</p>}
        {error && <p className="store-error">{error}</p>}

        <section className="orders-panel">
          <div className="orders-heading">
            <div>
              <h2>{editingId ? 'Edit Bank Account' : 'Add Bank Account'}</h2>
              <p>Add the account details customers should use for bank transfers.</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="bank-account-form">
            <label>
              Bank Name
              <input
                required
                value={form.bank_name}
                onChange={(event) =>
                  setForm({ ...form, bank_name: event.target.value })
                }
                placeholder="e.g. Commercial Bank"
              />
            </label>

            <label>
              Account Holder Name
              <input
                required
                value={form.account_name}
                onChange={(event) =>
                  setForm({ ...form, account_name: event.target.value })
                }
                placeholder="Name registered on the bank account"
              />
            </label>

            <label>
              Account Number
              <input
                required
                value={form.account_number}
                onChange={(event) =>
                  setForm({ ...form, account_number: event.target.value })
                }
                placeholder="Enter account number"
              />
            </label>

            <label>
              Branch
              <input
                value={form.branch}
                onChange={(event) =>
                  setForm({ ...form, branch: event.target.value })
                }
                placeholder="e.g. Colombo"
              />
            </label>

            <label>
              Currency
              <select
                value={form.currency}
                onChange={(event) =>
                  setForm({ ...form, currency: event.target.value })
                }
              >
                {CURRENCIES.map((currency) => (
                  <option key={currency} value={currency}>
                    {currency}
                  </option>
                ))}
              </select>
            </label>

            <label>
              Display Order
              <input
                type="number"
                value={form.sort_order}
                onChange={(event) =>
                  setForm({ ...form, sort_order: Number(event.target.value) })
                }
              />
            </label>

            <label>
              Bank Logo
              <input
                id="bank-logo-input"
                type="file"
                accept="image/*"
                onChange={(event) =>
                  setLogoFile(event.target.files?.[0] ?? null)
                }
              />
              <small>Image files only. Maximum size: 3 MB.</small>
            </label>

            <label className="bank-account-checkbox">
              <input
                type="checkbox"
                checked={form.is_active}
                onChange={(event) =>
                  setForm({ ...form, is_active: event.target.checked })
                }
              />
              Show this account to customers
            </label>

            <div className="bank-account-actions">
              <button type="submit" disabled={saving}>
                {saving
                  ? 'Saving...'
                  : editingId
                    ? 'Save Changes'
                    : 'Add Bank Account'}
              </button>

              {editingId && (
                <button type="button" onClick={resetForm} disabled={saving}>
                  Cancel Edit
                </button>
              )}
            </div>
          </form>
        </section>

        <section className="orders-panel">
          <div className="orders-heading">
            <div>
              <h2>Saved Bank Accounts</h2>
              <p>{accounts.length} account(s)</p>
            </div>

            <button
              type="button"
              className="orders-refresh-button"
              disabled={saving}
              onClick={() => loadAccounts().catch((err) =>
                setError(err instanceof Error ? err.message : 'Refresh failed.'),
              )}
            >
              ↻ Refresh
            </button>
          </div>

          {accounts.length === 0 ? (
            <div className="store-empty">
              <h3>No bank accounts yet</h3>
              <p>Add your first bank account using the form above.</p>
            </div>
          ) : (
            <div className="orders-table-wrap">
              <table className="orders-table">
                <thead>
                  <tr>
                    <th>Bank</th>
                    <th>Account Holder</th>
                    <th>Account Number</th>
                    <th>Currency</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {accounts.map((account) => (
                    <tr key={account.id}>
                      <td>
                        <div className="bank-account-bank">
                          {account.logo_url && (
                            <img src={account.logo_url} alt="" />
                          )}
                          <strong>{account.bank_name}</strong>
                        </div>
                      </td>
                      <td>{account.account_name}</td>
                      <td>{account.account_number}</td>
                      <td>{account.currency}</td>
                      <td>
                        <span
                          className={`orders-status ${account.is_active ? 'paid' : 'cancelled'}`}
                        >
                          {account.is_active ? 'ACTIVE' : 'INACTIVE'}
                        </span>
                      </td>
                      <td>
                        <div className="bank-account-row-actions">
                          <button
                            type="button"
                            className="orders-view-button"
                            onClick={() => editAccount(account)}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="orders-view-button"
                            disabled={saving}
                            onClick={() => toggleActive(account)}
                          >
                            {account.is_active ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            className="orders-view-button"
                            disabled={saving}
                            onClick={() => deleteAccount(account)}
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </section>
    </main>
  )
}
