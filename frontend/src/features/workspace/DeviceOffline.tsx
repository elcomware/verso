import { useEffect, useState } from 'react'
import { Bookmark, CloudOff, Folder, HardDrive, History, RefreshCw } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { native, browserDrafts } from '../../adapters/platform'
import { profileKeys } from '../../adapters/profileKeys'
import { browserRequest } from '../../adapters/offline/storage'
import { durableStorage, prepareDraft } from '../../adapters/offline/install'
import { useOperation } from '../../ui/useOperation'
import type { Status } from '../plans/Billing'
import type { Summary, Project } from '../projects/model'
import { request } from '../projects/project'
import { OfflineResources } from './OfflineResources'
import type { DeviceActions } from './DeviceStorage'
import { DeviceRow } from './DeviceRow'
import {offlinePins,changeOfflinePins,offlinePinEvent,offlinePinLimit,type PinMode} from './offlinePins'
import './deviceStorage.css'

type Props = { workspace:string; status:Status; projects:Summary[]; stars:string[]; actions:DeviceActions; save:()=>Promise<void>; workspaceName:string }
async function check(guest:boolean) {
  const persistent = await durableStorage()
  if (!guest) return { persistent, ready:native, count:0 }
  const response = await browserRequest('/api/projects')
  if (!response.ok) throw Error()
  const drafts:Summary[] = await response.json()
  const registration = await navigator.serviceWorker?.getRegistration('/offline/')
  const cached = await window.caches?.match('/offline/studio.html')
  return {persistent, ready:!!(registration?.active && cached && drafts.length), count:drafts.length}
}
export default function DeviceOffline({workspace,status,projects,stars,actions,save,workspaceName}:Props) {
  const {fr,can,plan} = usePolicy()
  const t = (en:string,french:string) => fr ? french : en
  const read = can('projects.read')
  const write = can('projects.write')
  const guest = read && !native && workspace === profileKeys.device && !status.accountEnabled &&
    !status.configured && !status.matrix && !status.signedIn
  const [result,set] = useState<Awaited<ReturnType<typeof check>>>()
  const [checked,refresh] = useState(0)
  const [time,stamp] = useState<Date>()
  const [saving,busy] = useState(false)
  const [error,fail] = useState('')
  const [last,saved] = useState('')
  const [selected,select] = useState('')
  const [pins,setPins]=useState(()=>offlinePins(workspace))
  const begin = useOperation(workspace,guest,read,write,plan)
  useEffect(() => {
    let live = true
    set(undefined)
    stamp(undefined)
    fail('')
    check(guest).then(info => {
      if (live) { set(info); stamp(new Date()) }
    }).catch(() => { if (live) fail(t('Storage check failed.','Vérification du stockage impossible.')) })
    return () => { live = false }
  },[guest,workspace,checked])
  useEffect(()=>{select('');saved('');setPins(offlinePins(workspace))},[workspace,guest])
  useEffect(()=>{
    const changed=()=>{setPins(offlinePins(workspace));refresh(v=>v+1)}
    window.addEventListener(offlinePinEvent,changed)
    window.addEventListener('storage',changed)
    return()=>{window.removeEventListener(offlinePinEvent,changed);window.removeEventListener('storage',changed)}
  },[workspace])
  function auto(mode:PinMode){
    try{changeOfflinePins(workspace,mode)}catch{fail(t('Could not save automatic copy preference.','Impossible d’enregistrer la préférence de copie.'))}
  }
  const favourites = projects.filter(item => stars.includes(item.id))
  const recent = projects.slice(0,10)
  const target = projects.find(item=>item.id===selected) ?? favourites[0] ?? recent[0]
  async function copy() {
    if (!guest || !write || !target || saving) return
    const guard = begin()
    busy(true); fail(''); saved('')
    try {
      const project = await request<Project>('/'+encodeURIComponent(target.id))
      guard()
      await prepareDraft(project)
      guard()
      saved(project.name)
      refresh(v=>v+1)
    } catch {
      fail(t('Offline copy unavailable. Check the guest workspace, connection and storage.',
        'Copie hors ligne impossible. Vérifiez l’espace invité, la connexion et le stockage.'))
    } finally { busy(false) }
  }
  const ready = result?.ready
  const title = !result ? t('Offline status','État hors ligne') : ready ?
    (native ? t('Local workspace','Espace local') : t('Offline drafts ready','Brouillons hors ligne prêts')) :
    guest ? t('Prepare a copy for offline work','Préparer une copie hors ligne') :
      t('Connected workspace','Espace connecté')
  return <section className="ds-settings ds-offline">
    <h2>{t('Offline access','Accès hors ligne')}</h2>
    <div className="ds-box">
      <DeviceRow icon={CloudOff} title={title} note={time ? t('Checked at ','Vérifié à ')+time.toLocaleTimeString(fr?'fr':'en',{hour:'2-digit',minute:'2-digit'}) : t('Checking this device…','Vérification de cet appareil…')}>
        <button className="sb" disabled={saving} onClick={()=>refresh(v=>v+1)}><RefreshCw size={15}/>{t('Check again','Revérifier')}</button>
      </DeviceRow>
    </div>
    {read && <>
      <h3>{t('Saved designs','Créations enregistrées')}</h3>
      <small className="ds-section-note">{t('These are project shortcuts, not automatically downloaded copies.','Ces raccourcis ne sont pas des copies téléchargées automatiquement.')}</small>
      <div className="ds-box">
        <DeviceRow icon={Bookmark} title={t('Favourites','Favoris')} note={favourites.length+' '+t('saved projects','projets enregistrés')}/>
        <DeviceRow icon={History} title={t('Recent projects','Projets récents')} note={recent.length?recent.length+' · '+recent[0].name:t('No saved designs','Aucune création')}>
          <button className="sb" onClick={actions.projects}>{t('My projects','Mes projets')}</button>
        </DeviceRow>
      </div>
    </>}
    <h3>{t('On this device','Sur cet appareil')}</h3>
    <div className="ds-box">
      {guest&&write&&!browserDrafts&&<DeviceRow icon={Bookmark} title={t('Automatic offline copies','Copies hors ligne automatiques')} note={t('Initial independent copies of up to five chosen designs; '+offlinePinLimit+' automatic copies total. Updated designs can be copied manually.','Copies initiales indépendantes de cinq créations au maximum ; '+offlinePinLimit+' copies automatiques au total. Copiez les mises à jour manuellement.')}>
        <select aria-label={t('Automatic offline copies','Copies hors ligne automatiques')} value={pins.mode} onChange={e=>auto(e.target.value as PinMode)} disabled={saving||!navigator.locks}>
          <option value="off">{t('Off','Désactivé')}</option><option value="favourites">{t('Favourites','Favoris')}</option><option value="recent">{t('Recent designs','Créations récentes')}</option>
        </select>
      </DeviceRow>}
      {guest&&pins.rows.some(r=>r.state==='saved')&&<DeviceRow title={t('Automatic copies saved','Copies automatiques enregistrées')} note={String(pins.rows.filter(r=>r.state==='saved').length)}/>}
      {guest&&pins.rows.some(r=>r.state==='failed'||r.state==='pending')&&<p role="status">{t('Some automatic copies are unconfirmed. Use Save offline copy to retry individually.','Certaines copies ne sont pas confirmées. Utilisez Copier hors ligne pour réessayer.')}</p>}
      {guest && target && write && !browserDrafts && <div className="ds-copy">
        <label>{t('Saved version to copy','Version enregistrée à copier')}
          <select disabled={saving} value={target.id} onChange={e=>select(e.target.value)}>
            {projects.map(item=><option key={item.id} value={item.id}>{stars.includes(item.id)?'★ ':''}{item.name}</option>)}
          </select>
        </label>
        <button className="sb dark" disabled={saving} onClick={copy}>{t('Save offline copy','Copier hors ligne')}</button>
      </div>}
      {guest && result && <DeviceRow icon={Folder} title={t('Offline drafts','Brouillons hors ligne')} note={String(result.count)}>
        {ready && !browserDrafts && <a className="sb" target="_blank" rel="noopener" href="/offline/studio.html#canvas">{t('Open drafts','Ouvrir les brouillons')}</a>}
      </DeviceRow>}
      {!native && result && <DeviceRow icon={HardDrive} title={t('Browser storage','Stockage du navigateur')}
        note={result.persistent ? t('Persistent storage granted','Stockage persistant autorisé') :
          t('Your browser may free space. Keep a separate backup.','Le navigateur peut libérer de l’espace. Conservez une sauvegarde séparée.')}/>}
      {(native || !guest) && <DeviceRow icon={HardDrive} title={t('Projects','Projets')}
        note={native ? t('Local saves are available without a connection.','Les sauvegardes locales restent disponibles sans connexion.') :
          t('Browser drafts are limited to guest designs.','Les brouillons du navigateur sont réservés aux créations invitées.')}/>}
    </div>
    <OfflineResources {...{workspace,workspaceName,actions,status,checked,save}}/>
    {saving && <progress/>}
    {error && <p role="alert">{error}</p>}
    {last && <p role="status">{t('Saved offline','Copie hors ligne enregistrée')} · {last}</p>}
    <p>{guest && t('Offline copies are independent. Import your edits manually. ',
      'Les copies hors ligne sont indépendantes. Importez vos modifications manuellement. ')}
      {t('Online search and publishing require an internet connection.','La recherche en ligne et la publication nécessitent une connexion internet.')}</p>
  </section>
}
