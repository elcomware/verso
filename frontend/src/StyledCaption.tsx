import { useRef, useState } from 'react'
import { Copy } from 'lucide-react'
import type { Piece } from './features/planner/socialSchedule'

export function StyledCaption({
  parts,
  fr,
  copyLabel,
}: {
  parts: Piece[]
  fr?: boolean
  copyLabel?: string
}) {
  const preview = useRef<HTMLSpanElement>(null)
  const [notice, say] = useState('')
  const t = (en: string, f: string) => (fr ? f : en)
  async function copy() {
    const element = preview.current
    if (!element) return
    try {
      // React emitted only text nodes and the three tags rendered below.
      const plain = element.textContent || ''
      const html = element.innerHTML.replaceAll('\n', '<br>')
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/plain': new Blob([plain], { type: 'text/plain' }),
          'text/html': new Blob([html], { type: 'text/html' }),
        }),
      ])
      say(
        t('Copied. The destination determines supported styles.', 'Copié. Les styles dépendent du réseau.'),
      )
    } catch {
      say(t('Select the preview and copy it manually.', 'Sélectionnez et copiez l’aperçu manuellement.'))
    }
  }
  return (
    <>
      <span
        className="sp-rich"
        style={{ display: 'block', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', userSelect: 'text' }}
        ref={preview}
      >
        {parts.map(({ mark, text }, i) =>
          mark === 'bold' ? (
            <strong key={i}>{text}</strong>
          ) : mark === 'italic' ? (
            <em key={i}>{text}</em>
          ) : mark === 'underline' ? (
            <u key={i}>{text}</u>
          ) : (
            text
          ),
        )}
      </span>
      {copyLabel && (
        <button type="button" className="sb" onClick={copy}>
          <Copy size={14} />
          {copyLabel}
        </button>
      )}
      {notice && <span role="status">{notice}</span>}
    </>
  )
}
