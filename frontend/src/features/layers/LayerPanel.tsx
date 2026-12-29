import {ClipboardPaste,Copy,CopyPlus,FolderPlus} from 'lucide-react'
import type { useCanvas } from '../canvas/Canvas'
import './layerPanel.css'
export { GroupHeading, GroupInspector, GroupBar } from './GroupControls'

type Engine = ReturnType<typeof useCanvas>
export function LayerCommands({ a }: { a: Engine }) {
  const t = (en: string, fr: string) => a.fr ? fr : en
  const tools = a.layerTools
  const grouped = !!a.group
  return (
    <div className="pe-commands" role="group" aria-label={t('Layer actions', 'Actions des calques')}>
      <button
        type="button"
        aria-label={t('Duplicate', 'Dupliquer')}
        title={grouped ? t('Duplicate group', 'Dupliquer le groupe') : t('Duplicate layer', 'Dupliquer le calque')}
        disabled={!a.item}
        data-access={tools.blockedCopy??'layer.duplicate'} onClick={tools.duplicate}
      >
        <CopyPlus aria-hidden="true" />
      </button>
      <button
        type="button"
        aria-label={t('Copy', 'Copier')}
        title={grouped ? t('Copy group', 'Copier le groupe') : t('Copy layer', 'Copier le calque')}
        disabled={!a.item}
        data-access={tools.blockedCopy??'layer.copy'} onClick={tools.copy}
      >
        <Copy aria-hidden="true" />
      </button>
      <button type="button" aria-label={t('Paste', 'Coller')} title={t('Paste layers', 'Coller les calques')} disabled={!tools.hasClipboard} data-access={tools.blockedPaste??'layer.paste'} onClick={tools.paste}>
        <ClipboardPaste aria-hidden="true" />
      </button>
      <button
        type="button"
        data-access="layer.group" aria-label={t('New group','Nouveau groupe')} title={t('New group','Nouveau groupe')}
        onClick={() => tools.newGroup()}
      >
        <FolderPlus />
      </button>
    </div>
  )
}
