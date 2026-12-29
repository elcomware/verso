import { usePolicy } from '../../app/Policy'
import { Link2, Link2Off } from 'lucide-react'
import { toggleCopy } from '../projects/copyVariants'
import { formatInfo, type Copy, type Page, type Format, type Locale } from '../projects/model'
import './copyScope.css'

type Props = {
  page: Page
  format: Format
  lang: Locale
  field: keyof Copy
  change: (patch: Partial<Page>) => void
}

// A linked field follows the page master in this language. Localising copies
// the current text and any rich runs. Reset is one ordinary undoable edit.
export function CopyScope({ page, format, lang, field, change }: Props) {
  const local = !!page.copyOverrides?.[format]?.[lang]?.[field]
  const rights = usePolicy()
  const blocked = !local && !rights.enabled('control.size')
  const fr = lang === 'fr'
  const [w, h] = formatInfo(format)
  const text = local
    ? fr
      ? 'Rétablir le texte partagé'
      : 'Restore shared text'
    : fr
      ? 'Adapter à ce format'
      : 'Edit only this size'
  const Icon = local ? Link2Off : Link2
  const label = {
    title: fr ? 'Titre' : 'Headline',
    label: fr ? 'Rubrique' : 'Eyebrow',
    body: fr ? 'Corps' : 'Body',
    footer: fr ? 'Pied de page' : 'Footer',
    caption: fr ? 'Légende' : 'Caption',
    alt: fr ? 'Description' : 'Alt text',
  }[field]
  return (
    <button
      type="button"
      lang={lang}
      className="copy-scope"
      data-local={local}
      disabled={blocked}
      title={blocked ? rights.unlock('control.size') : undefined}
      aria-label={label + ' · ' + text}
      onClick={() => change(toggleCopy(page, format, lang, field))}
    >
      <Icon aria-hidden size={16} />
      <span>
        <small>
          {lang.toUpperCase()} · {local ? w + ' × ' + h : fr ? 'Tous les formats' : 'All sizes'}
        </small>
        <b>{blocked ? text + ' · ' + rights.unlock('control.size') : text}</b>
      </span>
    </button>
  )
}
