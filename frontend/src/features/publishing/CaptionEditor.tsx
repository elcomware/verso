import {CaptionMonitor} from './CaptionMonitor'
import type {Project} from '../projects/model'
import { StepControl } from '../../ui/StepControl'
import { useMemo, useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Captions as Subtitles, Plus, Trash2, Upload } from 'lucide-react'
import { type Captions, type Cue, captionFile, captionProblem, parseCaptions } from '../animation/captions'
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
  language: 'en' | 'fr'
  close: () => void
  save: (track?: Captions) => void
}
export function CaptionEditor({ project, total, width, height, track, language, close, save }: Props) {
  const dock=useStudioBounds()
  const t=(en:string,fr:string)=>language==='fr'?fr:en
  const [target,select]=useState({index:0})
  const [cues, set] = useState<Cue[]>(track?.cues ?? [])
  const [burn, toggle] = useState(track?.burn ?? true)
  const [message, tell] = useState('')
  const [pending, replace] = useState<Cue[]>()
  const input = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const end = cues.at(-1)?.end ?? 0
  const last = Math.round(total * 1000)
  const error = useMemo(() => captionProblem(cues, total, width, height), [cues, total, width, height])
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
      <div className="cc-form" ref={dock}>
        <nav className="cc-navigator" aria-label={t('Caption track','Piste de sous-titres')}>
          <strong>{t('Captions','Sous-titres')} · {cues.length}</strong>
          {cues.map((cue,index)=><button type="button" key={index} aria-pressed={index===target.index} onClick={()=>{
            select({index})
            list.current?.querySelectorAll('textarea')[index]?.focus()
          }}>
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
          {language === 'fr' ? 'Français' : 'English'} · {cues.length} / 500 {t('captions','sous-titres')} · {total.toFixed(2)} s
        </div>
        <CaptionMonitor project={project} cues={cues} invalid={blocked} target={target}/>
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
        ) : (
          <div className="cc-list" ref={list}>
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
              save(cues.length ? { burn, cues: cues.map((c) => ({ ...c, text: c.text.trim() })) } : undefined)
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
