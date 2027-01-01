import { useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { Check, Search, Upload, LibraryBig } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { Dialog } from '../../ui/UI'
import { builtInFaces, type Face } from './faces'
import { fontAvailable, fontLabel, importFont, localFaces, observeFonts } from './localFonts'
import { fontLibraryMode, recentFonts } from './recentFonts'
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

export function useLocalFaces() {
  return useSyncExternalStore(observeFonts, localFaces)
}

export function FontPicker({ label, value, onChange, compact, onMatch, fr }: Props) {
  const policy = usePolicy()
  const french = fr ?? policy.fr
  const t = (en: string, frenchText: string) => french ? frenchText : en
  const [open, show] = useState(false)
  const custom = useLocalFaces()
  const title = t('Browse fonts', 'Parcourir les polices')
  const choose = (face: Face) => { onChange(face); recentFonts.remember(face) }
  const select = <select aria-label={label} value={value ?? ''} onChange={e => {
    const next = e.target.value
    if (next === browse) show(true)
    else if (next) choose(next as Face)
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
        <Library fr={french} value={value} choose={face => { choose(face); show(false) }} done={() => show(false)}
          allowImport={policy.can('assets.write')} />
      </Dialog>
    </div>, document.body)}
  </>
}

function Library({ fr, value, choose, done, allowImport }: {
  fr: boolean; value?: Face; choose: (face: Face) => void; done: () => void; allowImport: boolean
}) {
  const t = (en: string, french: string) => fr ? french : en
  const [query, search] = useState('')
  const [browsing, browseAll] = useState(false)
  const [sample, setSample] = useState('')
  const [busy, wait] = useState(false)
  const custom = useLocalFaces()
  const preview = t('Brand stories · 2026', 'Histoires de marque · 2026')
  const matches = (face: Face) => fold(fontLabel(face)).includes(fold(query))
  const availableRecent = useSyncExternalStore(recentFonts.subscribe, recentFonts.list)
    .filter(fontAvailable)
  const recent = availableRecent.filter(matches)
  const quick = fontLibraryMode(availableRecent.length,query,browsing)==='recent'
  const local = custom.map(f => f.id).filter(face => matches(face) && !recent.includes(face))
  const included = builtInFaces.filter(face => matches(face) && !recent.includes(face))
  const option = (face: Face) => <button type="button" key={face} className="sf-font-row"
    aria-pressed={value === face} aria-label={fontLabel(face)} disabled={busy}
    onClick={() => choose(face)}>
    <span className="sf-name" style={quick?{fontFamily:face}:undefined}>{fontLabel(face)}</span>
    {!quick&&<span style={{fontFamily: face}}>{sample || preview}</span>}
    {value === face && <Check size={17} aria-hidden />}
  </button>
  return <div className="sf-library" data-quick={quick||undefined}>
    <div className="sf-font-search">
      <input type="search" autoFocus value={query}
        placeholder={t('Search fonts', 'Rechercher une police')} aria-label={t('Search fonts', 'Rechercher une police')}
        onKeyDown={e => { if(e.key==='Escape'){e.preventDefault();e.stopPropagation();done()} }}
        onChange={e => search(e.target.value)} />
      {!quick&&<input data-access="action.typography.preview_text" value={sample} placeholder={preview} maxLength={60} aria-label={t('Preview text', 'Aperçu du texte')}
        onChange={e => setSample(e.target.value)} />}
    </div>
    <div className="sf-font-results">
      {!!recent.length && <><div data-font-group="recent">{t('Recently used', 'Utilisées récemment')} · {recent.length}</div>{recent.map(option)}</>}
      {!quick && !!local.length && <><div>{t('Imported in this workspace', 'Importées dans cet espace')} · {local.length}</div>{local.map(option)}</>}
      {!quick && !!included.length && <><div>{t('Included', 'Incluses')} · {included.length}</div>{included.map(option)}</>}
      {!included.length && !local.length && !recent.length && <p role="status">{t('No matching font.', 'Aucune police trouvée.')}</p>}
    </div>
    {allowImport && value && !fontAvailable(value) && <ReattachFont face={value} done={done} />}
    {allowImport && <details className="sf-font-import">
      <summary data-access="tool.fontImport"><Upload size={16} aria-hidden />{t('Import a font', 'Importer une police')}</summary>
      <FontUpload fr={fr} choose={choose} busy={busy} wait={wait} />
    </details>}
    {quick&&<button type="button" className="sf-browse-library" onClick={()=>browseAll(true)}>
      <LibraryBig size={16} aria-hidden/>{t('Browse font library','Parcourir la bibliothèque')}
    </button>}
  </div>
}

function FontUpload({ fr, choose, busy, wait, expected }: {
  fr: boolean
  choose: (face: Face) => void
  busy: boolean
  wait: (status: boolean) => void
  expected?: Face
}) {
  const t = (en: string, french: string) => fr ? french : en
  const [error, fail] = useState('')
  const [approved, approve] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  async function add(file: File) {
    const control = picker.current
    wait(true)
    fail('')
    try {
      const face = await importFont(file, fr, expected)
      if (control?.isConnected) choose(face)
    } catch (e) {
      fail(e instanceof Error ? e.message : t('Cannot load font.', 'Importation impossible.'))
    } finally { wait(false) }
  }
  return <>
      <p>{t('TTF, OTF, WOFF or WOFF2, up to 4 MiB. Imports stay in this workspace on this device. A paid font requires your own licence. Use the original file to restore this font on another device.',
        'TTF, OTF, WOFF ou WOFF2, 4 Mio maximum. Stockage limité à cet espace sur cet appareil. Pour une police payante, vous devez avoir votre propre licence. Pour restaurer la police sur un autre appareil, utilisez le fichier d’origine.')}</p>
      <label><input type="checkbox" checked={approved} onChange={e => approve(e.target.checked)} />
        {t('I have permission to use this font.', 'Je suis autorisé à utiliser cette police.')}</label>
      <input data-access="tool.fontImport" hidden ref={picker} type="file" disabled={busy || !approved}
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
  </>
}

// Reattach by exact content ID, even when the other device renamed the file.
// The document, selection and history remain intact.
export function ReattachFont({ face, done, label }: { face: Face; label?: string; done?: () => void }) {
  const { can, fr } = usePolicy()
  const [open, show] = useState(false)
  const [busy, wait] = useState(false)
  useLocalFaces()
  if (fontAvailable(face)) return null
  if (!can('assets.write')) return <span>{fontLabel(face, fr)}</span>
  const title = (fr ? 'Rétablir la police' : 'Reattach font') + ' · ' + face.slice(-6)
  return <>
    <button type="button" className="sf-restore" onClick={() => show(true)}>{label ? <><Upload size={16} aria-hidden/>{label}</> : title}</button>
    {open && createPortal(<div onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}
      onPointerDown={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()}>
      <Dialog width={460} title={title} close={() => show(false)} closeLabel={fr ? 'Fermer' : 'Close'}>
        <div className="sf-font-import">
          <p>{fr
            ? 'Sélectionnez le fichier d’origine pour tous les textes qui l’utilisent dans cet espace. Les documents resteront inchangés.'
            : 'Select the original file to restore every use in this workspace. Your documents will stay unchanged.'}</p>
          <FontUpload fr={fr} busy={busy} wait={wait} expected={face} choose={() => {
            show(false)
            done?.()
          }} />
        </div>
      </Dialog>
    </div>, document.body)}
  </>
}
