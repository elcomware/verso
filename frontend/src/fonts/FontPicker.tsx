import { useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { Check, Search, Upload } from 'lucide-react'
import { usePolicy } from '../Policy'
import { Dialog } from '../pro/UI'
import { builtInFaces, type Face } from './faces'
import { fontAvailable, fontLabel, importFont, localFaces, observeFonts } from './localFonts'
import './bundled.css'
import './fontPicker.css'

type Props = {
  label: string
  value: Face | undefined
  onChange: (face: Face) => void
  fr?: boolean
  compact?: boolean
  onMatch?: () => void
}

const browse = 'browse-fonts'
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}|\s/gu, '').toLowerCase()

export function FontPicker({ label, value, onChange, compact, onMatch, fr }: Props) {
  const policy = usePolicy()
  const french = fr ?? policy.fr
  const t = (en: string, frenchText: string) => french ? frenchText : en
  const [open, show] = useState(false)
  const custom = useSyncExternalStore(observeFonts, localFaces)
  const title = t('Browse fonts', 'Parcourir les polices')
  const select = <select aria-label={label} value={value ?? ''} onChange={e => {
    const next = e.target.value
    if (next === browse) show(true)
    else if (next) onChange(next as Face)
    else onMatch?.()
  }}>
    {onMatch && <option value="">{t('Match body', 'Comme le corps')}</option>}
    {value && !fontAvailable(value) && <option disabled value={value}>{fontLabel(value, french)}</option>}
    {compact && <option value={browse}>{t('Search or import…', 'Rechercher ou importer…')}</option>}
    {custom.length > 0 && <optgroup label={t('This workspace', 'Cet espace')}>
      {custom.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
    </optgroup>}
    <optgroup label={t('Included', 'Incluses')}>
      {builtInFaces.map(face => <option key={face} value={face}>{fontLabel(face)}</option>)}
    </optgroup>
  </select>
  return <>
    {compact ? select : <span className="sf-font-choice">
      {select}
      <button type="button" aria-label={title} title={title} aria-haspopup="dialog"
        onClick={() => show(true)}><Search size={16} aria-hidden /></button>
    </span>}
    {open && createPortal(<div onKeyDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()}
      onMouseDown={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()}>
      <Dialog width={530} title={t('Font library', 'Bibliothèque de polices')}
        closeLabel={t('Close fonts', 'Fermer les polices')} close={() => show(false)}>
        <Library fr={french} value={value} choose={face => { onChange(face); show(false) }}
          allowImport={policy.can('assets.write')} />
      </Dialog>
    </div>, document.body)}
  </>
}

function Library({ fr, value, choose, allowImport }: {
  fr: boolean; value?: Face; choose: (face: Face) => void; allowImport: boolean
}) {
  const t = (en: string, french: string) => fr ? french : en
  const [query, search] = useState('')
  const [sample, setSample] = useState('')
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  const [approved, approve] = useState(false)
  const custom = useSyncExternalStore(observeFonts, localFaces)
  const picker = useRef<HTMLInputElement>(null)
  const preview = t('Brand stories · 2026', 'Histoires de marque · 2026')
  const matches = (face: Face) => fold(fontLabel(face)).includes(fold(query))
  const local = custom.map(f => f.id).filter(matches)
  const included = builtInFaces.filter(matches)
  const option = (face: Face) => <button type="button" key={face} className="sf-font-row"
    aria-pressed={value === face} aria-label={fontLabel(face)} disabled={busy}
    onClick={() => choose(face)}>
    <span className="sf-name">{fontLabel(face)}</span>
    <span style={{fontFamily: face}}>{sample || preview}</span>
    {value === face && <Check size={17} aria-hidden />}
  </button>
  async function add(file: File) {
    const control = picker.current
    wait(true)
    fail('')
    try {
      const face = await importFont(file, fr)
      if (control?.isConnected) choose(face)
    } catch (e) {
      fail(e instanceof Error ? e.message : t('Cannot load font.', 'Importation impossible.'))
    } finally { wait(false) }
  }
  return <div className="sf-library">
    <div className="sf-font-search">
      <input type="search" autoFocus value={query}
        placeholder={t('Search fonts', 'Rechercher une police')} aria-label={t('Search fonts', 'Rechercher une police')}
        onChange={e => search(e.target.value)} />
      <input value={sample} placeholder={preview} maxLength={60} aria-label={t('Preview text', 'Aperçu du texte')}
        onChange={e => setSample(e.target.value)} />
    </div>
    <div className="sf-font-results">
      {!!local.length && <><div>{t('This workspace', 'Cet espace')} · {local.length}</div>{local.map(option)}</>}
      {!!included.length && <><div>{t('Included', 'Incluses')} · {included.length}</div>{included.map(option)}</>}
      {!included.length && !local.length && <p role="status">{t('No matching font.', 'Aucune police trouvée.')}</p>}
    </div>
    {allowImport && <details className="sf-font-import">
      <summary><Upload size={16} aria-hidden />{t('Import a font', 'Importer une police')}</summary>
      <p>{t('TTF, OTF, WOFF or WOFF2, up to 4 MiB. Stored only in this workspace on this device. Reimport the same file on another device.',
        'TTF, OTF, WOFF ou WOFF2, 4 Mio maximum. Stockage limité à cet espace sur cet appareil. Réimportez le même fichier sur les autres appareils.')}</p>
      <label><input type="checkbox" checked={approved} onChange={e => approve(e.target.checked)} />
        {t('I have permission to use this font.', 'Je suis autorisé à utiliser cette police.')}</label>
      <input hidden ref={picker} type="file" disabled={busy || !approved}
        accept=".ttf,.otf,.woff,.woff2" aria-label={t('Font file', 'Fichier de police')}
        onChange={e => {
          const file = e.target.files?.[0]
          if (file && approved && !busy) void add(file)
          e.target.value = ''
        }} />
      <button type="button" className="sb dark" disabled={!approved || busy}
        onClick={() => picker.current?.click()}>
        {busy ? t('Importing…', 'Importation…') : t('Choose font file', 'Choisir le fichier')}
      </button>
      {error && <p role="alert">{error}</p>}
    </details>}
  </div>
}
