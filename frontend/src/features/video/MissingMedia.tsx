import { useEffect, useRef, useState } from 'react'
import { FileWarning, FolderOpen, X } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { useOperation } from '../../ui/useOperation'
import type { Project } from '../projects/model'
import { saveClip } from './motion'
import { checkCandidate, type MissingSource } from './videoSources'

type Props = {
  project: Project
  source: MissingSource
  workspace: string
  back: () => void
  restored: () => void
  formats: () => void
}
export function MissingMedia({ project, source, workspace, back, restored, formats }: Props) {
  const fr = project.locale === 'fr'
  const t = (en: string, french: string) => (fr ? french : en)
  const picker = useRef<HTMLInputElement>(null)
  const policy = usePolicy()
  const access = source.kind === 'clip' ? 'video.relink' : 'video.stage'
  const begin = useOperation(
    project,
    workspace,
    source,
    policy.enabled(access),
    policy.can('projects.write'),
  )
  const [candidate, set] = useState<{ file: File; url: string; name: string }>()
  const [busy, wait] = useState(false)
  const [agreed, agree] = useState(false)
  const [error, warn] = useState('')
  useEffect(
    () => () => {
      if (candidate) URL.revokeObjectURL(candidate.url)
    },
    [candidate],
  )
  const clip = source.kind === 'clip'
  function cancel() {
    if (busy) return
    if (!candidate) return back()
    set(undefined)
    agree(false)
    warn('')
  }
  async function inspect(file: File) {
    if (busy || !policy.requireAccess(access)) return
    const guard = begin()
    wait(true)
    warn('')
    agree(false)
    try {
      const checked = await checkCandidate(project, source, file)
      guard()
      set({ file: checked.file, url: URL.createObjectURL(checked.preview), name: file.name })
    } catch (e) {
      warn(
        e instanceof Error
          ? e.message
          : t('Choose the original file.', 'Choisissez le fichier original.'),
      )
    } finally {
      wait(false)
    }
  }
  async function relink() {
    if (!candidate || busy || (clip && !agreed) || !policy.requireAccess(access)) return
    const guard = begin()
    wait(true)
    try {
      await saveClip(source.key, candidate.file, true, guard)
      guard()
      restored()
    } catch {
      warn(
        t(
          'Could not restore this file. Reopen Export and check storage.',
          'Restauration impossible. Rouvrez l’export et vérifiez le stockage.',
        ),
      )
    } finally {
      wait(false)
    }
  }
  return (
    <div className="vm-missing">
      <div className="section">
        <h2 id="video-source-title">
          {candidate
            ? t('Locate missing media', 'Localiser le média manquant')
            : t('Missing media', 'Média manquant')}
        </h2>
        <button aria-label={t('Close', 'Fermer')} disabled={busy} onClick={cancel}>
          <X />
        </button>
      </div>
      <p>{t('Locate the original before exporting.', 'Localisez l’original avant l’export.')}</p>
      <div className="vm-source-row">
        <FileWarning />
        <div>
          <strong>
            {candidate?.name ?? (clip ? t('Video clip', 'Clip vidéo') : t('3D model', 'Modèle 3D'))}
          </strong>
          <small>
            {t('Scene', 'Scène')} {source.scene} ·{' '}
            {clip ? source.seconds.toFixed(2) + ' s' : 'GLB / glTF'} · {source.asset.slice(0, 12)}
          </small>
        </div>
      </div>
      <input
        type="file"
        hidden
        ref={picker}
        accept={clip ? 'video/mp4,video/webm' : '.glb,.gltf'}
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) void inspect(file)
        }}
      />
      {candidate &&
        (clip ? (
          <>
            <video controls muted playsInline src={candidate.url} />
            <label>
              <input type="checkbox" checked={agreed} onChange={(e) => agree(e.currentTarget.checked)} />
              {t(
                'Duration matches, but identity cannot be verified. Use this file for every cut of this source.',
                'La durée correspond, mais l’identité reste inconnue. Utiliser ce fichier pour toutes les coupes de cette source.',
              )}
            </label>
          </>
        ) : (
          <>
            <img src={candidate.url} alt={candidate.name} />
            <small>{t('Original model verified.', 'Modèle original vérifié.')}</small>
          </>
        ))}
      {error && <p role="alert">{error}</p>}
      {!candidate && (
        <button className="vm-formats" disabled={busy} onClick={formats}>
          {t('Other export formats', 'Autres formats d’export')}
        </button>
      )}
      <footer>
        <button disabled={busy} onClick={cancel}>
          {candidate ? t('Cancel', 'Annuler') : t('Back to editor', 'Retour à l’éditeur')}
        </button>
        {candidate ? (
          <button
            className="gold"
            disabled={busy || (clip && !agreed)}
            data-access={access}
            onClick={relink}
          >
            {t('Relink file', 'Réassocier le fichier')}
          </button>
        ) : (
          <button
            className="gold"
            disabled={busy}
            data-access={access}
            onClick={() => policy.requireAccess(access) && picker.current?.click()}
          >
            <FolderOpen />
            {busy ? t('Checking…', 'Vérification…') : t('Locate file', 'Localiser le fichier')}
          </button>
        )}
      </footer>
    </div>
  )
}
