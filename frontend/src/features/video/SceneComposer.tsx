import { useState } from 'react'
import { Popup } from '../canvas/CanvasView'
import { Preview } from '../rendering/Preview'
import type { Project } from '../projects/model'
import { Filmstrip } from './Filmstrip'
import { usePolicy } from '../../app/Policy'
import { modeAccess, modeFeatures } from './modePolicy'
import { modes } from './StudioModes'
import { useVideoDevice, VideoDevice } from './performance/VideoDevice'
import type { VideoMode } from './performance/check'
import './sceneComposer.css'

export type NewScene = { at: number; title: string; duration: number; mode: VideoMode }
type Props = {
  fr: boolean
  current: number
  names: string[]
  project: Project
  revision: number
  initial: VideoMode
  remaining: number
  fps: number
  close: () => void
  insert: (scene: NewScene) => void
}

export function SceneComposer({ fr, current, names, project, revision, initial, remaining, fps, close, insert }: Props) {
  const rights = usePolicy()
  const t = (en: string, french: string) => (fr ? french : en)
  const [mode, choose] = useState(initial)
  const [at, place] = useState(current + 1)
  const after=project.pages[at-1]
  const [title, rename] = useState('')
  const max = Math.min(15, Math.floor(remaining + 0.0001))
  const [duration, set] = useState(String(Math.min(5, max)))
  const device = useVideoDevice(mode, fps)
  const valid =
    +duration >= 1 &&
    +duration <= max &&
    Number.isInteger(+duration) &&
    !device.blocked &&
    !device.checking &&
    rights.enabled(modeAccess[mode]) &&
    (mode !== 'animate' || rights.enabled('video.cast2d'))
  const label = t('Add scene', 'Ajouter une scène')
  return (
    <Popup title={label} close={close} onKeyDown={(e) => e.stopPropagation()}>
      <form
        className="vm-compose"
        onSubmit={(e) => {
          e.preventDefault()
          if (valid) insert({ mode, at, title: title.trim(), duration: +duration })
        }}
      >
        <div className="vm-insertion" data-scene={after?.id}>
          {after&&<div className="vm-insertion-thumb">
            <Preview key={after.id} p={after} format={project.format} lang={project.locale} scale={.12} video={project}/>
            {after.timing?.source&&<Filmstrip key={after.id} project={project.id} timing={after.timing}
              duration={after.duration} revision={revision} locale={project.locale}/>}
          </div>}
          <label>
            {t('Insert after', 'Insérer après')}
            <select
              aria-label={t('Insert after', 'Insérer après')}
              value={at}
              onChange={(e) => place(+e.target.value)}
            >
              <option value="0">{t('At the beginning', 'Au début')}</option>
              {names.map((name, n) => (
                <option key={n} value={n + 1}>
                  {n + 1} · {name}
                </option>
              ))}
            </select>
            <small className="vm-insertion-summary">{after?(fr?'Scène '+at+' sur '+names.length:'Scene '+at+' of '+names.length)+' · '+after.duration+' s':
              t('New first scene','Nouvelle première scène')}</small>
          </label>
        </div>
        <div className="vm-choices">
          {modes.map(([key, Icon, en, french]) => (
            <button
              key={key}
              type="button"
              aria-label={fr ? french : en}
              aria-pressed={key === mode}
              data-access={modeAccess[key]}
              onClick={() => {
                if (rights.requireAccess(modeAccess[key])) choose(key)
              }}
            >
              <Icon />
              <span>
                {fr ? french : en}
                <small>{modeFeatures[key][fr ? 1 : 0]}</small>
              </span>
            </button>
          ))}
        </div>
        <VideoDevice device={device} fr={fr} />
        <div className="vm-values">
          <label>
            {t('Scene title', 'Titre de la scène')}
            <input
              maxLength={80}
              placeholder={t('Optional on-screen text', 'Texte à l’écran facultatif')}
              value={title}
              onChange={(e) => rename(e.target.value)}
            />
          </label>
          <label>
            {t('Duration (seconds)', 'Durée (secondes)')}
            <input
              type="number"
              min={1}
              max={max}
              step={1}
              value={duration}
              onChange={(e) => set(e.target.value)}
            />
          </label>
        </div>
        {max < 1 && <p role="alert">{t('The timeline is full.', 'Le montage est complet.')}</p>}
        <div className="vm-confirm">
          <button type="button" className="pe-btn outline" onClick={close}>
            {t('Cancel', 'Annuler')}
          </button>
          <button type="submit" className="pe-btn black" disabled={!valid}>
            {label}
          </button>
        </div>
      </form>
    </Popup>
  )
}
