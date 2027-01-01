import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Dialog } from '../../../ui/UI'
import type { Model3D } from './model'
import type { inspect } from './source'
import './modelReview.css'

export type ModelCandidate = {
  file: File
  placement: Model3D
  info: ReturnType<typeof inspect>
  guard: () => void
}

type Props = {
  candidate: ModelCandidate
  fr: boolean
  replacing: boolean
  busy: boolean
  error: string
  time: number
  duration: number
  choose: () => void
  confirm: (placement: Model3D) => void
  close: () => void
}

export function ModelReview({
  candidate,
  fr,
  replacing,
  busy,
  error,
  time,
  duration,
  choose,
  confirm,
  close,
}: Props) {
  const { file, info } = candidate
  const [placement, set] = useState(candidate.placement)
  const [frameTime] = useState(time)
  const [preview, show] = useState('')
  const [failed, fail] = useState(false)
  const t = (en: string, french: string) => (fr ? french : en)
  useEffect(() => {
    let active = true
    let url = ''
    show('')
    fail(false)
    import('./derive')
      .then(({ derive }) => derive(file, placement, frameTime, duration, 'still'))
      .then((blob) => {
        if (active) {
          url = URL.createObjectURL(blob)
          show(url)
        }
      })
      .catch(() => {
        if (active) fail(true)
      })
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [placement, file, frameTime, duration])
  return createPortal(
    <Dialog
      title={t('Import a 3D model', 'Importer un modèle 3D')}
      width={550}
      close={close}
      onEscape={close}
      closeLabel={t('Close', 'Fermer')}
    >
      <div className="vm-model-review">
        <div className="vm-model-proof">
          {preview ? (
            <img alt={file.name} src={preview} />
          ) : (
            <span role="status">
              {failed
                ? t('Preview unavailable on this device.', 'Aperçu indisponible sur cet appareil.')
                : t('Rendering…', 'Rendu…')}
            </span>
          )}
        </div>
        <div className="vm-model-file">
          <div>
            <strong>{file.name}</strong>
            <small>
              {info.binary ? 'GLB' : 'glTF'} · {info.triangles} triangles ·{' '}
              {info.rig ? t('Skinned mesh', 'Maillage articulé') : t('No skin', 'Sans squelette')}
            </small>
          </div>
          <button type="button" disabled={busy} onClick={choose}>
            {t('Change', 'Changer')}
          </button>
        </div>
        <div className="vm-model-fields">
          <label>
            Animation
            <select
              disabled={busy || !info.clips.length}
              aria-label='Animation'
              value={placement.clip}
              onChange={(e) => set({ ...placement, clip: +e.target.value })}
            >
              <option value={-1}>{t('Rest pose', 'Pose de repos')}</option>
              {info.clips.map((name, i) => (
                <option key={i} value={i}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          {!!info.clips.length&&placement.clip>=0&&<label>
            {t('Animation speed','Vitesse de l’animation')}
            <select aria-label={t('Animation speed','Vitesse de l’animation')} disabled={busy} value={placement.clipSpeed??1}
              onChange={e=>set({...placement,clipSpeed:+e.target.value})}>
              {[.25,.5,.75,1,1.25,1.5,1.75,2].map(value=><option key={value} value={value}>{value.toFixed(2)}×</option>)}
            </select>
          </label>}
          <label>
            {t('View', 'Vue')}
            <select
              disabled={busy}
              aria-label={t('View', 'Vue')}
              value={placement.yaw}
              onChange={(e) => set({ ...placement, yaw: +e.target.value })}
            >
              {![0, 45, 90, 180].includes(candidate.placement.yaw) && (
                <option value={candidate.placement.yaw}>
                  {t('Current', 'Actuelle')} · {candidate.placement.yaw}°
                </option>
              )}
              <option value={0}>{t('Front', 'Face')}</option>
              <option value={45}>{t('Three-quarter', 'Trois quarts')}</option>
              <option value={90}>{t('Side', 'Profil')}</option>
              <option value={180}>{t('Back', 'Dos')}</option>
            </select>
          </label>
        </div>
        {info.unsupported.length > 0 && (
          <small>
            {t('Ignored', 'Ignoré')} : {info.unsupported.join(', ')}
          </small>
        )}
        <p>{t('Only the current scene will change.', 'Seule la scène actuelle sera modifiée.')}</p>
        {error && <div role="alert">{error}</div>}
        <footer>
          <button className="sb" disabled={busy} onClick={close}>
            {t('Cancel', 'Annuler')}
          </button>
          <button className="sb dark" disabled={busy || !!error} onClick={() => confirm(placement)}>
            {replacing ? t('Replace model', 'Remplacer le modèle') : t('Add model', 'Ajouter le modèle')}
          </button>
        </footer>
      </div>
    </Dialog>,
    document.body,
  )
}
