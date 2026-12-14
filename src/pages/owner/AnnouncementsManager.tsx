
import { useEffect, useState } from 'react'
import type { ChangeEvent, FormEvent } from 'react'
import { supabase } from '../../lib/supabase'
import RichTextEditor from '../../components/RichTextEditor'
import RichContent from '../../components/RichContent'
import { richTextToPlainText } from '../../lib/richContent'
import './Owner.css'

type Announcement = {
  id: string
  title: string
  content: string
  category: 'general' | 'update' | 'maintenance' | 'event'
  is_published: boolean
  image_url: string | null
  image_path: string | null
  created_at: string
  updated_at: string
}

const BUCKET = 'announcement-images'
const MAX_IMAGE_SIZE = 5 * 1024 * 1024

const emptyForm = {
  title: '',
  content: '',
  category: 'general' as Announcement['category'],
}

export default function AnnouncementsManager() {
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState<string | null>(null)

  const [selectedImage, setSelectedImage] = useState<File | null>(null)
  const [removeImage, setRemoveImage] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [currentImageUrl, setCurrentImageUrl] = useState<string | null>(null)
  const [currentImagePath, setCurrentImagePath] = useState<string | null>(null)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [announcementToDelete, setAnnouncementToDelete] =
  useState<Announcement | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  // Search and category filters
  const [searchTerm, setSearchTerm] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('all')

  useEffect(() => {
    let active = true

    const checkOwner = async () => {
      const { data: sessionData } = await supabase.auth.getSession()
      const user = sessionData.session?.user

      if (!user) {
        window.location.href = '/owner'
        return
      }

      const { data: isOwner, error: ownerError } =
        await supabase.rpc('is_owner')

      if (ownerError || !isOwner) {
        await supabase.auth.signOut()
        window.location.href = '/owner'
        return
      }

      if (active) await fetchAnnouncements()
    }

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (event) => {
        if (event === 'SIGNED_OUT') {
          window.location.href = '/owner'
        }
      },
    )

    checkOwner()

    return () => {
      active = false
      authListener.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (!selectedImage) {
      setPreviewUrl(null)
      return
    }

    const url = URL.createObjectURL(selectedImage)
    setPreviewUrl(url)

    return () => URL.revokeObjectURL(url)
  }, [selectedImage])

  const fetchAnnouncements = async () => {
    setLoading(true)
    setError('')

    const { data, error: fetchError } = await supabase
      .from('announcements')
      .select('*')
      .order('created_at', { ascending: false })

    if (fetchError) {
      setError(fetchError.message)
    } else {
      setAnnouncements((data || []) as Announcement[])
    }

    setLoading(false)
  }

  const resetForm = () => {
    setForm(emptyForm)
    setEditingId(null)
    setSelectedImage(null)
    setRemoveImage(false)
    setCurrentImageUrl(null)
    setCurrentImagePath(null)
  }

  const handleImageSelect = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''

    if (!file) return

    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file.')
      return
    }

    if (file.size > MAX_IMAGE_SIZE) {
      setError('Image must be 5 MB or smaller.')
      return
    }

    setError('')
    setSelectedImage(file)
    setRemoveImage(false)
  }

  const uploadImage = async (file: File) => {
    const safeName = file.name
      .toLowerCase()
      .replace(/[^a-z0-9.-]/g, '-')

    const filePath = `${Date.now()}-${crypto.randomUUID()}-${safeName}`

    const { error: uploadError } = await supabase.storage
      .from(BUCKET)
      .upload(filePath, file, {
        cacheControl: '3600',
        upsert: false,
      })

    if (uploadError) {
      throw new Error(uploadError.message)
    }

    const { data } = supabase.storage
      .from(BUCKET)
      .getPublicUrl(filePath)

    return {
      image_url: data.publicUrl,
      image_path: filePath,
    }
  }

  const removeStoredImage = async (path: string | null) => {
    if (!path) return null

    const { error: storageError } = await supabase.storage
      .from(BUCKET)
      .remove([path])

    return storageError
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    setMessage('')

    const values = {
      title: form.title.trim(),
      content: form.content.trim(),
      category: form.category,
      updated_at: new Date().toISOString(),
    }

    if (!values.title || !richTextToPlainText(values.content)) {
      setError('Please enter both a title and announcement content.')
      setSaving(false)
      return
    }

    let uploadedImage: {
      image_url: string
      image_path: string
    } | null = null

    try {
      if (selectedImage) {
        uploadedImage = await uploadImage(selectedImage)
      }

      const imageValues = uploadedImage
        ? uploadedImage
        : removeImage
          ? { image_url: null, image_path: null }
          : {}

      const result = editingId
        ? await supabase
            .from('announcements')
            .update({ ...values, ...imageValues })
            .eq('id', editingId)
        : await supabase
            .from('announcements')
            .insert({ ...values, ...imageValues })

      if (result.error) {
        if (uploadedImage) {
          await removeStoredImage(uploadedImage.image_path)
        }

        throw new Error(result.error.message)
      }

      // Remove the previous image only after the database save succeeds.
      let cleanupWarning = ''

      if (
        editingId &&
        (uploadedImage || removeImage) &&
        currentImagePath
      ) {
        const cleanupError = await removeStoredImage(currentImagePath)

        if (cleanupError) {
          cleanupWarning =
            ' The previous image could not be removed from storage.'
        }
      }

      setMessage(
        (editingId ? 'Announcement updated.' : 'Announcement created.') +
          cleanupWarning,
      )

      resetForm()
      await fetchAnnouncements()
    } catch (saveError) {
      setError(
        saveError instanceof Error
          ? saveError.message
          : 'Something went wrong while saving the announcement.',
      )
    } finally {
      setSaving(false)
    }
  }

  const handleEdit = (announcement: Announcement) => {
    setEditingId(announcement.id)

    setForm({
      title: announcement.title,
      content: announcement.content,
      category: announcement.category,
    })

    setSelectedImage(null)
    setRemoveImage(false)
    setCurrentImageUrl(announcement.image_url)
    setCurrentImagePath(announcement.image_path)

    setMessage('')
    setError('')

    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handlePublishToggle = async (announcement: Announcement) => {
    setError('')
    setMessage('')

    const { error: updateError } = await supabase
      .from('announcements')
      .update({
        is_published: !announcement.is_published,
        updated_at: new Date().toISOString(),
      })
      .eq('id', announcement.id)

    if (updateError) {
      setError(updateError.message)
    } else {
      setMessage(
        announcement.is_published
          ? 'Announcement unpublished.'
          : 'Announcement published.',
      )

      await fetchAnnouncements()
    }
  }

  const handleDelete = (announcement: Announcement) => {
  setAnnouncementToDelete(announcement)
}

const confirmDelete = async () => {
  if (!announcementToDelete || deleting) return

  setDeleting(true)
  setError('')
  setMessage('')

  const announcement = announcementToDelete

  const { error: deleteError } = await supabase
    .from('announcements')
    .delete()
    .eq('id', announcement.id)

  if (deleteError) {
    setError(deleteError.message)
    setDeleting(false)
    return
  }

  let cleanupWarning = ''

  if (announcement.image_path) {
    const storageError = await removeStoredImage(announcement.image_path)

    if (storageError) {
      cleanupWarning =
        ' The announcement was deleted, but its image could not be removed from storage.'
    }
  }

  setMessage(`Announcement deleted.${cleanupWarning}`)
  setAnnouncementToDelete(null)
  setDeleting(false)

  if (editingId === announcement.id) {
    resetForm()
  }

  await fetchAnnouncements()
}

  const visiblePreview = previewUrl || (
    !removeImage ? currentImageUrl : null
  )

  // Filter announcements by search term and category.
  const filteredAnnouncements = announcements.filter((announcement) => {
    const search = searchTerm.toLowerCase().trim()

    const matchesSearch =
      announcement.title.toLowerCase().includes(search) ||
      announcement.content.toLowerCase().includes(search)

    const matchesCategory =
      categoryFilter === 'all' ||
      announcement.category === categoryFilter

    return matchesSearch && matchesCategory
  })

  return (
    <div className="owner-page announcements-page">
      <div className="owner-page-header">
        <div>
    <h1>Announcements</h1>
    <p>Create and manage AzureX server announcements.</p>
  </div>

  <div className="announcements-header-actions">
    <a href="/owner" className="announcements-back-button">
      ← Back to Dashboard
    </a>

    <button
      type="button"
      className="announcements-refresh-button"
      onClick={fetchAnnouncements}
      disabled={loading}
    >
      ↻ Refresh
    </button>
  </div>
</div>

      {error && <div className="store-error">{error}</div>}
      {message && <div className="store-message">{message}</div>}

      <section className="announcements-form-card">
        <h2>{editingId ? 'Edit Announcement' : 'Create Announcement'}</h2>

        <form onSubmit={handleSubmit}>
          <label htmlFor="announcement-title">Title</label>
          <input
            id="announcement-title"
            type="text"
            value={form.title}
            onChange={(event) =>
              setForm({ ...form, title: event.target.value })
            }
            placeholder="Enter announcement title"
            maxLength={150}
            required
          />

          <label htmlFor="announcement-category">Category</label>
          <select
            id="announcement-category"
            value={form.category}
            onChange={(event) =>
              setForm({
                ...form,
                category: event.target.value as Announcement['category'],
              })
            }
          >
            <option value="general">General</option>
            <option value="update">Update</option>
            <option value="maintenance">Maintenance</option>
            <option value="event">Event</option>
          </select>

          <label htmlFor="announcement-content">Content</label>
          <RichTextEditor
            value={form.content}
            onChange={(value) => setForm((current) => ({ ...current, content: value }))}
            bucket={BUCKET}
            minHeight={240}
            placeholder="Write your announcement..."
          />

          <div className="announcements-image-field">
            <label htmlFor="announcement-image">Announcement image</label>

            <p className="announcements-image-help">
              Choose an image from your computer. Maximum size: 5 MB.
            </p>

            <label
              className="announcements-image-upload"
              htmlFor="announcement-image"
            >
              <span className="announcements-upload-icon">＋</span>
              <span>
                {selectedImage ? 'Choose a different image' : 'Choose image'}
              </span>
            </label>

            <input
              id="announcement-image"
              className="announcements-file-input"
              type="file"
              accept="image/*"
              onChange={handleImageSelect}
            />

            {visiblePreview && (
              <div className="announcements-image-preview">
                <img src={visiblePreview} alt="Announcement preview" />

                <button
                  type="button"
                  className="announcements-remove-image"
                  onClick={() => {
                    setSelectedImage(null)
                    setRemoveImage(true)
                    setCurrentImageUrl(null)
                    setCurrentImagePath(null)
                  }}
                >
                  Remove image
                </button>
              </div>
            )}

            {selectedImage && (
              <p className="announcements-selected-file">
                Selected: {selectedImage.name}
              </p>
            )}
          </div>

          <div className="announcements-form-actions">
            <button type="submit" disabled={saving}>
              {saving
                ? 'Saving...'
                : editingId
                  ? 'Save Changes'
                  : 'Create Announcement'}
            </button>

            {editingId && (
              <button type="button" onClick={resetForm} disabled={saving}>
                Cancel Edit
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="announcements-list-section">
        <h2>All Announcements ({filteredAnnouncements.length})</h2>

        {loading ? (
          <div className="store-empty">Loading announcements...</div>
        ) : announcements.length === 0 ? (
          <div className="store-empty">
            No announcements yet. Create your first one above.
          </div>
        ) : (
          <>
            <div className="announcements-toolbar">
              <input
                type="search"
                placeholder="Search announcements..."
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                aria-label="Search announcements"
              />

              <select
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
                aria-label="Filter by category"
              >
                <option value="all">All Categories</option>
                <option value="general">General</option>
                <option value="update">Updates</option>
                <option value="maintenance">Maintenance</option>
                <option value="event">Events</option>
              </select>
            </div>

            {filteredAnnouncements.length === 0 ? (
              <div className="store-empty">
                No matching announcements found.
              </div>
            ) : (
              <div className="announcements-list">
                {filteredAnnouncements.map((announcement) => (
                  <article
                    className="announcements-item"
                    key={announcement.id}
                  >
                    {announcement.image_url && (
                      <img
                        className="announcements-item-image"
                        src={announcement.image_url}
                        alt=""
                        loading="lazy"
                      />
                    )}

                    <div className="announcements-item-header">
                      <div>
                        <span className="announcements-category">
                          {announcement.category}
                        </span>

                        <h3>{announcement.title}</h3>
                      </div>

                      <span
                        className={
                          announcement.is_published
                            ? 'announcements-status published'
                            : 'announcements-status draft'
                        }
                      >
                        {announcement.is_published ? 'Published' : 'Draft'}
                      </span>
                    </div>

                    <RichContent html={announcement.content} className="announcements-content" />

                    <div className="announcements-item-footer">
                      <small>
                        Created{' '}
                        {new Date(announcement.created_at).toLocaleString()}
                      </small>

                      <div className="announcements-item-actions">
                        <button
                          type="button"
                          onClick={() => handleEdit(announcement)}
                        >
                          Edit
                        </button>

                        <button
                          type="button"
                          onClick={() => handlePublishToggle(announcement)}
                        >
                          {announcement.is_published ? 'Unpublish' : 'Publish'}
                        </button>

                        <button
                          type="button"
                          className="announcements-delete-button"
                          onClick={() => handleDelete(announcement)}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}
            </section>

      {announcementToDelete && (
        <div
          className="announcement-modal-overlay"
          onClick={() => {
            if (!deleting) setAnnouncementToDelete(null)
          }}
        >
          <div
            className="announcement-delete-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="announcement-delete-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="announcement-modal-icon">
              !
            </div>

            <h2 id="announcement-delete-title">
              Delete Announcement?
            </h2>

            <p>
              Are you sure you want to delete
              {' '}
              <strong>{announcementToDelete.title}</strong>?
            </p>

            <p className="announcement-modal-warning">
              This action cannot be undone.
            </p>

            <div className="announcement-modal-actions">
              <button
                type="button"
                className="announcement-cancel-button"
                disabled={deleting}
                onClick={() => setAnnouncementToDelete(null)}
              >
                Cancel
              </button>

              <button
                type="button"
                className="announcement-confirm-delete"
                disabled={deleting}
                onClick={confirmDelete}
              >
                {deleting ? 'Deleting...' : 'Delete Announcement'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
