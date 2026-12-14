const ALLOWED_TAGS = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'H2', 'H3', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'A', 'IMG', 'DIV'])
const DROP_TAGS = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'SVG', 'MATH', 'FORM', 'INPUT', 'VIDEO', 'AUDIO'])

function safeUrl(value: string, image = false) {
  try {
    const url = new URL(value, window.location.origin)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return ''
    if (image && url.protocol !== 'https:' && url.origin !== window.location.origin) return ''
    return url.href
  } catch {
    return ''
  }
}

export function richTextToPlainText(input: string) {\n  if (typeof window === 'undefined') return input.replace(/<[^>]*>/g, ' ').trim()\n  const parser = new DOMParser()\n  return (parser.parseFromString(input, 'text/html').body.textContent ?? '').replace(/\\s+/g, ' ').trim()\n}\n\nexport function sanitizeRichHtml(input: string) {
  if (typeof window === 'undefined') return ''
  const parser = new DOMParser()
  const source = parser.parseFromString(input, 'text/html')
  const output = document.createElement('div')

  function copyChildren(sourceNode: Node, targetNode: Node) {
    sourceNode.childNodes.forEach((child) => {
      if (child.nodeType === Node.TEXT_NODE) {
        targetNode.appendChild(document.createTextNode(child.textContent ?? ''))
        return
      }
      if (!(child instanceof HTMLElement)) return
      if (DROP_TAGS.has(child.tagName)) return

      if (!ALLOWED_TAGS.has(child.tagName)) {
        copyChildren(child, targetNode)
        return
      }

      const clean = document.createElement(child.tagName.toLowerCase())
      if (child.tagName === 'A') {
        const href = safeUrl(child.getAttribute('href') ?? '')
        if (href) {
          clean.setAttribute('href', href)
          clean.setAttribute('target', '_blank')
          clean.setAttribute('rel', 'noopener noreferrer')
        }
      }
      if (child.tagName === 'IMG') {
        const src = safeUrl(child.getAttribute('src') ?? '', true)
        if (!src) return
        clean.setAttribute('src', src)
        clean.setAttribute('alt', (child.getAttribute('alt') ?? '').slice(0, 300))
        clean.setAttribute('loading', 'lazy')
        clean.setAttribute('decoding', 'async')
      }
      const align = child.style.textAlign
      if (['left', 'center', 'right', 'justify'].includes(align)) {
        ;(clean as HTMLElement).style.textAlign = align
      }
      copyChildren(child, clean)
      targetNode.appendChild(clean)
    })
  }

  copyChildren(source.body, output)
  return output.innerHTML
}
