import { useState } from 'react'
import { Folder, FolderOpen } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { chooseDirectory, folderPicker, type Directory } from '../../adapters/libraryFolder'
import { formatSize } from './deviceUsage'
import { creativeLibrary } from '../../adapters/creativeLibrary'
import { saveBlob } from '../../adapters/platform'
import { packExtension } from '../../ports/nativeFiles'
import { Dialog } from '../../ui/UI'
import { useOperation } from '../../ui/useOperation'
import { DeviceRow } from './DeviceRow'

export function PackMirror({workspace,folder,external,close,done,upperBound,withImports}: {
  workspace:string; upperBound:number; withImports?:boolean; folder:string; external:boolean; close:()=>void; done:()=>void
}) {
  const { fr, can, plan, requireAccess } = usePolicy()
  const t = (en:string, french:string) => fr ? french : en
  const picker = folderPicker()
  const [target, choose] = useState<Directory>()
  const [imports,include]=useState(!!withImports)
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
        choose(undefined)
        const dir = await chooseDirectory()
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
        await creativeLibrary(workspace,guard).relocate(action === 'reset' ? undefined : target,action==='apply'&&imports)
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
  return <Dialog title={picker?t('Move the asset library','Déplacer la bibliothèque'):t('Back up the library','Sauvegarder la bibliothèque')} width={540} close={dismiss}
    closeLabel={t('Close','Fermer')}>
    <div className="ds-dialog" aria-busy={busy}>
      {picker && <small>{t('Verso will copy and verify public pack files before switching folders. Private packs, recordings and project data stay on this device.',
        'Verso copie et vérifie les packs publics avant de changer de dossier. Les packs privés, enregistrements et projets restent sur cet appareil.')}</small>}
      <DeviceRow icon={Folder} title={t('Current location','Emplacement actuel')} note={folder}/>
      {picker ? <DeviceRow icon={FolderOpen} title={t('New folder','Nouveau dossier')} note={target?.name || t('Select a destination','Choisissez une destination')}>
        <button className="sb" disabled={busy} onClick={() => run('choose')}>{t('Choose folder','Choisir un dossier')}</button>
      </DeviceRow> : <small>{t('Folder access is unavailable here. Export eligible CC0 and CC BY packs as a separate backup. Private packs, projects and uploads are excluded.',
          'L’accès aux dossiers est indisponible ici. Exportez une sauvegarde des packs CC0 et CC BY admissibles. Les packs privés, les projets et les imports sont exclus.')}</small>}
      {picker&&<label className="ds-imports">
        <input type="checkbox" disabled={busy} checked={imports} onChange={e=>include(e.target.checked)}/>
        {t('Include original images from My uploads, including future imports.',
          'Inclure les originaux de Mes imports et les prochaines images importées.')}
      </label>}
      {(picker || external)&&<p>
        {picker&&t('Allow up to ','Prévoyez jusqu’à ')}{picker&&formatSize(upperBound,fr)}{picker&&'. '}
        {target&&'host' in target&&formatSize(target.free,fr)+t(' free',' disponibles')+(Number.isSafeInteger(target.capacity)&&target.capacity!>=target.free?t(' of ',' sur ')+formatSize(target.capacity!,fr):'')+'. '}
        {t('Use a private folder. Keep the drive connected. A recovery copy stays here until you switch back.',
          'Choisissez un dossier privé. Gardez le disque connecté. Une copie de secours reste sur cet appareil.')}
      </p>}
      {busy && <progress/>}
      {error && <strong role="alert">{error}</strong>}
      <footer>
        <button className="sb" disabled={busy} onClick={dismiss}>{t('Cancel','Annuler')}</button>
        {external && <button className="sb" disabled={busy} onClick={()=>run('reset')}>{t('Use device copy','Utiliser la copie locale')}</button>}
        {!picker && <button className="sb dark" disabled={busy} onClick={()=>run('backup')}>{t('Back up packs','Sauvegarder les packs')}</button>}
        {picker && <button className="sb dark"  disabled={!target || busy} onClick={()=>run('apply')}>
          {t('Move library','Déplacer la bibliothèque')}
        </button>}
      </footer>
    </div>
  </Dialog>
}
