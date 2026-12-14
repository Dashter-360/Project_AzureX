import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent } from 'react'
import { supabase } from '../lib/supabase'
import './RichTextEditor.css'

type RichTextEditorProps = {
  value: string
  onChange: (value: string) => void
  bucket: string
  placeholder?: string
  minHeight?: number
  disabled?: boolean
}

const MAX_IMAGE_SIZE = 5 * 1024 * 1024
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']

export default function RichTextEditor({
  value,
  onChange,
  bucket,
  placeholder = 'Write your content...',
  minHeight = 220,
  disabled = false,
}: RichTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const editor = editorRef.current
    if (editor && editor.innerHTML !== value) {
      editor.innerHTML = value
    }
  }, [value])

  function emitChange() {
    onChange(editorRef.current?.innerHTML ?? '')
  }

  function runCommand(command: string, commandValue?: string) {
    if (disabled) return
    editorRef.current?.focus()
    document.execCommand(command, false, commandValue)
    emitChange()
  }

  function insertLink() {
    if (disabled) return
    const rawUrl = window.prompt('Enter the link URL (https://...)')
    if (!rawUrl) return
    let url: URL
    try {
      url = new URL(rawUrl)
    } catch {
      setError('Enter a valid full URL, including https://.')
      return
    }
    if (!['https:', 'http:', 'mailto:'].includes(url.protocol)) {
      setError('Only web links and email links are supported.')
      return
    }
    setError('')
    runCommand('createLink', url.toString())
  }

  async function handleImageSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      setError('Choose a JPG, PNG, WEBP or GIF image.')
      return
    }
    if (file.size > MAX_IMAGE_SIZE) {
      setError('Images must be 5 MB or smaller.')
      return
    }

    setUploading(true)
    setError('')
    try {
      const safeName = file.name.toLowerCase().replace(/[^a-z0-9.-]/g, '-')
      const path = `${crypto.randomUUID()}-${safeName}`
      const { error: uploadError } = await supabase.storage.from(bucket).upload(path, file, {
        cacheControl: '3600',
        upsert: false,
        contentType: file.type,
      })
      if (uploadError) throw uploadError

      const { data } = supabase.storage.from(bucket).getPublicUrl(path)
      editorRef.current?.focus()
      document.execCommand('insertImage', false, data.publicUrl)
      emitChange()
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Image upload failed.')
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className={`rich-editor ${disabled ? 'rich-editor-disabled' : ''}`}>
      <div className="rich-editor-toolbar" role="toolbar" aria-label="Text formatting" onMouseDown={(event) => { if ((event.target as HTMLElement).closest("button")) event.preventDefault() }}>
        <button type="button" onClick={() => runCommand('bold')} disabled={disabled} aria-label="Bold"><strong>B</strong></button>
        <button type="button" onClick={() => runCommand('italic')} disabled={disabled} aria-label="Italic"><em>I</em></button>
        <button type="button" onClick={() => runCommand('underline')} disabled={disabled} aria-label="Underline"><u>U</u></button>
        <span className="rich-editor-divider" />
        <button type="button" onClick={() => runCommand('formatBlock', 'h2')} disabled={disabled}>H2</button>
        <button type="button" onClick={() => runCommand('formatBlock', 'h3')} disabled={disabled}>H3</button>
        <button type="button" onClick={() => runCommand('formatBlock', 'p')} disabled={disabled}>¶</button>
        <span className="rich-editor-divider" />
        <button type="button" onClick={() => runCommand('insertUnorderedList')} disabled={disabled} aria-label="Bulleted list">• List</button>
        <button type="button" onClick={() => runCommand('insertOrderedList')} disabled={disabled} aria-label="Numbered list">1. List</button>
        <button type="button" onClick={() => runCommand('formatBlock', 'blockquote')} disabled={disabled}>Quote</button>
        <span className="rich-editor-divider" />
        <button type="button" onClick={() => runCommand('justifyLeft')} disabled={disabled} aria-label="Align left">⇤</button>
        <button type="button" onClick={() => runCommand('justifyCenter')} disabled={disabled} aria-label="Align center">↔</button>
        <button type="button" onClick={() => runCommand('justifyRight')} disabled={disabled} aria-label="Align right">⇥</button>
        <span className="rich-editor-divider" />
        <button type="button" onClick={insertLink} disabled={disabled}>Link</button>
        <button type="button" onClick={() => fileInputRef.current?.click()} disabled={disabled || uploading}>
          {uploading ? 'Uploading…' : '＋ Image'}
        </button>
        <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={handleImageSelect} />
        <span className="rich-editor-spacer" />
        <button type="button" onClick={() => runCommand('undo')} disabled={disabled} aria-label="Undo">↶</button>
        <button type="button" onClick={() => runCommand('redo')} disabled={disabled} aria-label="Redo">↷</button>
        <button type="button" onClick={() => runCommand('removeFormat')} disabled={disabled}>Clear</button>
      </div>
      <div
        ref={editorRef}
        className="rich-editor-content"
        contentEditable={!disabled}
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        data-placeholder={placeholder}
        style={{ minHeight }}
        onInput={emitChange}
        onBlur={emitChange}
        onPaste={(event) => {
          event.preventDefault()
          const text = event.clipboardData.getData('text/plain')
          document.execCommand('insertText', false, text)
          emitChange()
        }}
      />
      {error && <p className="rich-editor-error" role="alert">{error}</p>}
      <small className="rich-editor-help">Formatting and uploaded images are saved with this description.</small>
    </div>
  )
}
