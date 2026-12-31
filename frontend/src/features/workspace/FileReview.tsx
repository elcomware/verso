import { useState } from 'react'
import { CheckCircle, FileWarning, FolderOpen, PackageOpen, UploadCloud } from 'lucide-react'
import { Dialog } from '../../ui/UI'
import { FileLocationHelp } from '../../ui/FileLocationHelp'
import type { Summary } from '../projects/model'
import './fileReview.css'

export type FileStep =
  | { kind: 'picker' }
  | { kind: 'error'; message: string }
  | { kind: 'duplicate'; name: string; copy: () => Promise<void> }
  | {
      kind: 'pack'
      name: string
      size: number
      licenses: string[]
      count: number
      starters: number
      install: () => Promise<void>
    }

export function FileReview({
  step,
  fr,
  close,
  pick,
  drop,
  recent,
  show,
  workspace,
}: {
  step: FileStep
  fr: boolean
  close: () => void
  pick: (copy: boolean) => void
  drop: (file: File) => void
  recent: Summary[]
  show: (id: string) => void
  workspace: string
}) {
  const [busy, wait] = useState(false)
  const t = (en: string, french: string) => (fr ? french : en)
  const title = {
    picker: t('Open a file', 'Ouvrir un fichier'),
    duplicate: t('Project already exists', 'Ce projet existe déjà'),
    error: t('Couldn’t open this file', 'Ouverture impossible'),
    pack: t('Install this pack?', 'Installer ce pack ?'),
  }
  const cancel = () => {
    if (!busy) close()
  }
  const submit = async () => {
    if (busy) return
    wait(true)
    try {
      if (step.kind === 'duplicate') await step.copy()
      if (step.kind === 'pack') await step.install()
    } finally {
      wait(false)
    }
  }
  return (
    <Dialog
      title={title[step.kind]}
      close={cancel}
      onEscape={cancel}
      width={step.kind === 'picker' ? 555 : 490}
      closeLabel={t('Close', 'Fermer')}
    >
      <div className="file-review" aria-busy={busy}>
        {step.kind === 'picker' && (
          <>
            <div
              className="file-target"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                e.stopPropagation()
                const f = e.dataTransfer.files[0]
                if (f) drop(f)
              }}
            >
              <UploadCloud size={32} />
              <strong>{t('Drop a project or pack here', 'Déposez un projet ou un pack ici')}</strong>
              <small>
                {t(
                  'Verso projects (.verso) and packs (.versopack)',
                  'Projets Verso (.verso) et packs (.versopack)',
                )}
              </small>
              <button className="sb dark" onClick={() => pick(false)}>
                <FolderOpen size={17} />
                {t('Choose file', 'Choisir un fichier')}
              </button>
            </div>
            <FileLocationHelp fr={fr} />
            {recent.length > 0 && (
              <div className="file-recent">
                <strong>{t('Recent on this device', 'Récents sur cet appareil')}</strong>
                {recent.map((v) => (
                  <button
                    key={v.id}
                    onClick={() => {
                      close()
                      show(v.id)
                    }}
                  >
                    <span>{v.name}</span>
                    <small>{new Date(v.updated).toLocaleDateString(fr ? 'fr-FR' : 'en-GB')}</small>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
        {step.kind === 'error' && (
          <>
            <p role="alert">
              <FileWarning size={22} />
              {step.message}
            </p>
            <FileLocationHelp fr={fr} />
          </>
        )}
        {step.kind === 'duplicate' && (
          <>
            <strong className="file-note">
              <CheckCircle size={21} />
              {step.name}
            </strong>
            <p>
              {t(
                'This project is already in your workspace. Import a separate copy without changing the original.',
                'Ce projet existe dans cet espace. Importez une copie indépendante sans modifier l’original.',
              )}
            </p>
          </>
        )}
        {step.kind === 'pack' && (
          <>
            <strong className="file-note">
              <PackageOpen size={24} />
              {step.name}
            </strong>
            <dl>
              <dt>{t('Destination', 'Destination')}</dt>
              <dd>{workspace}</dd>
              <dt>{t('Size', 'Taille')}</dt>
              <dd>
                {new Intl.NumberFormat(fr ? 'fr' : 'en').format(step.size)} {t('bytes', 'octets')}
              </dd>
              <dt>{t('Assets', 'Ressources')}</dt>
              <dd>{step.count}</dd>
              {!!step.starters && (
                <>
                  <dt>{t('Starters', 'Modèles')}</dt>
                  <dd>{step.starters}</dd>
                </>
              )}
              <dt>{t('Licence', 'Licence')}</dt>
              <dd>
                {step.licenses.map((l) => (
                  <span key={l}>{l}</span>
                ))}
              </dd>
            </dl>
            <small>
              {t('Check the licence before publishing.', 'Vérifiez la licence avant toute publication.')}
            </small>
          </>
        )}
        <footer>
          {step.kind === 'picker' && (
            <button className="sb" onClick={() => pick(true)}>
              {t('Import a copy', 'Importer une copie')}
            </button>
          )}
          <button className="sb" disabled={busy} onClick={cancel}>
            {t('Cancel', 'Annuler')}
          </button>
          {step.kind === 'error' && (
            <button className="sb dark" onClick={() => pick(false)}>
              {t('Choose another file', 'Choisir un autre fichier')}
            </button>
          )}
          {(step.kind === 'duplicate' || step.kind === 'pack') && (
            <button className="sb dark" disabled={busy} onClick={() => void submit()}>
              {busy
                ? t('Working…', 'Traitement…')
                : step.kind === 'duplicate'
                  ? t('Import a copy', 'Importer une copie')
                  : t('Install pack', 'Installer le pack')}
            </button>
          )}
        </footer>
      </div>
    </Dialog>
  )
}
