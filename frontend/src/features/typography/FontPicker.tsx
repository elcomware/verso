import { useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Search, Upload, LibraryBig } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { Dialog } from '../../ui/UI'
import { builtInFaces, type Face, type BuiltIn } from './faces'
import {fontAvailable, fontLabel, importFont, localFaces, observeFonts,renderFace} from './localFonts'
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

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}|\s/gu, '').toLowerCase()

export function useLocalFaces() {
  return useSyncExternalStore(observeFonts, localFaces)
}

export function FontPicker({ label, value, onChange, compact, onMatch, fr }: Props) {
  const policy = usePolicy()
  const french = fr ?? policy.fr
  const t = (en: string, frenchText: string) => french ? frenchText : en
  const [open, show] = useState<'quick'|'library'|false>(false)
  useLocalFaces()
  const title = t('Browse fonts', 'Parcourir les polices')
  const choose = (face: Face) => { onChange(face); recentFonts.remember(face) }
  const selected=value?fontLabel(value,french):t('Match body','Comme le corps')
  const trigger=<button type="button" className={'sf-font-trigger'+(compact?' sf-font-compact':'')}
    aria-label={label} aria-description={selected} aria-haspopup="dialog" aria-expanded={!!open}
    title={selected} data-font-face={value??''} onClick={()=>show('quick')}>
    <span style={{fontFamily:value?renderFace(value):'Inter'}}>{selected}</span><ChevronDown size={14} aria-hidden/>
  </button>
  return <>
    {compact ? trigger : <span className="sf-font-choice">
      {trigger}
      <button className="sf-font-search-trigger" type="button" aria-label={title} title={title} aria-haspopup="dialog"
        onClick={() => show('library')}><Search size={16} aria-hidden /></button>
    </span>}
    {open && createPortal(<div onKeyDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()}
      onMouseDown={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()}>
      <Dialog width={530} title={t('Font library', 'Bibliothèque de polices')}
        closeLabel={t('Close fonts', 'Fermer les polices')} close={() => show(false)}>
        <Library fr={french} value={value} choose={face => { choose(face); show(false) }} done={() => show(false)}
          allowImport={policy.can('assets.write')} startAll={open==='library'}
          onMatch={onMatch?()=>{onMatch();show(false)}:undefined} />
      </Dialog>
    </div>, document.body)}
  </>
}

const curatedFaces=new Set<BuiltIn>(['CinzelDecorative','GreatVibes','Parisienne','Prata','Marcellus','DMSerifDisplay','BebasNeue','Unbounded','BricolageGrotesque'])
const displayFaces=new Set<BuiltIn>(['Narrow','PlayfairDisplay','CormorantGaramond','Display','Fraunces','Caveat'])
function Library({ fr, value, choose, done, allowImport,startAll,onMatch }: {
  fr: boolean; value?: Face; choose: (face: Face) => void; done: () => void; allowImport: boolean; startAll:boolean; onMatch?:()=>void
}) {
  const t = (en: string, french: string) => fr ? french : en
  const [query, search] = useState('')
  const [browsing, browseAll] = useState(startAll)
  const [sample, setSample] = useState('')
  const [group,setGroup]=useState<'all'|'curated'|'display'|'text'|'imported'>('all')
  const [busy, wait] = useState(false)
  const custom = useLocalFaces()
  const preview = t('Type a custom preview (optional)', 'Aperçu personnalisé (facultatif)')
  const matches = (face: Face) => fold(fontLabel(face)).includes(fold(query))
  const availableRecent = useSyncExternalStore(recentFonts.subscribe, recentFonts.list)
    .filter(fontAvailable)
  const recent = availableRecent.filter(matches)
  const quick = fontLibraryMode(availableRecent.length,query,browsing)==='recent'
  const local = custom.map(f => f.id).filter(matches)
  const included = builtInFaces.filter(matches)
  const filtered:Face[] = group==='curated'?included.filter(face=>curatedFaces.has(face)):
    group==='display'?included.filter(face=>displayFaces.has(face)):
    group==='text'?included.filter(face=>!curatedFaces.has(face)&&!displayFaces.has(face)):
    group==='imported'?local:[...included,...local]
  const alphabetical=[...new Set(filtered)].sort((a,b)=>fontLabel(a,fr).localeCompare(fontLabel(b,fr),fr?'fr':'en',{sensitivity:'base'}))
  const rows=quick?recent:alphabetical
  const option = (face: Face) => <button type="button" key={face} className="sf-font-row"
    aria-pressed={value === face} aria-label={fontLabel(face)} data-font-option={face} disabled={busy}
    onClick={() => choose(face)}>
    <span className="sf-name" style={{fontFamily:face}}>{fontLabel(face)}</span>
    {!quick&&sample.trim()&&<span className="sf-custom-sample" style={{fontFamily:face}}>{sample}</span>}
    {value === face && <Check size={17} aria-hidden />}
  </button>
  return <div className="sf-library" data-quick={quick||undefined} data-custom-preview={!!sample.trim()||undefined}>
    <div className="sf-font-search">
      <input type="search" autoFocus value={query}
        placeholder={t('Search fonts', 'Rechercher une police')} aria-label={t('Search fonts', 'Rechercher une police')}
        onKeyDown={e => { if(e.key==='Escape'){e.preventDefault();e.stopPropagation();done()} }}
        onChange={e => search(e.target.value)} />
      {!quick&&<input data-access="action.typography.preview_text" value={sample} placeholder={preview} maxLength={60} aria-label={t('Preview text', 'Aperçu du texte')}
        onChange={e => setSample(e.target.value)} />}
      {!quick&&<select aria-label={t('Font group','Groupe de polices')} value={group} onChange={e=>setGroup(e.target.value as typeof group)}>
        <option value="all">{t('All fonts · A–Z','Toutes les polices · A–Z')}</option>
        <option value="curated">{t('Curated display fonts','Polices de titrage sélectionnées')}</option>
        <option value="display">{t('Display & lettering','Titres et lettrage')}</option>
        <option value="text">{t('Text & everyday','Texte et usage courant')}</option>
        <option value="imported">{t('Imported in this workspace','Importées dans cet espace')}</option>
      </select>}
    </div>
    <div className="sf-font-results">
      {onMatch&&<button type="button" data-font-option="" className="sf-font-row" aria-pressed={!value} onClick={onMatch}><span className="sf-name">{t('Match body','Comme le corps')}</span></button>}
      {!!rows.length&&<><div data-font-group={quick?'recent':group}>{quick?t('Recently used','Utilisées récemment'):group==='all'?t('All fonts · A–Z','Toutes les polices · A–Z'):group==='curated'?t('Curated display fonts','Polices de titrage sélectionnées'):t('Matching fonts · A–Z','Polices correspondantes · A–Z')} · {rows.length}</div>{rows.map(option)}</>}
      {!rows.length&&<p role="status">{t('No matching font.', 'Aucune police trouvée.')}</p>}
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
