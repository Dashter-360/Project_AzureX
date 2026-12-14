import { sanitizeRichHtml } from '../lib/richContent'
import './RichTextEditor.css'

export default function RichContent({ html, className = '' }: { html: string; className?: string }) {
  return <div className={`rich-content ${className}`} dangerouslySetInnerHTML={{ __html: sanitizeRichHtml(html) }} />
}
