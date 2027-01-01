import { X } from 'lucide-react'
import { slotLabel, slots, trackSegment, level, balance, audioKind, type Slot } from './audioMix'
import type { Soundtrack } from './motionAudio'
import type { useMotionAudio } from './useMotionAudio'
import { Wave } from './AudioTracks'
import { usePolicy } from '../../app/Policy'
import './mixer.css'

type Props = {
  audio: ReturnType<typeof useMotionAudio>
  time: number
  duration: number
  playing: boolean
  fr: boolean
  toggle: () => void
  close: () => void
  add: () => void
  selected?: Slot
  select: (key: Slot) => void
}

// Measure a short source window at the current film clock, including trim,
// gain and fades. Do not scan or copy the complete track on playback ticks.
function peak(track: Soundtrack, time: number, duration: number) {
  const cut = trackSegment(track, duration)
  if (!cut || time < cut.at || time >= cut.end) return 0
  const buffer = track.buffer
  const first = Math.floor((time - cut.at + cut.source) * buffer.sampleRate)
  let result = 0
  for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
    const samples = buffer.getChannelData(ch)
    let value = 0
    for (let i = first; i < Math.min(samples.length, first + 1024); i++)
      value = Math.max(value, Math.abs(samples[i]))
    result = Math.max(result, value * (buffer.numberOfChannels === 1 ? 1 : balance(track.pan, ch)))
  }
  return result * track.gain * level(cut, time)
}

export function Mixer({ audio, time, duration, playing, fr, toggle, close, add, selected, select }: Props) {
  const t = (en: string, french: string) => (fr ? french : en)
  const rights = usePolicy()
  const { busy, tracks, solo, setSolo, mix } = audio
  const keys = slots.filter((k) => tracks[k])
  return (
    <section className="vm-mixer" data-many={keys.length>1} aria-label={t('Audio mixer', 'Mixeur audio')}>
      <header>
        <strong>{t('Audio mixer', 'Mixeur audio')}</strong>
        <button type="button" aria-label={t('Close mixer', 'Fermer le mixeur')} onClick={close}>
          <X size={16} />
        </button>
      </header>
      {keys.length ? (
        <>
          <button className="pe-btn black" disabled={busy} onClick={toggle}>
            {playing ? 'Pause' : t('Play mix', 'Lire le mixage')}
          </button>
          <small>{t('Solo affects preview only.', 'Solo ne modifie que l’aperçu.')}</small>
        </>
      ) : (
        <button className="pe-btn" disabled={busy} onClick={add}>
          {t('Add audio', 'Ajouter un son')}
        </button>
      )}
      {keys.map((key) => {
        const track = tracks[key]!
        const name = slotLabel(key, fr)
        const audible = playing && !track.muted && (!solo || solo === key)
        return (
          <section key={key} aria-label={name}>
            <button type="button" className="vm-channel-select" data-access={'audio.'+audioKind(key)} aria-label={t('Inspect track','Inspecter la piste')+' · '+name}
              aria-pressed={selected===key} onClick={()=>select(key)}>{name}</button>
            <small>{track.file.name}</small>
            <div className="vm-wave">
              <Wave track={track} duration={duration} />
              <i style={{ left: (100 * time) / duration + '%' }} />
            </div>
            <meter
              aria-label={t('Level', 'Niveau') + ' · ' + name}
              value={audible ? peak(track, time, duration) : 0}
              min={0}
              max={1}
            />
            {(['gain', 'pan'] as const).map((field) => {
              const value = Math.round((track[field] ?? 0) * 100)
              const label = field === 'gain' ? 'Gain' : t('Pan', 'Balance')
              return (
                <label key={field} data-control={field}>
                  {label}
                  <input
                    type="range"
                    disabled={busy}
                    data-access="audio.gain"
                    aria-label={label + ' · ' + name}
                    min={field === 'pan' ? -100 : 0}
                    max={100}
                    value={value}
                    onChange={(e) => {
                      if (rights.requireAccess('audio.gain'))
                        mix({ [field]: +e.target.value / 100 }, key)
                    }}
                  />
                  <output>
                    {value}
                    {field === 'gain' ? '%' : ''}
                  </output>
                </label>
              )
            })}
            <div className="vm-switches">
              <button
                disabled={busy}
                data-access="audio.mute"
                aria-pressed={track.muted}
                aria-label={t('Mute', 'Muet') + ' · ' + name}
                onClick={() => {
                  if (rights.requireAccess('audio.mute')) mix({ muted: !track.muted }, key)
                }}
              >
                {t('Mute', 'Muet')}
              </button>
              <button
                disabled={busy}
                data-access="audio.mute"
                aria-label={'Solo · ' + name}
                aria-pressed={solo === key}
                onClick={() => {
                  if (rights.requireAccess('audio.mute')) setSolo(solo === key ? undefined : key)
                }}
              >
                Solo
              </button>
            </div>
          </section>
        )
      })}
    </section>
  )
}
