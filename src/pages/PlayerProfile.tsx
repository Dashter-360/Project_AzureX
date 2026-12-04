import { useEffect, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import type { User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import './PlayerProfile.css'

const AVATAR_BUCKET = 'player-avatars'

export default function PlayerProfile() {
  const navigate = useNavigate()
  const [user, setUser] = useState<User | null>(null)
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [changingPassword, setChangingPassword] = useState(false)
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  useEffect(() => {
    let active = true
    const loadProfile = async () => {
      const { data, error: userError } = await supabase.auth.getUser()
      if (!active) return
      if (userError || !data.user) {
        navigate('/login', { replace: true })
        return
      }
      const currentUser = data.user
      const metadata = currentUser.user_metadata ?? {}
      setUser(currentUser)
      setUsername(metadata.username || '')
      setDisplayName(metadata.display_name || metadata.username || '')
      setAvatarUrl(metadata.avatar_url || '')
      setLoading(false)
    }
    void loadProfile()
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return
      if (!session?.user) navigate('/login', { replace: true })
      else setUser(session.user)
    })
    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [navigate])

  const handleAvatar = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file || !user) return
    setError('')
    setSuccess('')
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file.')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Your profile picture must be 2 MB or smaller.')
      return
    }
    setUploading(true)
    const extension = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg'
    const path = `${user.id}/avatar-${Date.now()}.${extension}`
    try {
      const { error: uploadError } = await supabase.storage
        .from(AVATAR_BUCKET)
        .upload(path, file, { upsert: true, contentType: file.type })
      if (uploadError) throw uploadError
      const { data } = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path)
      const nextAvatarUrl = data.publicUrl
      const { data: updated, error: updateError } = await supabase.auth.updateUser({
        data: { avatar_url: nextAvatarUrl },
      })
      if (updateError) throw updateError
      setAvatarUrl(nextAvatarUrl)
      if (updated.user) setUser(updated.user)
      setSuccess('Profile picture updated successfully.')
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Could not upload your profile picture.')
    } finally {
      setUploading(false)
    }
  }

  const saveProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!user) return
    const cleanUsername = username.trim()
    const cleanDisplayName = displayName.trim()
    setError('')
    setSuccess('')
    if (cleanUsername.length < 3 || cleanUsername.length > 24) {
      setError('Username must be between 3 and 24 characters.')
      return
    }
    if (!cleanDisplayName) {
      setError('Please enter a display name.')
      return
    }
    setSaving(true)
    const { data, error: updateError } = await supabase.auth.updateUser({
      data: { username: cleanUsername, display_name: cleanDisplayName },
    })
    setSaving(false)
    if (updateError) {
      setError(updateError.message)
      return
    }
    if (data.user) setUser(data.user)
    setSuccess('Your profile has been saved.')
  }

  const changePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setSuccess('')
    if (newPassword.length < 8) {
      setError('Your new password must contain at least 8 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      setError('Your passwords do not match.')
      return
    }
    setChangingPassword(true)
    const { error: passwordError } = await supabase.auth.updateUser({ password: newPassword })
    setChangingPassword(false)
    if (passwordError) {
      setError(passwordError.message)
      return
    }
    setNewPassword('')
    setConfirmPassword('')
    setSuccess('Your password has been changed.')
  }

  if (loading || !user) {
    return <main className="player-profile-loading"><span className="player-profile-spinner" /><p>LOADING YOUR PROFILE...</p></main>
  }

  const initial = (displayName || username || user.email || 'P').slice(0, 1).toUpperCase()
  const createdAt = user.created_at
    ? new Date(user.created_at).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })
    : 'Unavailable'

  return (
    <main className="player-profile-page">
      <header className="player-profile-header">
        <Link to="/" className="player-profile-logo"><img src="/images/azurex-logo.png" alt="AzureX Paradise" /></Link>
        <nav><Link to="/dashboard">DASHBOARD</Link><Link to="/store">STORE</Link></nav>
      </header>

      <section className="player-profile-content">
        <span className="player-profile-eyebrow">AZUREX NETWORK / ACCOUNT SETTINGS</span>
        <h1>PLAYER <span>PROFILE.</span></h1>
        <p className="player-profile-intro">Manage your player identity and keep your account details up to date.</p>

        <div className="player-profile-grid">
          <section className="player-profile-panel player-profile-picture-panel">
            <span className="player-profile-eyebrow">YOUR IDENTITY</span>
            <div className="player-profile-avatar">{avatarUrl ? <img src={avatarUrl} alt="Your profile" /> : initial}</div>
            <h2>{displayName || username || 'AzureX Player'}</h2>
            <p>{user.email}</p>
            <label className="player-profile-upload">
              {uploading ? 'UPLOADING...' : 'UPLOAD PICTURE'}
              <input type="file" accept="image/*" onChange={handleAvatar} disabled={uploading} />
            </label>
            <small>JPG, PNG, GIF or WEBP · Maximum 2 MB</small>
          </section>

          <section className="player-profile-panel">
            <span className="player-profile-eyebrow">PUBLIC PLAYER DETAILS</span>
            <h2>EDIT PROFILE</h2>
            <form className="player-profile-form" onSubmit={saveProfile}>
              <label><span>PLAYER USERNAME</span><input value={username} onChange={event => setUsername(event.target.value)} minLength={3} maxLength={24} required /></label>
              <label><span>DISPLAY NAME</span><input value={displayName} onChange={event => setDisplayName(event.target.value)} maxLength={40} required /></label>
              <label><span>EMAIL ADDRESS</span><input value={user.email || ''} readOnly /></label>
              <button type="submit" disabled={saving}>{saving ? 'SAVING...' : 'SAVE PROFILE'} <b>↗</b></button>
            </form>
          </section>

          <section className="player-profile-panel">
            <span className="player-profile-eyebrow">ACCOUNT SECURITY</span>
            <h2>CHANGE PASSWORD</h2>
            <form className="player-profile-form" onSubmit={changePassword}>
              <label><span>NEW PASSWORD</span><input type="password" value={newPassword} onChange={event => setNewPassword(event.target.value)} minLength={8} autoComplete="new-password" placeholder="At least 8 characters" required /></label>
              <label><span>CONFIRM NEW PASSWORD</span><input type="password" value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} minLength={8} autoComplete="new-password" placeholder="Enter it again" required /></label>
              <button type="submit" disabled={changingPassword}>{changingPassword ? 'UPDATING...' : 'UPDATE PASSWORD'} <b>↗</b></button>
            </form>
          </section>

          <section className="player-profile-panel player-profile-account-panel">
            <span className="player-profile-eyebrow">ACCOUNT INFORMATION</span>
            <h2>YOUR AZUREX ACCOUNT</h2>
            <div><span>MEMBER SINCE</span><strong>{createdAt}</strong></div>
            <div><span>ACCOUNT ID</span><strong className="player-profile-id">{user.id}</strong></div>
            <Link to="/dashboard" className="player-profile-back">BACK TO DASHBOARD <b>↗</b></Link>
          </section>
        </div>
        {(error || success) && <p className={`player-profile-feedback ${error ? 'error' : 'success'}`} role={error ? 'alert' : 'status'}>{error || success}</p>}
        <footer className="player-profile-footer">© {new Date().getFullYear()} AZUREX NETWORK <span>BUILT FOR THE COMMUNITY.</span></footer>
      </section>
    </main>
  )
}
