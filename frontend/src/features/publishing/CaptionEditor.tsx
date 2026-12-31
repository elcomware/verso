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
    <Dialog title="Timed captions" close={close} width={1150}>
      <div className="cc-form">
        <div className="cc-tools">
          <input data-access="action.publishing.import_subtitles"
            ref={input}
            hidden
            type="file"
            accept=".srt,.vtt,text/vtt,application/x-subrip"
            aria-label="Import subtitles"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) void load(f)
            }}
          />
          <button data-access="action.publishing.import_srt_or_vtt" className="sb" onClick={() => input.current?.click()}>
            <Upload />
            Import SRT or VTT
          </button>
          <button className="sb" disabled={!cues.length || blocked} onClick={() => void download('srt')}>
            Export SRT
          </button>
          <button className="sb" disabled={!cues.length || blocked} onClick={() => void download('vtt')}>
            Export VTT
          </button>
        </div>
        <div className="cc-info">
          {language === 'fr' ? 'Français' : 'English'} · {cues.length} / 500 captions · {total.toFixed(2)} s
          film · Times in seconds
        </div>
        <CaptionMonitor project={project} cues={cues} invalid={blocked} target={target}/>
        {pending ? (
          <div className="cc-query">
            <p>Replace the current track with {pending.length} imported captions?</p>
            <button className="sb" onClick={() => replace(undefined)}>
              Keep current
            </button>
            <button
              className="sb dark"
              onClick={() => {
                update(pending)
                replace(undefined)
              }}
            >
              Replace captions
            </button>
          </div>
        ) : (
          <div className="cc-list" ref={list}>
            {!cues.length && (
              <div className="cc-empty">
                <Subtitles />
                <b>Add a caption or import a subtitle file</b>
                <span>Use up to two lines per caption. Timing follows the full video.</span>
              </div>
            )}
            {cues.map((c, i) => (
              <section className="cc-row" key={i} data-current={i===target.index} onFocusCapture={()=>select({index:i})}>
                <button type="button" className="cc-index" aria-label={(language==='fr'?'Aperçu du sous-titre ':'Preview caption ')+(i+1)} onClick={()=>select({index:i})}>{i + 1}</button>
                {(['start', 'end'] as const).map((k) => {
                  const label = k === 'start' ? 'Start' : 'End'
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
                  Caption
                  <textarea data-access="action.publishing.caption"
                    aria-label={'Caption ' + (i + 1)}
                    value={c.text}
                    rows={2}
                    onChange={(e) => change(i, { text: e.target.value })}
                  />
                </label>
                <button
                  aria-label={'Delete caption ' + (i + 1)}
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
            Add caption
          </button>
          <label>
            <input data-access="action.publishing.burn_captions_into_video" type="checkbox" checked={burn} onChange={(e) => toggle(e.target.checked)} />
            Burn captions into video
          </label>
        </div>
        <footer>
          <button className="sb" onClick={close}>
            Cancel
          </button>
          <button
            className="sb dark"
            disabled={blocked}
            onClick={() =>
              save(cues.length ? { burn, cues: cues.map((c) => ({ ...c, text: c.text.trim() })) } : undefined)
            }
          >
            Save captions
          </button>
        </footer>
      </div>
    </Dialog>,
    document.body,
  )
}
