import { useState } from 'react'
import { Folder, FolderOpen } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { creativeLibrary } from '../../adapters/creativeLibrary'
import { saveBlob } from '../../adapters/platform'
import { packExtension } from '../../ports/nativeFiles'
import { Dialog } from '../../ui/UI'
import { useOperation } from '../../ui/useOperation'
import { DeviceRow } from './DeviceRow'

type Picker = { showDirectoryPicker?: (options: { mode: 'readwrite' }) => Promise<FileSystemDirectoryHandle> }
export function PackMirror({workspace,folder,external,close,done}: {
  workspace:string; folder:string; external:boolean; close:()=>void; done:()=>void
}) {
  const { fr, can, plan, requireAccess } = usePolicy()
  const t = (en:string, french:string) => fr ? french : en
  const picker = (window as Window & Picker).showDirectoryPicker
  const [target, choose] = useState<FileSystemDirectoryHandle>()
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const begin = useOperation(workspace,plan,can('assets.write'),can('assets.read'))
  async function run(action: 'choose'|'apply'|'reset'|'backup') {
    if (busy || !requireAccess('packs') || !can('assets.write')) return
    const guard = begin()
    wait(true)
    fail('')
    try {
      if (action === 'choose') {
        const dir = await picker!.call(window, {mode:'readwrite'})
        guard()
        choose(dir)
      } else if (action === 'backup') {
        const { backup, shareable } = await import('../media/versopack')
        const store = creativeLibrary(workspace,guard)
        const portable = (await store.list()).filter(p=>shareable(p.manifest))
        guard()
        if (!portable.length) return fail(t('No eligible packs.','Aucun pack admissible.'))
        const bundles = []
        for (const pack of portable) {
          guard()
          bundles.push(await store.open(pack))
        }
        const archive = await backup(bundles)
        guard()
        if (await saveBlob(archive,'Verso-library'+packExtension) !== 'cancelled') close()
      } else {
        if (action === 'apply' && !target) return
        await creativeLibrary(workspace,guard).relocate(action === 'reset' ? undefined : target)
        guard()
        done()
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError')
        fail(action === 'backup' ? t('Could not export the packs.','Export des packs impossible.') :
          t('Could not verify the folder. Your original library is unchanged.',
            'Vérification impossible. La bibliothèque d’origine reste intacte.'))
    } finally { wait(false) }
  }
  const dismiss = () => { if (!busy) close() }
  return <Dialog title={t('Mirror the pack library','Copie miroir des packs')} width={540} close={dismiss}
    closeLabel={t('Close','Fermer')}>
    <div className="ds-dialog" aria-busy={busy}>
      {picker && <small>{t('Copy and verify public pack files in a new Verso folder. Private packs and imported media stay here.',
        'Copiez et vérifiez les packs publics dans un nouveau dossier Verso. Les packs privés et médias importés restent ici.')}</small>}
      <DeviceRow icon={Folder} title={t('Current location','Emplacement actuel')} note={folder}/>
      {picker ? <DeviceRow icon={FolderOpen} title={t('New folder','Nouveau dossier')} note={target?.name || t('Select a destination','Choisissez une destination')}>
        <button className="sb" disabled={busy} onClick={() => run('choose')}>{t('Choose folder','Choisir un dossier')}</button>
      </DeviceRow> : <small>{t('This app cannot mirror a folder. Export eligible CC0 and CC BY packs as a separate backup. Private packs, projects and uploads are excluded.',
          'Le miroir est indisponible ici. Exportez une sauvegarde des packs CC0 et CC BY admissibles. Les packs privés, les projets et les imports sont exclus.')}</small>}
      {(picker || external) && <p>{t('Keep the drive connected during verification. Verso retains the originals on this device. Disconnecting a mirror leaves the folder intact.',
        'Gardez le disque connecté pendant la vérification. Verso conserve les originaux sur cet appareil. Déconnecter un miroir préserve son dossier.')}</p>}
      {busy && <progress/>}
      {error && <strong role="alert">{error}</strong>}
      <footer>
        <button className="sb" disabled={busy} onClick={dismiss}>{t('Cancel','Annuler')}</button>
        {external && <button className="sb" disabled={busy} onClick={()=>run('reset')}>{t('Use device copy','Utiliser la copie locale')}</button>}
        {!picker && <button className="sb dark" disabled={busy} onClick={()=>run('backup')}>{t('Back up packs','Sauvegarder les packs')}</button>}
        {picker && <button className="sb dark"  disabled={!target || busy} onClick={()=>run('apply')}>
          {t('Start mirror','Activer le miroir')}
        </button>}
      </footer>
    </div>
  </Dialog>
}
