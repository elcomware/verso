import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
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
}

function CutWave({sound, from, to, change, disabled}:{
  sound: Soundtrack; from: number; to: number
  change: (start: boolean, v: number) => void
  disabled: boolean
}) {
  const { buffer, trimStart } = sound
  const span = spanOf(sound)
  const handle = useRef<boolean | null>(null)
  const path = useMemo(() => {
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c))
    const values = Array.from({ length: 176 }, (_, i) => {
      const left = Math.floor((trimStart + i / 176 * span) * buffer.sampleRate)
      const right = Math.ceil((trimStart + (i + 1) / 176 * span) * buffer.sampleRate)
      let peak = 0
      for (let n = left; n < right; n += Math.max(1, Math.floor((right - left) / 180))) {
        for (const samples of channels) peak = Math.max(peak, Math.abs(samples[n] ?? 0))
      }
      return peak
    })
    const scale = 15 / Math.max(...values, 0.01)
    return values.map((v, i) => {
      const h = Math.max(0.5, v * scale)
      return 'M' + (2 * i + 1) + ' ' + (17 - h) + 'v' + (2 * h)
    }).join('')
  }, [buffer, trimStart, span])
  const fraction = (value: number) => 100 * Math.max(0, Math.min(1, (value - sound.start) / span))
  function move(e: PointerEvent<HTMLDivElement>) {
    if (disabled || !e.isPrimary) return
    const rect = e.currentTarget.getBoundingClientRect()
    const position = sound.start + span * Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    if (e.type === 'pointerdown') {
      e.currentTarget.setPointerCapture(e.pointerId)
      handle.current = Math.abs(from - position) < Math.abs(to - position)
    }
    if (handle.current === null) return
    change(handle.current, handle.current ? Math.min(to - 0.001, position) : Math.max(from + 0.001, position))
  }
  return <div className="pm-cut-wave" aria-hidden onPointerDown={move} onPointerMove={move}
    onLostPointerCapture={() => { handle.current = null }}>
    <svg viewBox="0 0 352 34" preserveAspectRatio="none">
      <path d={path} fill="none" stroke="currentColor" strokeWidth="1.35"/>
    </svg>
    <span style={{ left: fraction(from) + '%', width: Math.max(0, fraction(to) - fraction(from)) + '%' }}/>
  </div>
}

const display = (v: number) => String(Math.round(v * 1000) / 1000)

export function AudioCutTools(props: Props) {
  const { slot, sound } = props.editor
  if (!sound) return null
  return <CutControls key={slot} {...props} sound={sound}/>
}

function CutControls({editor, time, duration, stop, fr, sound}: Props & {sound: Soundtrack}) {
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
  const cut = t('Cut out a section', 'Retirer un passage')
  const join = t('Join audio', 'Assembler les pistes')
  const undo = t('Undo audio edit', 'Annuler le montage audio')
  return <div className="pm-audio-cuts" data-kind={slot.split('-')[0]}>
    <div className="pm-cut-bar" role="group" aria-label={t('Audio editing','Montage audio')}>
      <button type="button" data-access="audio.split" title={split} aria-label={split} disabled={disabled}
        onClick={() => { stop(); void editor.splitAt(time, fr) }}>
        <Split/>{t('Split', 'Scinder')}
      </button>
      <button type="button" data-access="audio.cut" title={cut} aria-label={cut} aria-expanded={mode === 'cut'}
        disabled={disabled} onClick={() => toggle('cut')}><Scissors/>{t('Cut','Couper')}</button>
      <button type="button" data-access="audio.join" title={join} aria-label={join} aria-expanded={mode === 'join'}
        disabled={disabled} onClick={() => toggle('join')}><Combine/>{t('Join', 'Joindre')}</button>
      <button type="button" title={undo} aria-label={undo} disabled={disabled || !editor.canUndoAudio}
        onClick={() => { stop(); void editor.undoAudio(fr) }}><Undo2/></button>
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
