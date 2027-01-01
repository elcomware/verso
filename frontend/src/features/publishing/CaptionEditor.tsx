import {CaptionMonitor} from './CaptionMonitor'
import type {Project} from '../projects/model'
import { StepControl } from '../../ui/StepControl'
import { useLayoutEffect, useMemo, useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Captions as Subtitles, Plus, Trash2, Upload } from 'lucide-react'
import { type Captions, type Cue, type CaptionStyle, defaultCaptionStyle, captionTarget, captionFile, captionProblem, parseCaptions } from '../animation/captions'
import { Dialog } from '../../ui/UI'
import { saveBlob } from '../../adapters/platform'
import './captions.css'
import './captionDock.css'
import {useStudioBounds} from '../video/useStudioBounds'

type Props = {
  project:Project
  total: number
  width: number
  height: number
  track?: Captions
  initialTime: number
  language: 'en' | 'fr'
  close: () => void
  save: (track?: Captions) => void
}
export function CaptionEditor({ project, total, width, height, track, initialTime, language, close, save }: Props) {
  const dock=useStudioBounds()
  // The portal is outside the visual workbench. Inherit its exact palette
  // instead of falling back to the unrelated document/editor theme.
  useLayoutEffect(()=>{
    const modal=dock.current?.closest('dialog')
    const studio=document.querySelector('.pm-root.sv-visual')
    if(!modal||!studio)return
    const properties=['--sv-panel','--sv-bg','--sv-ink','--sv-muted','--sv-line','--sv-field','--sv-accent','--sv-soft','--sv-support']
    const copy=()=>{
      const css=getComputedStyle(studio)
      for(const name of properties)modal.style.setProperty(name,css.getPropertyValue(name))
    }
    copy()
    const observer=new MutationObserver(copy)
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']})
    return()=>{observer.disconnect();for(const name of properties)modal.style.removeProperty(name)}
  },[dock])
  const t=(en:string,fr:string)=>language==='fr'?fr:en
  const [target,select]=useState(()=>captionTarget(track?.cues??[],initialTime))
  const [cues, set] = useState<Cue[]>(track?.cues ?? [])
  const [tab, switchTab] = useState<'cue'|'style'>('cue')
  const [style, setStyle] = useState(track?.style)
  const [draftStyle, setDraftStyle] = useState(track?.style ?? defaultCaptionStyle)
  const showCue = (index: number) => {
    select({index})
    switchTab('cue')
    requestAnimationFrame(()=>list.current?.querySelectorAll('textarea')[index]?.focus())
  }
  const changeStyle = (patch: Partial<CaptionStyle>) => setDraftStyle(current=>({...current,...patch}))
  const [burn, toggle] = useState(track?.burn ?? true)
  const [message, tell] = useState('')
  const [pending, replace] = useState<Cue[]>()
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const navigator=useRef<HTMLElement>(null)
  // Reveal a selected cue in its own rail without scrolling the entire modal
  // or stealing keyboard focus from an active text field.
  useLayoutEffect(()=>{
    const rail=navigator.current, chosen=rail?.querySelector<HTMLElement>('button[aria-pressed=true]')
    if(!rail||!chosen||!rail.clientHeight)return
    const a=rail.getBoundingClientRect(), b=chosen.getBoundingClientRect()
    if(b.top<a.top)rail.scrollTop+=b.top-a.top
    else if(b.bottom>a.bottom)rail.scrollTop+=b.bottom-a.bottom
  },[target.index,tab])
  useLayoutEffect(()=>{
    const rows=list.current, chosen=rows?.querySelector<HTMLElement>('section[data-current=true]')
    if(!rows||!chosen||!rows.clientHeight)return
    const a=rows.getBoundingClientRect(), b=chosen.getBoundingClientRect()
    if(b.top<a.top)rows.scrollTop+=b.top-a.top
    else if(b.bottom>a.bottom)rows.scrollTop+=b.bottom-a.bottom
  },[target.index,tab])
  const end = cues.at(-1)?.end ?? 0
  const last = Math.round(total * 1000)
  const error = useMemo(() => captionProblem(cues, total, width, height, style), [cues, total, width, height, style])
  const styleError = tab==='style' ? captionProblem(cues,total,width,height,draftStyle) : ''
  const styleChanged = JSON.stringify(draftStyle)!==JSON.stringify(style)
  const blocked = !!error || !!pending
  function update(rows: Cue[]) {
    tell('')
    set(rows)
    if(target.index>=rows.length)select({index:Math.max(0,rows.length-1)})
  }
  function change(i: number, d: Partial<Cue>) {
    update(cues.map((c, n) => (n === i ? { ...c, ...d } : c)))
  }
  function add() {
    switchTab('cue')
    update([...cues, { start: end, end: Math.min(last, end + 2000), text: '' }])
    requestAnimationFrame(() =>
      list.current?.querySelector<HTMLTextAreaElement>('section:last-child textarea')?.focus(),
    )
  }
  async function load(file: File) {
    try {
      tell('')
      if (file.size > 512000) throw Error('Choose a subtitle file under 500 KB.')
      const next = parseCaptions(await file.text())
      if (cues.length) replace(next)
      else update(next)
    } catch (e) {
      tell((e as Error).message)
    }
  }
  async function download(ext: 'srt' | 'vtt') {
    try {
      const file = new Blob([captionFile(cues, ext)], {
        type: ext === 'srt' ? 'application/x-subrip' : 'text/vtt',
      })
      const outcome = await saveBlob(file, 'Captions.' + ext)
      tell(outcome === 'cancelled' ? 'Export cancelled.' : 'Caption file prepared.')
    } catch (e) {
      tell((e as Error).message)
    }
  }
  return createPortal(
    <Dialog title={t('Timed captions','Sous-titres synchronisés')} closeLabel={t('Close','Fermer')} close={close} width={1150}>
      <div className="cc-form" data-inspector={tab} ref={dock}>
        <nav ref={navigator} className="cc-navigator" aria-label={t('Caption track','Piste de sous-titres')}>
          <strong>{t('Captions','Sous-titres')} · {cues.length}</strong>
          {cues.map((cue,index)=><button type="button" key={index} aria-pressed={index===target.index} onClick={()=>showCue(index)}>
            <small>{index+1} · {(cue.start/1000).toFixed(2)} – {(cue.end/1000).toFixed(2)} s</small>
            {cue.text||t('New caption','Nouveau sous-titre')}
          </button>)}
        </nav>
        <div className="cc-tools">
          <input data-access="action.publishing.import_subtitles"
            ref={input}
            hidden
            type="file"
            accept=".srt,.vtt,text/vtt,application/x-subrip"
            aria-label={t('Import subtitles','Importer les sous-titres')}
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void load(f)
            }}
          />
          <button data-access="action.publishing.import_srt_or_vtt" className="sb" onClick={() => input.current?.click()}>
            <Upload />
            {t('Import SRT or VTT','Importer SRT ou VTT')}
          </button>
          <button className="sb" disabled={!cues.length || blocked} onClick={() => void download('srt')}>
            {t('Export SRT','Exporter SRT')}
          </button>
          <button className="sb" disabled={!cues.length || blocked} onClick={() => void download('vtt')}>
            {t('Export VTT','Exporter VTT')}
          </button>
        </div>
        <div className="cc-info">
          <small>{language === 'fr' ? 'Français' : 'English'} · {cues.length} / 500 {t('captions','sous-titres')} · {total.toFixed(2)} s</small>
          <div className="cc-tabs" aria-label={t('Caption inspector','Inspecteur des sous-titres')}>
            <button className="sb" aria-pressed={tab==='cue'} onClick={()=>switchTab('cue')}>{t('Captions','Sous-titres')}</button>
            <button className="sb" aria-pressed={tab==='style'} onClick={()=>switchTab('style')}>{t('Caption style','Style des sous-titres')}</button>
          </div>
        </div>
        <CaptionMonitor project={project} cues={cues} style={tab==='style'?draftStyle:style} invalid={tab==='style'?!!styleError||!!pending:blocked} target={target}/>
        {pending ? (
          <div className="cc-query">
            <p>{t('Replace the current captions with the imported track?','Remplacer les sous-titres par la piste importée ?')} ({pending.length})</p>
            <button className="sb" onClick={() => replace(undefined)}>
              {t('Keep current','Conserver')}
            </button>
            <button
              className="sb dark"
              onClick={() => {
                update(pending)
                replace(undefined)
              }}
            >
              {t('Replace captions','Remplacer les sous-titres')}
            </button>
          </div>
        ) : tab==='style' ? (
          <div key="style" className="cc-list cc-style">
            <strong>{t('Appearance','Apparence')}</strong>
            <label>{t('Typeface','Police')}
              <select aria-label={t("Typeface","Police")} value={draftStyle.font} onChange={e=>changeStyle({font:e.target.value as CaptionStyle['font']})}>
                {['DM Sans','Inter','Mono'].map(font=><option key={font}>{font}</option>)}
              </select>
            </label>
            <label>{t('Weight','Graisse')}
              <select aria-label={t("Weight","Graisse")} value={draftStyle.weight} onChange={e=>changeStyle({weight:+e.target.value as CaptionStyle['weight']})}>
                <option value={400}>{t('Regular','Normal')}</option><option value={500}>{t('Medium','Moyen')}</option><option value={600}>{t('Semibold','Demi-gras')}</option><option value={700}>{t('Bold','Gras')}</option>
              </select>
            </label>
            <label>{t('Size (px at 1080)','Taille (px à 1080)')}
              <input type="number" min={18} max={96} value={draftStyle.size} onChange={e=>changeStyle({size:e.target.valueAsNumber})}/>
            </label>
            <label>{t('Text colour','Couleur du texte')}<input type="color" value={draftStyle.colour} onChange={e=>changeStyle({colour:e.target.value})}/></label>
            <label>{t('Background colour','Couleur du fond')}<input type="color" value={draftStyle.background} onChange={e=>changeStyle({background:e.target.value})}/></label>
            <label>{t('Background opacity (%)','Opacité du fond (%)')}<input type="number" min={0} max={100} value={draftStyle.opacity} onChange={e=>changeStyle({opacity:e.target.valueAsNumber})}/></label>
            <strong>{t('Placement','Position')}</strong>
            <label>{t('Position','Position')}
              <select aria-label={t("Position","Position")} value={draftStyle.position} onChange={e=>changeStyle({position:e.target.value as CaptionStyle['position']})}>
                <option value="bottom">{t('Bottom centre','Centre bas')}</option><option value="middle">{t('Middle centre','Centre milieu')}</option><option value="top">{t('Top centre','Centre haut')}</option>
              </select>
            </label>
            <label>{t('Inset (%)','Marge (%)')}<input type="number" min={0} max={25} value={draftStyle.inset} disabled={draftStyle.position==='middle'} onChange={e=>changeStyle({inset:e.target.valueAsNumber})}/></label>
            {styleError&&<small role="alert">{styleError}</small>}
            <button className="sb dark" disabled={!!styleError||!styleChanged} onClick={()=>setStyle({...draftStyle})}>{t('Apply to all captions','Appliquer à tous les sous-titres')}</button>
            <button className="sb" disabled={!style} onClick={()=>{setStyle(undefined);setDraftStyle(defaultCaptionStyle)}}>{t('Use original style','Utiliser le style original')}</button>
            {styleChanged&&<small>{t('Previewing unapplied style changes.','Aperçu des modifications de style non appliquées.')}</small>}
          </div>
        ) : (
          <div key="cue" className="cc-list" ref={list}>
            {!cues.length && (
              <div className="cc-empty">
                <Subtitles />
                <b>{t('Add a caption or import a subtitle file','Ajoutez un sous-titre ou importez un fichier')}</b>
                <span>{t('Use up to two lines per caption. Timing follows the full video.','Deux lignes maximum par sous-titre. Le minutage correspond à la vidéo entière.')}</span>
              </div>
            )}
            {cues.map((c, i) => (
              <section className="cc-row" key={i} data-current={i===target.index} onFocusCapture={()=>select({index:i})}>
                <button type="button" className="cc-index" aria-label={(language==='fr'?'Aperçu du sous-titre ':'Preview caption ')+(i+1)} onClick={()=>select({index:i})}>{i + 1}</button>
                {(['start', 'end'] as const).map((k) => {
                  const label = k === 'start' ? t('Start','Début') : t('End','Fin')
                  return (
                    <div className="cc-time" key={k}>
                      {label}
                      <StepControl
                        name={label + ' ' + (i + 1)}
                        min={0}
                        max={last}
                        value={c[k]}
                        step={100}
                        change={(value) => change(i, { [k]: value })}
                      >
                        <input
                          type="number"
                          min={0}
                          max={total}
                          step={0.001}
                          aria-label={label + ' ' + (i + 1)}
                          value={Number.isFinite(c[k]) ? c[k] / 1000 : ''}
                          onChange={(e) => change(i, { [k]: Math.round(e.target.valueAsNumber * 1000) })}
                        />
                      </StepControl>
                    </div>
                  )
                })}
                <label>
                  {t('Caption','Sous-titre')}
                  <textarea data-access="action.publishing.caption"
                    aria-label={t('Caption ','Sous-titre ') + (i + 1)}
                    value={c.text}
                    rows={2}
                    onChange={(e) => change(i, { text: e.target.value })}
                  />
                </label>
                <button
                  aria-label={t('Delete caption ','Supprimer le sous-titre ') + (i + 1)}
                  className="iconbtn"
                  onClick={() => update(cues.filter((_, n) => n !== i))}
                >
                  <Trash2 />
                </button>
              </section>
            ))}
          </div>
        )}
        {error && <div role="alert">{error}</div>}
        {message && <div role="status">{message}</div>}
        <div className="cc-opt">
          <button data-access="action.publishing.add_caption"
            className="sb"
            onClick={add}
            disabled={!!pending || cues.length >= 500 || !Number.isFinite(end) || end >= last}
          >
            <Plus />
            {t('Add caption','Ajouter un sous-titre')}
          </button>
          <label>
            <input data-access="action.publishing.burn_captions_into_video" type="checkbox" checked={burn} onChange={(e) => toggle(e.target.checked)} />
            {t('Burn captions into video','Incruster dans la vidéo')}
          </label>
        </div>
        <footer>
          <button className="sb" onClick={close}>
            {t('Cancel','Annuler')}
          </button>
          <button
            className="sb dark"
            disabled={blocked}
            onClick={() =>
              save(cues.length ? { burn, cues: cues.map((c) => ({ ...c, text: c.text.trim() })), ...(style ? {style} : {}) } : undefined)
            }
          >
            {t('Save captions','Enregistrer les sous-titres')}
          </button>
        </footer>
      </div>
    </Dialog>,
    document.body,
  )
}
