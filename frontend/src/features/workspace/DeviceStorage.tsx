import { useEffect, useState } from 'react'
import { Box, Folder, HardDrive, Images, Package, PackagePlus } from 'lucide-react'
import { features } from '../../app/release'
import { usePolicy } from '../../app/Policy'
import { native } from '../../adapters/platform'
import { Dialog } from '../../ui/UI'
import { releaseEditorImages } from '../rendering/render'
import { deviceUsage, formatSize, unlinkedImages } from './deviceUsage'
import { DeviceRow } from './DeviceRow'
import { PackMirror } from './PackMirror'
import { parseWorkspaceFiles } from './workspaceFileUsage'
import './deviceStorage.css'

export type DeviceActions = { packs: () => void; media: () => void; projects: () => void; install: () => void }
type Usage = Awaited<ReturnType<typeof deviceUsage>>
type Props = { workspace: string; actions: DeviceActions }

export default function DeviceStorage({ workspace, actions }: Props) {
  const { fr, can, enabled, plan } = usePolicy()
  const assets = can('assets.read'), projects = can('projects.read')
  const packs = assets && features.packs && enabled('packs')
  const write = packs && can('assets.write')
  const t = (en: string, french: string) => fr ? french : en
  const size = (n: number) => formatSize(n, fr)
  const [version, refresh] = useState(0)
  const [data, show] = useState<Usage>()
  const [error, fail] = useState(false)
  const [modal, setModal] = useState<'location'|'sources'|'review'|'cache'>()
  const [message, notify] = useState('')
  useEffect(() => {
    let live = true
    show(undefined)
    fail(false)
    setModal(undefined)
    deviceUsage(workspace, assets, packs)
      .then(info => { if (live) show(info) })
      .catch(() => { if (live) fail(true) })
    return () => { live = false }
  }, [workspace, assets, packs, write, projects, plan, version])
  if (!data) return error ? <p role="alert">
    {t('Could not read local storage.','Lecture du stockage local impossible.')}
    <button className="sb" onClick={() => refresh(v => v+1)}>{t('Retry','Réessayer')}</button>
  </p> : <progress/>
  const media = data.mediaCount + ' ' + (data.mediaCount === 1 ? t('file','fichier') : t('files','fichiers')) + ' · ' + size(data.media)
  const inventory = data.packCount + (data.packCount === 1 ? ' pack' : ' packs') + ' · ' + size(data.packs)
  const measured=projects&&assets?parseWorkspaceFiles(data.disk?.files):undefined
  const measuredParts=measured?[
    [t('Database and journal','Base de données et journal'),measured.database,'#509d85'],
    [t('Library files','Fichiers de bibliothèque'),measured.library,'#369675'],
    [t('Preview and derived files','Aperçus et fichiers dérivés'),measured.cache,'#6e94b0'],
    [t('Recovery copies','Copies de récupération'),measured.recovery,'#8a78ad'],
    [t('Pack files','Fichiers de packs'),measured.packs,'#c3994b'],
    [t('Export files','Fichiers exportés'),measured.exports,'#94999e']
  ] as const:[]
  const projectSize = projects ? data.disk?.projects : undefined
  const free = data.disk?.free??data.free
  const capacity=data.disk&&Number.isSafeInteger(data.disk.capacity)&&data.disk.capacity!>0&&Number.isSafeInteger(data.disk.free)&&data.disk.free>=0&&data.disk.free<=data.disk.capacity!?data.disk.capacity:undefined
  const total = data.packs + data.media + (projectSize??0)
  const parts = [
    ...(projectSize!==undefined?[[t('Projects and history','Projets et historique'),projectSize,'#509d85'] as const]:[]),
    ['Images', data.photos, '#369675'],
    [t('Recordings','Enregistrements'), data.recordings, '#6e94b0'],
    ['Packs', data.packs - data.retained, '#c3994b'],
    [t('Retained files','Fichiers conservés'), data.retained, '#94999e'],
  ] as const
  const close = () => setModal(undefined)
  const folder = data.folder?.name || t('On this device','Sur cet appareil')
  return <section className="ds-settings">
    <h2>{t('Storage','Stockage')}</h2>
    {assets && <>
      {capacity!==undefined&&data.disk&&<>
        <h3>{t('Workspace volume','Volume de travail')}</h3>
        <div className="ds-box">
          <div className="ds-overview"><strong>{size(capacity)} {t('capacity','de capacité')}</strong><small>{size(data.disk.free)} {t('available to you','disponibles')}</small></div>
          <div className="ds-meter" role="img" aria-label={t('Volume capacity and currently available bytes','Capacité et octets actuellement disponibles')}>
            <span style={{background:'var(--f-muted)',flex:capacity-data.disk.free}}/><span style={{background:'#509d85',flex:data.disk.free}}/>
          </div>
          <small className="ds-measured-scope">{t('This volume is shared with other files; capacity is not Verso-only usage.','Ce volume est partagé avec d’autres fichiers ; la capacité n’est pas l’espace utilisé par Verso seul.')}</small>
        </div>
      </>}
      {measured&&<>
        <h3>{t('Workspace files on disk','Fichiers de l’espace sur le disque')}</h3>
        <div className="ds-box ds-disk-measurement">
          <div className="ds-overview">
            <strong>{size(measured.total)}</strong>
            {free!==undefined&&<small>{size(free)} {t('free on the workspace volume','libres sur le disque de travail')}</small>}
          </div>
          <div className="ds-meter-title"><small>{t('Measured workspace file lengths','Taille des fichiers mesurés')}</small><small>{measured.complete?t('Selected workspace only','Cet espace uniquement'):t('Partial measurement','Mesure partielle')}</small></div>
          <div className="ds-meter" role="img" aria-label={t('Breakdown of workspace file lengths','Répartition des tailles de fichiers')}>
            {measuredParts.map(([name,bytes,color])=><span key={name} style={{background:color,flex:bytes}}/>)}
          </div>
          <div className="ds-legend">{measuredParts.map(([name,bytes,color])=><small key={name}><i style={{background:color}}/>{name} · {size(bytes)}</small>)}</div>
          <small className="ds-measured-scope">{t('File lengths, not allocated disk blocks. Other workspaces, linked folders and browser storage are excluded.','Tailles de fichiers, non blocs alloués. Autres espaces, dossiers liés et stockage web exclus.')}</small>
          {!measured.complete&&<small className="ds-measured-scope" role="status">{t('Some files could not be measured. This is a partial total.','Certains fichiers n’ont pas été mesurés. Ce total est partiel.')}</small>}
        </div>
      </>}
      <h3>{data.disk?t('Local content bytes','Taille du contenu local'):t('Local media and packs','Médias et packs locaux')}</h3>
      <div className="ds-box">
        <div className="ds-overview">
          <strong>{size(total)}</strong>
          {free !== undefined && !measured && <small>{size(free)} {data.disk?t('free on the workspace volume','libres sur le disque de travail'):t('estimated browser allowance remaining','restants selon l’estimation du navigateur')}</small>}
        </div>
        <div className="ds-meter-title"><small>{data.disk?t('Logical content sizes','Tailles logiques du contenu'):t('Breakdown of measured files','Répartition des fichiers mesurés')}</small><small>{data.disk?t('Not added to disk file lengths','Non ajouté aux tailles de fichiers'):t('Not disk capacity','Pas la capacité du disque')}</small></div>
        <div className="ds-meter" role="img" aria-label={data.disk?t('Breakdown of logical content sizes','Répartition des tailles logiques'):t('Breakdown of measured files','Répartition des fichiers mesurés')}>
          {parts.map(([name, bytes, color]) => <span key={name} style={{background: color, flex: bytes}}/>)}
        </div>
        <div className="ds-legend">{parts.map(([name, bytes, color]) =>
          <small key={name}><i style={{background: color}}/>{name} · {size(bytes)}</small>)}</div>
      </div>
    </>}
    {(projects || assets) && <>
    <h3>{t('Folders','Dossiers')}</h3>
    <div className="ds-box">
      {projects && <DeviceRow icon={Folder} title={t('Saved projects','Projets enregistrés')}
        note={data.disk?.folder||(native ? t('On this device','Sur cet appareil') : t('Workspace storage','Stockage de l’espace'))}>
        <button className="sb" onClick={actions.projects}>{t('Open','Ouvrir')}</button>
      </DeviceRow>}
      {packs && <DeviceRow icon={HardDrive} title={t('Asset library','Bibliothèque de ressources')} note={folder}>
        {write && <button className="sb" onClick={() => setModal('location')}>{t('Move folder','Déplacer le dossier')}</button>}
      </DeviceRow>}
      {assets && <DeviceRow icon={Package} title={packs ? t('Installed packs','Packs installés') : t('Asset sources','Sources des ressources')} note={packs ? inventory : media}>
        <button className="sb" onClick={() => setModal('sources')}>{t('Manage','Gérer')}</button>
      </DeviceRow>}
    </div>
    </>}
    {data.folder&&!data.folder.accessible&&<p role="alert" className="ds-unavailable">
      {t('The asset folder is unavailable. Reconnect it or choose Move folder → Use device copy.',
        'Le dossier est inaccessible. Reconnectez-le ou choisissez Déplacer le dossier → Utiliser la copie locale.')}
      <button className="sb" onClick={()=>refresh(n=>n+1)}>{t('Check again','Revérifier')}</button>
    </p>}
    <h3>{t('Maintenance','Entretien')}</h3>
    <div className="ds-box">
      <DeviceRow title={t('Preview cache','Cache des aperçus')} note={t('Images will reload as you work.','Les images se rechargeront à la demande.')}>
        <button type="button" className="sb" onClick={()=>setModal('cache')}>{t('Clear cache','Vider le cache')}</button>
      </DeviceRow>
      {projects && assets && <DeviceRow title={t('Review unlinked images','Vérifier les images non liées')}
        note={t('Check original files against saved designs.','Comparer les originaux aux créations enregistrées.')}>
        <button className="sb" onClick={() => setModal('review')}>{t('Review files','Vérifier les fichiers')}</button>
      </DeviceRow>}
    </div>
    {message && <p role="status">{message}</p>}
    {modal === 'sources' && assets && <Dialog width={550} title={t('Asset sources','Sources des ressources')} close={close} closeLabel={t('Dismiss','Fermer la fenêtre')}>
      <div className="ds-dialog">
        <DeviceRow icon={Box} title={t('Included with Verso','Inclus avec Verso')} note={t('Default designs, fonts and sounds','Créations, polices et sons par défaut')}/>
        {packs && <DeviceRow icon={Package} title={t('Installed packs','Packs installés')} note={inventory}>
          <button className="sb" onClick={actions.packs}>{t('Manage','Gérer')}</button>
        </DeviceRow>}
        <DeviceRow icon={Images} title={t('Your media','Vos médias')} note={media}>
          <button className="sb" onClick={actions.media}>{t('Open','Ouvrir')}</button>
        </DeviceRow>
        <p>{t('Editing a project copy leaves the starter and source assets unchanged.',
          'Modifier une copie de projet préserve le modèle et les ressources d’origine.')}</p>
        <footer><button className="sb" onClick={close}>{t('Close','Fermer')}</button>
          {write && <button className="sb dark" onClick={() => { close(); actions.install() }}>
            <PackagePlus size={17}/>{t('Import pack','Importer un pack')}
          </button>}
        </footer>
      </div>
    </Dialog>}
    {modal==='cache'&&<Dialog title={t('Clear preview cache?','Vider le cache des aperçus ?')} close={close} width={455}>
      <div className="ds-dialog">
        <p>{t('Only images held in preview memory will be released. Your projects, originals and installed packs stay intact.',
          'Seules les images en mémoire seront libérées. Vos projets, originaux et packs restent intacts.')}</p>
        <footer>
          <button className="sb" onClick={close}>{t('Cancel','Annuler')}</button>
          <button className="sb dark" onClick={()=>{
            releaseEditorImages()
            notify(t('Preview memory cleared.','Mémoire des aperçus libérée.'))
            close()
          }}>{t('Clear cache','Vider le cache')}</button>
        </footer>
      </div>
    </Dialog>}
    {modal === 'location' && write && <PackMirror {...{workspace,folder,close}} external={data.external} withImports={data.folder?.imports}
      upperBound={data.packs-data.retained+data.selectable}
      done={() => {
        refresh(v=>v+1)
        notify(t('Library location updated.','Emplacement de la bibliothèque mis à jour.'))
      }}/>}
    {modal === 'review' && assets && projects && <ImageReview {...{workspace,fr,close}} media={actions.media}/>}
  </section>
}

function ImageReview({workspace,fr,close,media}: {workspace:string; fr:boolean; close:()=>void; media:()=>void}) {
  const [rows, list] = useState<Awaited<ReturnType<typeof unlinkedImages>>>()
  const [failed, fail] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    unlinkedImages(workspace,controller.signal).then(list).catch(()=>fail(true))
    return () => controller.abort()
  },[workspace])
  const t = (en:string, french:string) => fr ? french : en
  return <Dialog width={490} title={t('Review unlinked images','Vérifier les images non liées')} close={close} closeLabel={t('Dismiss','Fermer la fenêtre')}>
    <div className="ds-dialog">
      {!rows ? (failed ? <p role="alert">{t('Could not check all designs. Check the asset folder connection and your permissions.',
          'Accès incomplet. Vérifiez la connexion du dossier et vos autorisations.')}</p> : <progress/>) :
        <><strong>{rows.length} {rows.length === 1 ? t('original without a matching link','original sans lien correspondant') : t('originals without a matching link','originaux sans lien correspondant')}</strong>
          {rows.length > 0 && <ul>{rows.map(row=><li key={row.id}>{row.name}</li>)}</ul>}</>}
      <p>{t('Only saved designs with original-image links were checked. Other copies may exist. No files will be deleted.',
        'Seules les créations enregistrées avec des liens vers les originaux ont été vérifiées. D’autres copies peuvent exister. Aucun fichier ne sera supprimé.')}</p>
      <footer><button className="sb" onClick={close}>{t('Close','Fermer')}</button>
        <button className="sb dark" onClick={media}>{t('Open media','Ouvrir les médias')}</button></footer>
    </div>
  </Dialog>
}
