import { CutWave } from './CutWave'
import { useEffect, useRef, useState } from 'react'
import { ArrowRightToLine, Combine, Scissors, Split, Target, Undo2, Upload } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { readMix, slotLabel, slots, type Slot } from './audioMix'
import { spanOf } from './audioCuts'
import { decodeTrack, type Soundtrack } from './motionAudio'
import type { useMotionAudio } from './useMotionAudio'
import './audioCutTools.css'

type Props = {
  editor: ReturnType<typeof useMotionAudio>
  time: number
  duration: number
  stop: () => void
  fr: boolean
  timelineCommands?: boolean
}

const display = (v: number) => String(Math.round(v * 1000) / 1000)

export function AudioCutTools(props: Props) {
  const { slot, sound } = props.editor
  if (!sound) return null
  return <CutControls key={slot} {...props} sound={sound}/>
}

function CutControls({editor, time, duration, stop, fr, sound, timelineCommands}: Props & {sound: Soundtrack}) {
  const t = (en: string, french: string) => fr ? french : en
  const rights = usePolicy()
  const { slot, tracks, busy } = editor
  const [mode, open] = useState<'cut' | 'join'>()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [other, select] = useState<Slot>()
  const [upload, setUpload] = useState<Soundtrack>()
  const [decoding, loading] = useState(false)
  const [issue, warn] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const revision = useRef(0)
  useEffect(() => {
    open(undefined)
    loading(false)
    setUpload(undefined)
    return () => { revision.current++ }
  }, [sound.file, sound.start, sound.trimStart, sound.trimEnd])
  const disabled = busy || decoding
  const start = sound.start, end = start + spanOf(sound)
  const clamp = (v: number) => Math.max(start, Math.min(end, v))
  const parse = (v: string) => v === display(start) ? start : v === display(end) ? end : Number(v)
  const begin = parse(from), until = parse(to)
  const valid = !!from && !!to && begin >= start && until <= end && until > begin &&
    (begin > start || until < end)
  const others = slots.filter(k => k !== slot && tracks[k])
  const second = upload ?? (other && tracks[other])
  const joinEnd = second && end + spanOf(second)
  function toggle(next: 'cut' | 'join') {
    stop()
    if (next === mode) { open(undefined); return }
    warn('')
    if (next === 'cut') {
      const point = time > start && time < end ? time : start + spanOf(sound) / 3
      setFrom(display(point))
      setTo(display(Math.min(end, point + Math.min(1, spanOf(sound) / 3))))
    } else {
      select(others.find(k => tracks[k]!.start >= end - 0.001) ?? others[0])
      setUpload(undefined)
    }
    open(next)
  }
  async function append(file: File) {
    const version = ++revision.current
    loading(true)
    setUpload(undefined)
    select(undefined)
    warn('')
    try {
      const buffer = await decodeTrack(file)
      if (version === revision.current) {
        setUpload({ file, buffer, ...readMix({ gain: sound.gain, muted: sound.muted, approved: false }, buffer.duration) })
        select(undefined)
      }
    } catch {
      if (version === revision.current) warn(t('Choose a readable audio file up to 20 minutes and 220 MiB.', 'Choisissez un fichier audio lisible de 20 minutes et 220 Mio maximum.'))
    } finally {
      if (version === revision.current) loading(false)
    }
  }
  const split = t('Split audio at playhead', 'Scinder le son au curseur')
  const cut = timelineCommands?t('Enter exact audio cut points','Saisir les points de coupe exacts'):t('Cut out a section', 'Retirer un passage')
  const join = t('Join audio', 'Assembler les pistes')
  const undo = t('Undo audio edit', 'Annuler le montage audio')
  return <div className="pm-audio-cuts" data-kind={slot.split('-')[0]}>
    <div className={'pm-cut-bar'+(timelineCommands?' pm-cut-precision':'')} role="group" aria-label={t('Audio editing','Montage audio')}>
      {!timelineCommands&&<button type="button" data-access="audio.split" title={split} aria-label={split} disabled={disabled}
        onClick={() => { stop(); void editor.splitAt(time, fr) }}>
        <Split/>{t('Split', 'Scinder')}
      </button>}
      <button type="button" data-access="audio.cut" title={cut} aria-label={cut} aria-expanded={mode === 'cut'}
        disabled={disabled} onClick={() => toggle('cut')}><Scissors/>{timelineCommands?t('Exact cut','Coupe précise'):t('Cut','Couper')}</button>
      <button type="button" data-access="audio.join" title={join} aria-label={join} aria-expanded={mode === 'join'}
        disabled={disabled} onClick={() => toggle('join')}><Combine/>{t('Join', 'Joindre')}</button>
      {!timelineCommands&&<button type="button" title={undo} aria-label={undo} disabled={disabled || !editor.canUndoAudio}
        onClick={() => { stop(); void editor.undoAudio(fr) }}><Undo2/></button>}
    </div>
    {mode === 'cut' && <div className="pm-cut-card">
      <CutWave sound={sound} from={begin} to={until} change={(a, value) => (a ? setFrom : setTo)(display(clamp(value)))}
        disabled={disabled}/>
      <div className="pm-cut-points">
        {[true, false].map(first => {
          const mark = first ? t('Set start at playhead', 'Début au curseur') : t('Set end at playhead', 'Fin au curseur')
          const change = first ? setFrom : setTo
          return <div key={mark}>
            <label>
              <span>{first ? t('From (s)', 'De (s)') : t('To (s)', 'À (s)')}</span>
              <input type="number" min={display(start)} max={display(end)} step="any" inputMode="decimal"
                value={first ? from : to} disabled={disabled} onChange={e => change(e.target.value)}/>
            </label>
            <button type="button" title={mark} aria-label={mark} disabled={disabled}
              onClick={() => { stop(); change(display(clamp(time))) }}><Target/></button>
          </div>
        })}
      </div>
      <button type="button" className="pm-cut-confirm" data-access="audio.cut" disabled={disabled || !valid}
        onClick={async () => { stop(); if (await editor.cutRange(begin, until, fr)) open(undefined) }}>
        <Scissors/>{valid ? t('Remove ', 'Retirer ') + display(until - begin) + ' s' : t('Select a shorter range', 'Réduisez la plage')}
      </button>
    </div>}
    {mode === 'join' && <div className="pm-cut-card">
      {others.length > 0 && <select aria-label={t('Next audio track', 'Piste suivante')} disabled={disabled} value={other ?? ''}
        onChange={e => { select(e.target.value as Slot); setUpload(undefined); warn('') }}>
        <option value="" disabled>{t('Choose a track','Choisir une piste')}</option>
        {others.map(k => <option key={k} value={k}>{slotLabel(k, fr)} · {tracks[k]!.file.name}</option>)}
      </select>}
      <input ref={input} type="file" hidden accept="audio/*" aria-label={t('File to append', 'Fichier à ajouter')}
        onChange={e => {
          const picked = e.target.files?.[0]
          if (picked && rights.requireAccess('audio.import')) void append(picked)
          e.target.value = ''
        }}/>
      <button type="button" data-access="audio.import" disabled={disabled}
        onClick={() => { if (rights.requireAccess('audio.import')) input.current?.click() }}>
        <Upload/>{decoding ? t('Reading…','Lecture…') : t('Append a file', 'Ajouter un fichier')}
      </button>
      {issue && <small role="alert">{issue}</small>}
      {second && <>
        <div className="pm-cut-order">
          {[sound, second].map((s, i) => <span key={i} title={s.file.name}>
            <b>{s.file.name}</b><small>{display(spanOf(s))} s</small>
          </span>)}
        </div>
        {upload && <label className="pm-cut-rights">
          <input type="checkbox" checked={upload.approved} disabled={disabled}
            onChange={e => setUpload({ ...upload, approved: e.target.checked })}/>
          {t('I have permission to use this file.', 'Je peux utiliser ce fichier.')}
        </label>}
        {joinEnd && joinEnd > duration + 0.001 && <small role="status">
          {t('Extends past the video by ', 'Dépasse la vidéo de ') + display(joinEnd - duration) + ' s'}
        </small>}
        <button type="button" className="pm-cut-confirm" data-access="audio.join"
          disabled={disabled || !!(upload && !upload.approved)} onClick={async () => {
            stop()
            const target = upload ?? other
            if (target && await editor.joinWith(target, fr)) open(undefined)
          }}><ArrowRightToLine/>{t('Join into one track', 'Réunir en une piste')}</button>
      </>}
    </div>}
  </div>
}
