import { useState } from 'react'
import { FolderHeart } from 'lucide-react'
import { Mark } from '../../ui/UI'
import { useModalFocus } from '../../ui/useModalFocus'
import type {GuestCopyProject,GuestCopyTarget} from './LocalProfiles'
export type GuestTransfer={load:()=>Promise<{projects:GuestCopyProject[];targets:GuestCopyTarget[]}>;copy:(project:GuestCopyProject,target:GuestCopyTarget)=>Promise<void>;enter:(id:string)=>Promise<void>}

// The device guest store is already durable. Naming it keeps the same
// workspace, so IDs, history and local media never need to be copied.
export function GuestExit({
  fr,
  save,
  keep,
  transfer,
  leave,
  close,
}: {
  fr: boolean
  save: () => Promise<void>
  keep?: (name: string) => void
  transfer?:GuestTransfer
  leave: () => void
  close: () => void
}) {
  const [naming, edit] = useState(false)
  const [name, set] = useState('')
  const [busy, wait] = useState(false)
  const [error, warn] = useState(false)
  const [options,setOptions]=useState<{projects:GuestCopyProject[];targets:GuestCopyTarget[]}>()
  const [projectId,chooseProject]=useState('')
  const [targetId,chooseTarget]=useState('')
  const [copied,setCopied]=useState<GuestCopyTarget>()
  const selected=options?.projects.find(p=>p.id===projectId),destination=options?.targets.find(t=>t.id===targetId)
  const t = (en: string, french: string) => (fr ? french : en)
  const ref = useModalFocus()
  return (
    <dialog
      className="guest-retain-dialog"
      ref={ref}
      aria-labelledby="guest-retain-title"
      onCancel={(event) => {
        event.preventDefault()
        event.stopPropagation()
        if (!busy) close()
      }}
    >
      <div className="ss ss-welcome folio" lang={fr ? 'fr' : 'en'}>
        <div className="welcome-sheet">
          <header className="wel-top">
            <Mark size={38} />
            <span className="spacer ws-drag" />
          </header>
          <main className="wel-card" data-welcome-state="guestto">
            <section className="wel-form">
              <FolderHeart className="profile-icon" />
              <h1 id="guest-retain-title">{t('Keep your projects', 'Conserver vos projets')}</h1>
              <form
                className="guest-retain"
                onSubmit={async (e) => {
                  e.preventDefault()
                  if(busy||copied)return
                  if(transfer){
                    wait(true);warn(false)
                    try {
                      if(!options){await save();setOptions(await transfer.load());edit(true)}
                      else if(selected&&destination){await save();await transfer.copy(selected,destination);setCopied(destination)}
                    }catch{warn(true)}
                    finally{wait(false)}
                    return
                  }
                  if (!naming) {
                    edit(true)
                    return
                  }
                  if (!name.trim()||!keep) return
                  wait(true)
                  warn(false)
                  try {
                    await save()
                    keep(name.trim())
                    close()
                  } catch {
                    wait(false)
                    warn(true)
                  }
                }}
              >
                <p>
                  {t(
                    transfer?'Your guest work stays separate. Copy a self-contained poster to a named local profile; the original stays here.':'Your guest projects are on this device. Save them under a local profile or leave them here for your next visit.',
                    transfer?'Votre travail invité reste séparé. Copiez une affiche autonome dans un profil local ; l’original reste ici.':'Vos projets invités sont sur cet appareil. Conservez-les dans un profil local ou retrouvez-les lors de votre prochaine visite.',
                  )}
                </p>
                {naming && !transfer && (
                  <label>
                    {t('Display name', 'Nom affiché')}
                    <input
                      autoFocus
                      maxLength={28}
                      required
                      value={name}
                      onChange={(e) => set(e.target.value)}
                    />
                  </label>
                )}
                {options&&!copied&&<>
                  <label>{t('Guest poster','Affiche invitée')}<select aria-label={t('Guest poster','Affiche invitée')} value={projectId} onChange={e=>chooseProject(e.target.value)} disabled={busy}>
                    <option value="">{t('Choose a poster','Choisir une affiche')}</option>{options.projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
                  </select></label>
                  <label>{t('Destination profile','Profil de destination')}<select aria-label={t('Destination profile','Profil de destination')} value={targetId} onChange={e=>chooseTarget(e.target.value)} disabled={busy}>
                    <option value="">{t('Choose a profile','Choisir un profil')}</option>{options.targets.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}
                  </select></label>
                  {!options.projects.length||!options.targets.length?<small>{t('A saved poster and a named local profile are required.','Une affiche enregistrée et un profil local sont requis.')}</small>:
                  selected&&destination?<small>{t('Copy ','Copier ')}{selected.name}{t(' to ',' vers ')}{destination.name}{t('. The guest original remains unchanged.','. L’original invité reste inchangé.')}</small>:null}
                  <small>{t('For other formats or posters with separate media, use the editable project export and import.','Pour les autres formats ou médias séparés, utilisez l’exportation puis l’importation du projet modifiable.')}</small>
                </>}
                {copied&&<p role="status">{t('Copied to ','Copié vers ')}{copied.name}{t('. Original kept.','. Original conservé.')}</p>}
                {error && (
                  <p role="alert">
                    {t(
                      transfer?'Could not copy this poster. Your guest original is unchanged; check the destination, existing copies and the media.':'Could not save. Your workspace is still open.',
                      transfer?'Impossible de copier cette affiche. L’original invité est inchangé ; vérifiez la destination, les copies et les médias.':'Enregistrement impossible. Votre espace reste ouvert.',
                    )}
                  </p>
                )}
                {copied&&transfer?<button className="sb dark" type="button" disabled={busy} onClick={async()=>{
                  wait(true);warn(false);try{await transfer.enter(copied.id)}catch{warn(true);wait(false)}
                }}>{t('Open destination profile','Ouvrir le profil de destination')}</button>:
                <button className="sb dark" type="submit" disabled={busy || (transfer?!!options&&(!selected||!destination):naming&&!name.trim())}>
                  {transfer&&options?t('Copy poster','Copier l’affiche'):naming?t('Save and continue', 'Enregistrer et continuer'):t('Save to a profile', 'Enregistrer dans un profil')}
                </button>}
                <button className="sb" type="button" disabled={busy} onClick={close}>
                  {t('Return to workspace', 'Retour à l’espace')}
                </button>
                {!naming && (
                  <button type="button" className="sb wel-quiet" onClick={leave}>
                    {t('Leave without naming', 'Quitter sans nommer')}
                  </button>
                )}
              </form>
            </section>
          </main>
        </div>
        <div className="welcome-art" aria-hidden="true" />
      </div>
    </dialog>
  )
}
