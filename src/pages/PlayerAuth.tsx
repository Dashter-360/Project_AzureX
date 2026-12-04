import { type FormEvent, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'

type AuthMode = 'login' | 'register'

export default function PlayerAuth() {
  const navigate = useNavigate()
  const [mode, setMode] = useState<AuthMode>('login')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode)
    setError('')
    setMessage('')
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setMessage('')

    const cleanEmail = email.trim().toLowerCase()

    if (!cleanEmail || !password) {
      setError('Please enter your email and password.')
      return
    }

    if (mode === 'register') {
      const cleanUsername = username.trim()

      if (cleanUsername.length < 3) {
        setError('Your username must contain at least 3 characters.')
        return
      }

      if (password.length < 8) {
        setError('Your password must contain at least 8 characters.')
        return
      }

      if (password !== confirmPassword) {
        setError('Your passwords do not match.')
        return
      }
    }

    setLoading(true)

    try {
      if (mode === 'login') {
        const { error: loginError } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        })

        if (loginError) throw loginError
        navigate('/dashboard', { replace: true })
        return
      }

      const { data, error: registerError } = await supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            username: username.trim(),
            display_name: username.trim(),
          },
        },
      })

      if (registerError) throw registerError

      if (data.session) {
        navigate('/dashboard', { replace: true })
        return
      }

      setMessage(
        'Your account has been created. Check your email for a confirmation link before logging in.'
      )
      setMode('login')
      setPassword('')
      setConfirmPassword('')
    } catch (authError) {
      const authMessage =
        authError instanceof Error
          ? authError.message
          : 'Authentication failed. Please try again.'
      setError(authMessage)
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="player-auth-page">
      <div className="player-auth-glow player-auth-glow-one" />
      <div className="player-auth-glow player-auth-glow-two" />

      <Link to="/" className="player-auth-back">
        <span aria-hidden="true">←</span> BACK TO AZUREX
      </Link>

      <section className="player-auth-card">
        <Link to="/" className="player-auth-brand" aria-label="AzureX home">
          <img src="/images/azurex-logo.png" alt="AzureX Paradise" />
        </Link>

        <span className="player-auth-eyebrow">AZUREX NETWORK ACCOUNT</span>
        <h1>{mode === 'login' ? 'WELCOME BACK.' : 'JOIN THE REALM.'}</h1>
        <p className="player-auth-intro">
          {mode === 'login'
            ? 'Log in to your AzureX player account.'
            : 'Create your account and become part of AzureX.'}
        </p>

        <div className="player-auth-tabs" role="tablist" aria-label="Account access">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={mode === 'login' ? 'active' : ''}
            onClick={() => switchMode('login')}
          >
            LOGIN
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={mode === 'register' ? 'active' : ''}
            onClick={() => switchMode('register')}
          >
            REGISTER
          </button>
        </div>

        <form className="player-auth-form" onSubmit={handleSubmit}>
          {mode === 'register' && (
            <label>
              <span>PLAYER USERNAME</span>
              <input
                type="text"
                value={username}
                onChange={event => setUsername(event.target.value)}
                placeholder="Choose a username"
                autoComplete="username"
                minLength={3}
                maxLength={24}
                required
              />
            </label>
          )}

          <label>
            <span>EMAIL ADDRESS</span>
            <input
              type="email"
              value={email}
              onChange={event => setEmail(event.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              required
            />
          </label>

          <label>
            <span>PASSWORD</span>
            <div className="player-auth-password-wrap">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={event => setPassword(event.target.value)}
                placeholder={mode === 'register' ? 'At least 8 characters' : 'Enter your password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                minLength={mode === 'register' ? 8 : undefined}
                required
              />
              <button
                type="button"
                className="player-auth-show-password"
                onClick={() => setShowPassword(value => !value)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? 'HIDE' : 'SHOW'}
              </button>
            </div>
          </label>

          {mode === 'register' && (
            <label>
              <span>CONFIRM PASSWORD</span>
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={event => setConfirmPassword(event.target.value)}
                placeholder="Enter your password again"
                autoComplete="new-password"
                required
              />
            </label>
          )}

          {error && <p className="player-auth-feedback error" role="alert">{error}</p>}
          {message && <p className="player-auth-feedback success" role="status">{message}</p>}

          <button className="player-auth-submit" type="submit" disabled={loading}>
            {loading
              ? 'PLEASE WAIT...'
              : mode === 'login'
                ? 'LOGIN TO AZUREX'
                : 'CREATE ACCOUNT'}
            {!loading && <span aria-hidden="true">↗</span>}
          </button>
        </form>

        <p className="player-auth-switch">
          {mode === 'login' ? "Don't have an account?" : 'Already have an account?'}{' '}
          <button
            type="button"
            onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}
          >
            {mode === 'login' ? 'Register' : 'Login'}
          </button>
        </p>
      </section>

      <p className="player-auth-footer">© {new Date().getFullYear()} AZUREX NETWORK</p>
    </main>
  )
}
