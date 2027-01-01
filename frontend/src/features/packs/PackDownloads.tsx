import { PreviewActions } from '../plans/PreviewActions'
import { catalogue as accessCatalogue } from '../plans/catalogue'
import { features } from '../../app/release'
import { matchesWords } from './packDiscovery'
import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight, Check, ChevronLeft, ChevronRight, CircleAlert, Download,
  FileText, FolderOpen, HardDrive, Images, LayoutGrid, Maximize2,
  Music2, Pause, Play, RefreshCw, Search, ShoppingBag, Trash2, X,
} from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import type { Project } from '../projects/model'
import { browserDrafts, studioFetch } from '../../adapters/platform'
import { AnnualButton } from './PackOffers'
import { PackRecovery } from './PackRecovery'
import { Dialog } from '../../ui/UI'
import {
  bytes, expanded, localPaper, openOriginal, packRequest,
  type Inventory, type Original, type Release,
} from './packMedia'
import type { PackDiscoveryTarget } from '../media/discoveryIndex'
import './packDownloads.css'

export type PackMode = 'bundled' | 'media' | 'purchases' | 'storage'
type Nav = { mode: PackMode; chooseMode: (mode: PackMode) => void; disabled?: boolean }
type Props = Nav & { open: (p: Project) => void; inspect: (name: string) => void;initialTarget?:PackDiscoveryTarget;targetConsumed?:()=>void }

export function PackNavigation({ mode, chooseMode, disabled }: Nav) {
  const { fr } = usePolicy()
  if (browserDrafts) return null
  const tabs = [
    ['bundled', LayoutGrid, 'Built-in packs', 'Packs intégrés'],
    ['media', Images, 'Media packs', 'Packs multimédias'],
    ['purchases', ShoppingBag, features.plans ? 'My purchases' : 'Installations', features.plans ? 'Mes achats' : 'Installations'],
    ['storage', HardDrive, 'Storage', 'Stockage'],
  ] as const
  return <nav className="pd-nav" aria-label={fr ? 'Catalogue de packs' : 'Pack catalogue'}>
    {tabs.map(([id, Icon, en, french]) => <button key={id} disabled={disabled} aria-pressed={mode === id} onClick={() => chooseMode(id)}>
      <Icon />{fr ? french : en}
    </button>)}
  </nav>
}

type SampleProps = { pack: Release; item: Original; playable?: boolean }

function Sample(props: SampleProps) {
  // A new item must never render the previous item's blob, even before effect cleanup.
  const { pack, item } = props
  return <SampleContent key={JSON.stringify([pack.revision, item.id, item.mime])} {...props} />
}

function SampleContent({ pack, item, playable = false }: SampleProps) {
  const { fr } = usePolicy()
  const [url, set] = useState('')
  useEffect(() => {
    let active = true
    let preview = ''
    set('')
    if (pack.archived) return
    const path = '/preview?revision=' + encodeURIComponent(pack.revision) + '&item=' + encodeURIComponent(item.id)
    packRequest<{bytes: string}>(fr, path).then(({ bytes }) => {
      if (!active) return
      // The local web host allows media playback only from blob URLs.
      const data = Uint8Array.from(atob(bytes), c => c.charCodeAt(0))
      preview = URL.createObjectURL(new Blob([data], { type: item.mime }))
      set(preview)
    }).catch(() => { if (active) set('error') })
    return () => {
      active = false
      if (preview) URL.revokeObjectURL(preview)
    }
  }, [pack.revision, pack.archived, item.id, item.mime, fr])
  if (pack.archived) return <HardDrive />
  if (url === 'error') return <CircleAlert aria-label={fr ? 'Aperçu indisponible' : 'Preview unavailable'} />
  if (!url) return <span aria-busy="true">…</span>
  if (item.mime === 'audio/wav') return playable ? <audio src={url} controls /> : <Music2 />
  if (item.mime === 'video/mp4') return <video src={url} playsInline preload="metadata" muted={!playable} controls={playable} />
  return <img src={url} alt="" />
}

const sum = (items: Original[], prop: 'received'|'bytes') => items.reduce((a,b) => a+b[prop], 0)
function cleanError(e: unknown) {
  return e instanceof Error ? e.message : 'Unavailable'
}

export function PackDownloads({ mode, chooseMode, open, inspect, initialTarget,targetConsumed }: Props) {
  const rights = usePolicy()
  const { fr } = rights
  const t = (en: string, french: string) => fr ? french : en
  const title = (item: Original|Release) => fr ? item.french : item.name
  const size = (n: number) => bytes(n, fr)
  const [catalogue, setCatalogue] = useState<Inventory>()
  const target=useRef(initialTarget)
  const [revision, choose] = useState('')
  const [selected, select] = useState('')
  const [checked, check] = useState<string[]>([])
  const [kind, filter] = useState('')
  const [query, search] = useState('')
  const [page, turn] = useState(0)
  const [busy, wait] = useState('')
  const [error, report] = useState('')
  const [note, say] = useState('')
  const [dialog, show] = useState<'preview' | 'terms' | 'remove'>()
  const [progress, update] = useState<number>()
  const stopping = useRef(false)
  const alive = useRef(true)
  const lock = useRef(false)
  const [restored, grants] = useState<Record<string,string>>()
  const browse = mode === 'media', storage = mode === 'storage', install = mode === 'purchases'
  const releases = (catalogue?.packs ?? []).filter(p => !p.archived || storage)
  const pack = releases.find(p => p.revision === revision) || releases[0]
  const local = pack?.id === localPaper
  const packAccess=['packs',...(!local&&!pack?.purchaseOnly&&accessCatalogue.has(pack?.rule)?[pack.rule]:[])]
  const mayInstall=!!pack?.canUse&&packAccess.every(key=>rights.enabled(key))
  const owned = restored ?? rights.owned
  const editable = rights.can('projects.write')
  const mediaType = (mime: string) => mime === 'image/jpeg' ? t('Images','Images') :
    mime === 'video/mp4' ? t('Clips','Vidéos') : t('Audio','Sons')
  const choices = pack?.items.filter(a => storage ? a.received : true) ?? []
  const category = (a: Release | Original) => (fr && a.categoryFr) || a.category
  const fields = (a: Release | Original) => [a.name, a.french, a.category ?? '', a.categoryFr ?? '', ...(a.tags ?? [])]
  const matches = (p: Release, a: Original) => (!kind || a.mime === kind) &&
    matchesWords(query, ...fields(p), ...fields(a), a.mime,
      a.mime === 'video/mp4' ? 'clips vidéos' : a.mime === 'audio/wav' ? 'sons' : 'images photos jpg')
  const visible = choices.filter(a => matches(pack, a))
  const elsewhere = browse && query.trim()
    ? releases.filter(p => p !== pack && p.items.some(a => matches(p, a))) : []
  const pageSize = browse ? 6 : 5
  const activePage = Math.max(0, Math.min(Math.ceil(visible.length / pageSize) - 1, page))
  const rows = visible.slice(activePage * pageSize, (activePage + 1) * pageSize)
  const current = (browse && rows.length ? rows.find(a => a.id === selected) || rows[0] :
    pack?.items.find(a => a.id === selected) || pack?.items[0])
  const previewItems = visible.length ? visible : pack?.items ?? []
  const previewIndex = previewItems.indexOf(current)
  function previewAt(index: number) {
    if (!previewItems[index]) return
    turn(Math.floor(index / pageSize))
    select(previewItems[index].id)
  }
  const selectedItems = choices.filter(a => checked.includes(a.id) && (storage ? !a.pinned : !a.installed))
  const chosen = pack && !storage ? expanded(pack, selectedItems.map(a => a.id)).filter(a => !a.installed) : selectedItems
  const amount = sum(chosen,'bytes')
  const done = sum(chosen,'received')
  const left = Math.max(0, amount-done)
  const low = catalogue && catalogue.available >= 0 && left > catalogue.available
  const downloaded = pack?.items.filter(a => a.installed) ?? []
  const pending = choices.filter(a => !a.installed && (a.pending || a.received > 0))
  const pendingBytes = sum(pending, 'received')
  const free = catalogue && catalogue.available >= 0 ? size(catalogue.available) : t('Unknown','Inconnu')
  const allSelected = choices.length > 0 && choices.every(a => a.installed || checked.includes(a.id))
  function clear() {
    check([]); search(''); filter(''); turn(0); select(''); show(undefined); report(''); say('')
  }
  function changeTab(next: PackMode) {
    clear()
    chooseMode(next)
  }
  function chooseRelease(key: string) {
    clear()
    choose(key)
  }
  async function refresh() {
    const data = await packRequest<Inventory>(fr)
    if (!data?.packs?.length) throw Error(t('Catalogue unavailable.','Catalogue indisponible.'))
    if (alive.current) {
      if(target.current){
        const ref=target.current
        const release=data.packs.find(p=>!p.archived&&p.revision===ref.revision)
        const index=release?.items.findIndex(a=>a.id===ref.id&&a.digest===ref.digest)??-1
        targetConsumed?.()
        if(!release||index<0)throw Error(t('The requested catalogue item is no longer available.','L’élément demandé n’est plus disponible.'))
        choose(release.revision);select(ref.id);turn(Math.floor(index/6));target.current=undefined
      }
      setCatalogue(data)
    }
    return data
  }
  useEffect(() => {
    alive.current = true
    stopping.current = false
    void refresh().catch(e => { if (alive.current) report(cleanError(e)) })
    return () => { stopping.current = true; alive.current = false }
  }, [])
  async function perform(name: string, work: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    stopping.current = false
    wait(name); report(''); say('')
    try {
      await work()
    } catch (e) {
      if (alive.current) {
        report(cleanError(e))
        await refresh().catch(() => undefined)
      }
    } finally {
      lock.current = false
      if (alive.current) { wait(''); update(undefined) }
    }
  }
  const restore = () => perform('restore', async () => {
    const result = await studioFetch('/api/billing', { cache: 'no-store' })
    const data = await result.json()
    if (!result.ok || !data?.signedIn || data.error) {
      grants({})
      throw Error(t('Sign in online to verify purchases. Local files are preserved.', 'Connectez-vous pour vérifier vos achats. Les fichiers locaux sont conservés.'))
    }
    const entries = Object.entries(data.packs ?? {}).filter(([key,end]) =>
      key.startsWith('pack.') && typeof end === 'string' && Date.parse(end) > Date.now())
    grants(Object.fromEntries(entries) as Record<string,string>)
    window.dispatchEvent(new Event('studio:accesschange'))
    await refresh()
    changeTab('purchases')
    say(t('Verified annual packs','Packs annuels vérifiés') + ' · ' + entries.length +
      t('. No files downloaded or purchases made.','. Aucun téléchargement ou nouvel achat.'))
  })
  const transfer = () => perform('transfer', async () => {
    if(!mayInstall||!editable)return
    const request = { revision: pack.revision, items: selectedItems.map(a => a.id) }
    let received = done
    update(received)
    while (!stopping.current) {
      const result = await packRequest<{done: boolean; written?: number}>(fr, '/step', request)
      if (!alive.current) return
      if (result.done) {
        await refresh()
        check([])
        say(t('Selection installed. Choose an item to start a project.', 'Sélection installée. Choisissez un élément pour créer un projet.'))
        return
      }
      received += result.written ?? 0
      update(received)
    }
    if (!alive.current) return
    await refresh()
    say(t('Paused. Your progress is stored locally.', 'En pause. La progression est enregistrée localement.'))
  })
  const remove = () => perform('remove', async () => {
    show(undefined)
    const result = await packRequest<{freed:number}>(fr, '/remove', {
      revision: pack.revision, items: selectedItems.map(a => a.id),
    })
    check([])
    await refresh()
    say(size(result.freed) + t(' freed. Your licence is unchanged.', ' libérés. Votre licence reste inchangée.'))
  })
  const useAccess=(a:Original)=>[...packAccess,...(a.mime==='image/jpeg'?[]:['video']),
    ...(a.mime==='audio/wav'?['video.audio']:[])]
  const use = (a: Original) => perform('use', async () => {
    if(!editable||!pack.canUse||!useAccess(a).every(key=>rights.requireAccess(key)))return
    const doc = await openOriginal(fr, pack, a, () => !alive.current)
    if (doc && alive.current) open(doc)
  })
  function toggle(a: Original) {
    check(old => old.includes(a.id) ? old.filter(k => k !== a.id) : [...old, a.id])
  }
  const openButton = (a: Original) => <PreviewActions access={useAccess(a)}
    licence={pack.purchaseOnly?{locked:false,label:t('Annual licence','Licence annuelle')}:undefined}>
    <button className="sb dark" disabled={!!busy || !editable} onClick={() => use(a)}>
      <ArrowRight />{a.mime==='image/jpeg' ? t('Use in post','Créer une publication') : t('Use in Video','Créer une vidéo')}
    </button>
  </PreviewActions>
  const pick = (item?: Original) => {
    changeTab('purchases')
    choose(pack.revision)
    if (item) {
      select(item.id)
      check([item.id])
      turn(Math.floor(pack.items.indexOf(item) / 5))
    }
  }
  const offer = pack && rights.annual?.[pack.rule]
  const matching = offer?.release
    ? offer.release.id === pack.id && offer.release.version === pack.version && offer.release.revision === pack.revision
    : !pack?.purchaseOnly
  const licence = !pack ? '' : local ? t('Free','Gratuit') :
    pack.purchaseOnly && !pack.canUse ? t('Separate licence required','Licence distincte requise') :
    owned[pack.rule] || pack.purchaseOnly ? t('Annual licence','Licence annuelle') :
    pack.canUse ? t('Included in plan','Inclus dans l’offre') : t('Access required','Accès requis')
  const heading = storage ? t('Pack storage','Stockage des packs') : install ? features.plans ? t('My purchases','Mes achats') : 'Installations' :
    pack ? title(pack) : t('Media packs','Packs multimédias')
  return <div className="pd">
    <div className="pk-head">
      <h1>{heading}</h1>
      <div className="pd-row">
        {features.plans && <button className="sb" disabled={!!busy} onClick={restore}><RefreshCw />{t('Restore purchases','Restaurer les achats')}</button>}
        {browse && <button className="sb dark" disabled={!!busy} onClick={() => changeTab('purchases')}>
          <ShoppingBag />{features.plans ? t('My purchases','Mes achats') : 'Installations'}
        </button>}
      </div>
    </div>
    <PackNavigation mode={mode} chooseMode={changeTab} disabled={!!busy} />
    {error && <p role="alert" className="pd-alert"><CircleAlert />{error}</p>}
    {note && <p role="status" className="pd-note"><Check />{note}</p>}
    {catalogue?.invalid && <p className="pd-alert">{t('An unverified release was hidden.','Une version non vérifiée a été masquée.')}</p>}
    {features.plans && install && !!Object.keys(owned).length && <div className="pd-owned">
      <h3>{t('Annual purchases','Achats annuels')}</h3>
      {Object.entries(owned).map(([key,end]) => <button key={key} className="sb" onClick={() => {
        const purchased = releases.find(p => p.rule === key && p.purchaseOnly && p.canUse)
        if (purchased) chooseRelease(purchased.revision)
        else inspect(key.slice(5))
      }} disabled={!!busy}>
        {key.slice(5)} · {new Date(end).toLocaleDateString(fr ? 'fr-FR' : 'en-GB')} <ArrowRight />
      </button>)}
    </div>}
    {!pack && (error ? <button className="sb" onClick={() => perform('reload', async () => {await refresh()})}>{t('Reload','Recharger')}</button> :
      <p role="status">{t('Loading media packs…','Chargement des packs…')}</p>)}
    {pack && current && <>
      {releases.length>1 && <label className="pd-select">{t('Collection','Collection')}
        <select data-access="action.packs.collection" disabled={!!busy} value={pack.revision} onChange={e=>chooseRelease(e.target.value)}>
          {releases.map(p=><option key={p.revision} value={p.revision}>{title(p)} · v{p.version}
            {p.archived ? t(' · Archived',' · Archivé'):''}</option>)}
        </select>
      </label>}
      <div className="pd-layout"><div className="pd-main">
        <div className="pd-between">
          <h2>{browse ? t('All '+pack.items.length+' items',pack.items.length+' éléments') :
            storage ? t('On this device','Sur cet appareil') : t('Choose items','Choisir les éléments')}</h2>
          {browse ? <div className="pd-row pd-filters">
            {['',...new Set(pack.items.map(a=>a.mime))].map(m =>
              <button key={m} className="sb" aria-pressed={kind===m} onClick={()=>{filter(m);turn(0)}}>
                {kind===m && <Check/>}{m ? mediaType(m) : t('All','Tout')} {choices.filter(a=>!m||a.mime===m).length}
              </button>)}
          </div> : <span className="pd-pill">{storage ? free + t(' free',' libres') : licence}</span>}
        </div>
        {install && <div className="pd-row pd-filters">
          <button data-access="action.packs.selected_items" className="sb" aria-pressed={!allSelected} disabled={!!busy} onClick={()=>check([])}>{t('Selected items','Sélection')}</button>
          <button data-access="action.packs.full_pack" className="sb" aria-pressed={allSelected} disabled={!!busy || !mayInstall || !editable}
            onClick={()=>check(choices.filter(a=>!a.installed).map(a=>a.id))}>{t('Full pack','Pack complet')}</button>
          <button data-access="action.packs.download_later" className="sb" disabled={!!busy} onClick={()=>changeTab('media')}>{t('Download later','Plus tard')}</button>
        </div>}
        {storage && <div className="pd-between">
          <strong>{title(pack)} · {downloaded.length} / {pack.items.length}</strong>
          <span>{size(sum(choices,'received'))}</span>
        </div>}
        <label className="pd-search"><Search /><input type="search" value={query}
          placeholder={t('Name, tag, category or format','Nom, tag, catégorie ou format')} aria-label={t('Search items','Rechercher un élément')}
          onChange={e=>{search(e.target.value);turn(0)}} /></label>
        {!!elsewhere.length && <div className="pd-row pd-filters">
          <small>{t('Also found in','Autres collections')}</small>
          {elsewhere.map(p => <button key={p.revision} className="sb" disabled={!!busy}
            onClick={() => { chooseRelease(p.revision); search(query); filter(kind) }}>{title(p)}</button>)}
        </div>}
        {rows.length ? browse ? <div className="pd-grid">
          {rows.map(a=><button key={a.id} className="pd-tile" aria-pressed={a.id===current.id}
            onClick={()=>select(a.id)} aria-label={title(a)}>
            <span className="pd-image"><Sample item={a} pack={pack}/>{a.mime!=='image/jpeg'&&<Play/>}</span>
            <b>{title(a)}</b><small>{mediaType(a.mime)} · {size(a.bytes)} {a.installed && ' · '+t('Installed','Installé')}</small>
          </button>)}
        </div> : <div className="pd-list">
          {rows.map(a=>{
            const required = !storage && chosen.includes(a) && !checked.includes(a.id)
            const dependent = storage && downloaded.some(d => d.requires?.includes(a.id) && !checked.includes(d.id))
            return <div className="pd-item" key={a.id}>
              <label>
                <input type="checkbox" checked={required || checked.includes(a.id)}
                  aria-label={title(a)} onChange={()=>toggle(a)} disabled={!!busy || !editable ||
                    (storage ? !!a.pinned || dependent : !mayInstall || a.installed || required)} />
                <span className="pd-image"><Sample item={a} pack={pack}/></span>
                <span><b>{title(a)}</b>
                  <small>{a.pinned ? t('Pinned to ','Épinglé à ')+a.pinned :
                    dependent || required ? t('Required by another item','Nécessaire à un autre élément') :
                    storage && a.installed ? t('Unused','Non utilisé') :
                    a.installed ? t('Installed','Installé') :
                    a.received ? t('Paused','En pause')+' · '+size(a.received) :
                    a.pending ? t('Queued','En attente') : mediaType(a.mime)}</small>
                </span>
              </label>
              <b>{size(storage ? a.received : a.bytes)}</b>
              {a.installed && !storage && pack.canUse && openButton(a)}
            </div>
          })}
        </div> : <div className="pd-empty">
          <h3>{storage && !choices.length ? t('No optional files here','Aucun fichier facultatif') : t('No matching items','Aucun résultat')}</h3>
          <button data-access="action.packs.browse_media_packs" className="sb" onClick={()=>changeTab('media')}>{t('Browse media packs','Voir les packs')}</button>
        </div>}
        {visible.length>0 && <div className="pd-between">
          <small>{activePage*pageSize+1}–{activePage*pageSize+rows.length} / {visible.length} {browse && ' · '+t('Previews only','Aperçus uniquement')}</small>
          <div className="pd-row">
            <button className="sb" disabled={!activePage} onClick={()=>turn(activePage-1)} aria-label={t('Previous items','Éléments précédents')}><ChevronLeft/></button>
            <button className="sb" disabled={(activePage+1)*pageSize>=visible.length} onClick={()=>turn(activePage+1)}>{t('Next items','Suivant')} <ChevronRight/></button>
          </div>
        </div>}
      </div>
      <aside className="pd-summary">
        <div className="pd-between">
          <h3>{browse ? t('Pack details','Détails du pack') : storage ? t('Free up space','Libérer de l’espace') : title(pack)}</h3>
          <span className="pd-pill">v{pack.version}</span>
        </div>
        <PackRecovery name={pack.rule} />
        {browse && <>
          <div className="pd-hero"><Sample item={current} pack={pack} playable /></div>
          <div className="pd-between"><b>{title(current)}</b><button className="sb" onClick={()=>show('preview')}
            aria-label={t('Open full preview','Agrandir l’aperçu')}><Maximize2/></button></div>
          {(category(pack) || category(current)) && <p style={{overflowWrap:'anywhere'}}>
            {[category(pack), category(current)].filter(Boolean).join(' · ')}
          </p>}
          {!!current.tags?.length && <small style={{overflowWrap:'anywhere'}}>{current.tags.join(' · ')}</small>}
          <dl>
            <dt>{t('Access','Accès')}</dt><dd>{licence}</dd>
            <dt>{t('Full pack','Pack complet')}</dt><dd>{size(sum(pack.items,'bytes'))}</dd>
            <dt>{t('Installed','Installé')}</dt><dd>{downloaded.length} / {pack.items.length}</dd>
          </dl>
          <p>{local ? t('Eight original backgrounds. Full-size files are generated locally only when selected.','Huit fonds originaux générés localement à la demande.') :
            t('View every preview before choosing which originals to install.','Consultez tous les aperçus avant de choisir les originaux.')}</p>
          <button className="sb" onClick={()=>show('terms')} disabled={!!busy}><FileText/>{t('View licence & renewal','Licence et renouvellement')}</button>
          {current.installed && pack.canUse ? openButton(current) :
            <PreviewActions access={packAccess} licence={pack.purchaseOnly||!pack.canUse?
              {label:licence,locked:!pack.canUse}:undefined}>
              <button className="sb dark" disabled={!!busy || !editable} onClick={()=>pack.canUse?pick(current):show('terms')}>
                <Download/>{t('Choose items','Choisir les éléments')}
              </button>
            </PreviewActions>}
        </>}
        {install && <>
          <p>{local ? t('Free on this device. No purchase needed.','Gratuit sur cet appareil. Aucun achat requis.') :
            pack.canUse ? t('Access checked. Choose only what you need.','Accès vérifié. Sélectionnez les éléments utiles.') :
              t('Verify your licence online before installing.','Vérifiez votre licence en ligne avant l’installation.')}</p>
          <dl>
            <dt>{t('Selection','Sélection')}</dt><dd>{chosen.length} / {pack.items.length}</dd>
            <dt>{local ? t('To generate','À générer') : t('To transfer','À transférer')}</dt><dd>{size(left)}</dd>
            <dt>{t('Installed size','Taille installée')}</dt><dd>{size(amount)}</dd>
            <dt>{t('Free space','Espace libre')}</dt><dd>{free}</dd>
          </dl>
          {!!pending.length && <button className="sb" disabled={!!busy || !mayInstall || !editable} onClick={()=>check(pending.map(a=>a.id))}>
            {t('Select paused items','Sélectionner les transferts suspendus')} · {size(pendingBytes)}
          </button>}
          {low && <p role="alert" className="pd-alert">{t('Free at least ','Libérez au moins ')+size(left-(catalogue?.available??0))}</p>}
          {progress!==undefined && <progress aria-label={t('Installation progress','Progression')} max={Math.max(1,amount)} value={progress} />}
          {busy==='transfer' ? <button className="sb" onClick={()=>{stopping.current=true}}><Pause/>{t('Pause','Suspendre')}</button> :
            <PreviewActions access={packAccess} licence={pack.purchaseOnly||!pack.canUse?
              {label:licence,locked:!pack.canUse}:undefined}>
              <button className="sb dark" disabled={!!busy || !editable || mayInstall&&(!!low || !chosen.length)}
                onClick={()=>mayInstall?transfer():show('terms')}>
                <Download/>{done ? t('Resume','Reprendre') : local ? t('Install','Installer') : t('Download','Télécharger')} · {size(left)}
              </button>
            </PreviewActions>}
          <button data-access="action.packs.manage_storage" className="sb" disabled={!!busy} onClick={()=>changeTab('storage')}><HardDrive/>{t('Manage storage','Gérer le stockage')}</button>
        </>}
        {storage && <>
          <p>{t('Files pinned to a saved project are protected. Remove unused copies without ending your licence.','Les fichiers d’un projet enregistré sont protégés. Supprimez les copies inutiles sans résilier votre licence.')}</p>
          <dl>
            <dt>{t('Installed files','Fichiers installés')}</dt><dd>{size(sum(downloaded,'bytes'))}</dd>
            <dt>{t('Partial transfers','Transferts partiels')}</dt><dd>{size(pendingBytes)}</dd>
            <dt>{t('Selected for removal','À supprimer')}</dt><dd>{size(done)}</dd>
          </dl>
          <p>{t('Only media files are counted. Database and filesystem overhead may vary.', 'Seuls les médias sont comptés. Les frais de stockage du système peuvent varier.')}</p>
          <button data-access="action.packs.review_removal" className="sb dark" disabled={!done || !!busy || !editable} onClick={()=>show('remove')}>
            <Trash2/>{t('Review removal','Vérifier la suppression')} · {size(done)}
          </button>
          <button data-access="action.packs.manage_installations" className="sb" disabled={!!busy} onClick={()=>changeTab('purchases')}><FolderOpen/>{t('Manage installations','Gérer les installations')}</button>
        </>}
      </aside>
      </div>
      {dialog && <Dialog title={dialog==='remove' ? t('Remove local files?','Supprimer les fichiers locaux ?') :
        dialog==='terms' ? t('Pack licence','Licence du pack') : title(current)}
        width={dialog==='preview'?720:540} close={()=>show(undefined)}>
        <div className="pd-dialog">
          {dialog==='preview' && <><div className="pd-zoom"><Sample item={current} pack={pack} playable /></div>
            <div className="pd-between">
              <button className="sb" aria-label={t('Previous item','Élément précédent')} disabled={previewIndex <= 0}
                onClick={()=>previewAt(previewIndex - 1)}><ChevronLeft/></button>
              {previewIndex + 1} / {previewItems.length}
              <button className="sb" aria-label={t('Next item','Élément suivant')} disabled={previewIndex + 1 >= previewItems.length}
                onClick={()=>previewAt(previewIndex + 1)}><ChevronRight/></button>
            </div></>}
          {dialog==='terms' && <>
            <h3>{title(pack)} · {licence}</h3>
            <p>{fr ? pack.rightsFr : pack.rights}</p>
            <p>{local ? t('No payment or renewal. Original files are generated on this installation.','Aucun paiement ou renouvellement. Fichiers originaux générés sur cette installation.') :
              t('A separate annual pack renews independently from your Verso subscription. Verify pricing, renewal and refunds in the offer before checkout.',
                'Un pack annuel se renouvelle indépendamment de votre abonnement Verso. Vérifiez le prix, le renouvellement et les remboursements.')}</p>
            {pack.purchaseOnly && <p>{t(
              'This licence covers version '+pack.version+' of this collection only. Use Restore purchases on each device.',
              'Cette licence couvre uniquement la version '+pack.version+' de cette collection. Restaurez vos achats sur chaque appareil.'
            )}</p>}
            {features.plans && !local && !pack.canUse && (offer && matching ?
              <AnnualButton offerKey={pack.rule} /> : <p>{t('Checkout unavailable.','Paiement indisponible.')}</p>)}
            <button className="sb" onClick={()=>show(undefined)}>{t('Back to previews','Retour aux aperçus')}</button>
          </>}
          {dialog==='remove' && <>
            <p>{t('This removes the selected local files and their partial transfers. Your purchase records stay intact.',
              'Les fichiers locaux sélectionnés et leurs transferts partiels seront supprimés. Vos achats sont conservés.')}</p>
            <ul>{chosen.map(a=><li key={a.id}>{title(a)} · {size(a.received)}</li>)}</ul>
            <div className="pd-row"><button className="sb" onClick={()=>show(undefined)}><X/>{t('Cancel','Annuler')}</button>
              <button className="sb dark" onClick={remove}><Trash2/>{t('Remove copies','Supprimer les copies')}</button>
            </div>
          </>}
        </div>
      </Dialog>}
    </>}
  </div>
}
