import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { BadgeCheck, ImagePlus, Stamp, X } from 'lucide-react'
import type { Project } from '../projects/model'
import { photo, paint } from '../rendering/render'
import { usePolicy } from '../../app/Policy'
import { markPreferences, prepareWatermark, rulesForMark, saveMark } from './watermark'
import { emptyMark, hasMark, type Mark } from './watermarkPolicy'
import { StudioHelp } from '../workspace/StudioHelp'
import './watermarks.css'

export function Watermarks({ project, current = false, page = 0, disabled = false }:
  { project: Project; current?: boolean; page?: number; disabled?: boolean }) {
  const { fr, plan } = usePolicy()
  const t = (en: string, french: string) => fr ? french : en
  const [open, show] = useState(false)
  const prefs = markPreferences(current ? project.id : undefined)
  const app = rulesForMark(plan).visible(prefs.hidden)
  const status = [app && 'Verso', hasMark(prefs.mark) && (prefs.mark.name || t('My logo','Mon logo'))].filter(Boolean)
  return <div className="wm-row">
    <Stamp size={17} aria-hidden/>
    <span><strong>{t('Watermarks', 'Filigranes')}</strong>
      <small>{status.join(' + ') || t('Off', 'Aucun')}</small>
    </span>
    <button type="button" disabled={disabled} className="wm-btn" onClick={() => show(true)}>
      {current ? t('This project', 'Ce projet') : t('Edit watermarks','Modifier les filigranes')}
    </button>
    {open && <MarkDialog key={project.id} project={project} page={page} current={current} close={() => show(false)}/>}
  </div>
}
function MarkDialog({ project, page, current, close }: {
  project: Project; page: number; current: boolean; close: () => void
}) {
  const { fr, plan } = usePolicy()
  const t = (en: string, french: string) => fr ? french : en
  const id = current ? project.id : undefined
  const rules = rulesForMark(plan)
  const [prefs] = useState(() => markPreferences(id))
  const [mark, change] = useState(prefs.mark)
  const [hidden, hide] = useState(prefs.hidden)
  const [inherit, useDefault] = useState(prefs.inherit)
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
  const [ready, rendered] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const visible = rules.visible(hidden)
  const item = project.pages[page] ?? project.pages[0]
  const effective = inherit ? prefs.own : mark
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  useEffect(() => {
    let cancelled = false
    rendered(false)
    const preview = async () => {
      const cv = document.createElement('canvas')
      await paint(cv, item, project.format, project.locale, 0.65)
      const apply = await prepareWatermark(plan, id, { mark: effective, hidden })
      if (cancelled) return
      apply(cv)
      const target = canvas.current!
      target.width = cv.width
      target.height = cv.height
      target.getContext('2d')!.drawImage(cv, 0, 0)
      rendered(true)
    }
    preview().catch(() => {
      if (!cancelled) warn(t('Check this page and your logo.', 'Vérifiez la page et le logo.'))
    })
    return () => { cancelled = true }
  }, [item, effective, plan, hidden, id, project.format, project.locale])
  const patch = (fields: Partial<Mark>) => {
    warn('')
    change(m => ({...m,...fields}))
  }
  async function logo(file?: File) {
    if (!file) return
    wait(true)
    try {
      const src = await photo(file, true)
      const image = new Image()
      image.src = src
      await image.decode()
      const cv = document.createElement('canvas')
      const scale = Math.min(1, 192 / Math.max(image.width, image.height))
      cv.width = Math.max(1, Math.round(image.width * scale))
      cv.height = Math.max(1, Math.round(image.height * scale))
      cv.getContext('2d')!.drawImage(image, 0, 0, cv.width, cv.height)
      patch({ logo: cv.toDataURL('image/png') })
    } catch {
      warn(t('Choose a PNG, JPEG or WebP up to 20 MB.', 'Choisissez un PNG, JPEG ou WebP de 20 Mo maximum.'))
    } finally { wait(false) }
  }
  function save() {
    try {
      if(current&&rules.optional&&hidden!==prefs.hidden)saveMark(markPreferences().own,hidden)
      saveMark(mark, hidden, id, inherit)
      close()
    } catch {
      warn(t('Could not save on this device. Check free space.', 'Enregistrement impossible. Vérifiez l’espace disponible.'))
    }
  }
  return createPortal(
    <dialog ref={dialog} className="wm-panel" aria-labelledby="wm-title" lang={fr ? 'fr' : 'en'}
      onKeyDown={e => e.stopPropagation()} onCancel={e => { e.preventDefault(); close() }}>
      <div className="wm-head">
        <h2 id="wm-title">{current ? t('Project watermarks','Filigranes du projet') : t('Workspace watermarks','Filigranes de l’espace')}</h2>
        <StudioHelp fr={fr} title={t('Where will marks appear?', 'Où apparaîtront les filigranes ?')} icon={BadgeCheck}
          footer={t('Existing exports and scheduled images stay unchanged.', 'Les exports et images déjà programmées restent inchangés.')}>
          {t('Verso adds the marks to images, carousel pages, PDFs and every exported video frame. Your own brand stays separate from the Verso logo. Settings apply on this device. Editable files keep their original layers.',
          'Les filigranes sont ajoutés aux images, carrousels, PDF et à chaque image des vidéos exportées. Votre marque reste distincte du logo Verso. Ces réglages restent sur cet appareil. Les fichiers modifiables gardent leurs calques.')}
        </StudioHelp>
        <button type="button" className="wm-close" aria-label={t('Close watermarks', 'Fermer les filigranes')} onClick={close}><X size={19}/></button>
      </div>
      <div className="wm-content">
        <figure><canvas ref={canvas} aria-label={t('Watermark preview','Aperçu des filigranes')}/>
          <figcaption>{t('Position preview', 'Aperçu du placement')} · {project.name}</figcaption>
        </figure>
        <div className="wm-fields">
          {!rules.off && <div className="wm-section">
            <label className="wm-check"><input type="checkbox" checked={visible} disabled={!rules.optional}
              onChange={e => hide(!e.target.checked)}/>{t('Show Verso', 'Afficher Verso')}</label>
            <small>{!rules.optional ? t('Required on your plan.', 'Obligatoire avec votre offre.') :
              current ? t('Workspace preference · affects all projects on this device.', 'Préférence de l’espace · tous les projets sur cet appareil.') :
              t('Applies to every project here.', 'Pour tous les projets de cet espace.')}</small>
          </div>}
          {current && <label className="wm-check"><input data-access="action.export.use_workspace_brand" type="checkbox" checked={inherit}
            onChange={e => useDefault(e.target.checked)} />{t('Use workspace brand', 'Utiliser la marque de l’espace')}</label>}
          {!inherit && <>
            <label>{t('Brand name', 'Nom de marque')}
              <input data-access="action.export.brand_name" type="text" maxLength={48} value={mark.name} placeholder={t('Optional', 'Facultatif')} onChange={e => patch({name:e.target.value})}/>
            </label>
            <div className="wm-logo">
              <input type="file" hidden ref={picker} accept="image/png,image/jpeg,image/webp"
                onChange={e => { void logo(e.target.files?.[0]); e.target.value = '' }}/>
              <button className="wm-btn" type="button" disabled={busy} onClick={() => picker.current?.click()}>
                <ImagePlus size={16}/>{mark.logo ? t('Replace logo','Changer le logo') : t('Add logo', 'Ajouter un logo')}
              </button>
              {mark.logo && <button type="button" className="wm-btn" onClick={() => patch({logo:''})}>{t('Remove logo','Retirer le logo')}</button>}
            </div>
            {hasMark(mark) && <label>{t('Brand position', 'Position de la marque')}
              <select data-access="action.export.brand_position" value={mark.corner} onChange={e => patch({corner:e.target.value as Mark['corner']})}>
                <option value="tl">{t('Top left','En haut à gauche')}</option>
                <option value="tr">{t('Top right','En haut à droite')}</option>
                <option value="bl">{t('Bottom left','En bas à gauche')}</option>
                <option value="br">{t('Bottom right','En bas à droite')}</option>
              </select>
            </label>}
            {hasMark(mark) && <button type="button" className="wm-btn" disabled={busy} onClick={() => patch(emptyMark)}>
              {t('Clear my brand','Effacer ma marque')}
            </button>}
          </>}
          <small>{current ? t('This project on this device', 'Ce projet sur cet appareil') :
            t('Default for this workspace on this device', 'Par défaut pour cet espace sur cet appareil')}</small>
        </div>
      </div>
      {error && <p role="alert">{error}</p>}
      <div className="wm-actions">
        <button type="button" className="wm-btn" onClick={close}>{t('Cancel','Annuler')}</button>
        <button type="button" className="wm-btn wm-primary" disabled={busy || !ready} onClick={save}>
          {t('Save watermarks','Enregistrer les filigranes')}
        </button>
      </div>
    </dialog>, document.body)
}
