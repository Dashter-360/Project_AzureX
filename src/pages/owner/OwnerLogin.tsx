
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabase'
import './Owner.css'

export default function OwnerLogin() {
  const navigate = useNavigate()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setLoading(true)

    try {
      const { error: loginError } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (loginError) {
        throw loginError
      }

      const { data: isOwner, error: ownerError } =
        await supabase.rpc('is_owner')

      if (ownerError || isOwner !== true) {
        await supabase.auth.signOut()
        throw new Error('This account does not have owner access.')
      }

      navigate('/owner/dashboard', { replace: true })
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Login failed. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="owner-login-page">
      <form className="owner-login-card" onSubmit={handleLogin}>
        <div className="owner-login-brand">AZUREX</div>

        <p className="owner-login-label">PRIVATE MANAGEMENT</p>
        <h1>Owner Login</h1>
        <p className="owner-login-description">
          Sign in to access the AzureX management dashboard.
        </p>

        <label htmlFor="owner-email">Email address</label>
        <input
          id="owner-email"
          type="email"
          autoComplete="username"
          placeholder="Enter your email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          required
        />

        <label htmlFor="owner-password">Password</label>
        <input
          id="owner-password"
          type="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />

        {error && <p className="owner-login-error">{error}</p>}

        <button type="submit" disabled={loading}>
          {loading ? 'SIGNING IN...' : 'SIGN IN'}
        </button>

        <a className="owner-back-link" href="/">
          ← Back to AzureX website
        </a>
      </form>
    </main>
  )
}
