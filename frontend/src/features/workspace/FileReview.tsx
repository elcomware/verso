import type { Bundle } from '../../ports/creative'
import { useState } from 'react'
import { CheckCircle, FileWarning, FolderOpen, PackageOpen, UploadCloud } from 'lucide-react'
import { Dialog } from '../../ui/UI'
import { FileLocationHelp } from '../../ui/FileLocationHelp'
import { StarterCover } from '../packs/StarterCover'
import { SmallCover } from './ProjectCover'
import type { PreviewLookup } from '../projects/project'
import { formatInfo, type Summary } from '../projects/model'
import { categoryName } from './projectLibrary'
import './fileReview.css'

export type FileStep =
  | { kind: 'picker' }
  | { kind: 'error'; message: string }
  | { kind: 'duplicate'; name: string; existing?: Summary; copy: () => Promise<void> }
  | PackReviewStep

export type PackReviewStep = {
  kind: 'pack'
  file: File
  packs: Bundle[]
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
  scope,
  previewOf,
}: (
  | {
      step: Exclude<FileStep, PackReviewStep>
      pick: (copy: boolean) => void
      drop: (files: FileList) => void
      recent: Summary[]
      show: (id: string) => void
    }
  | { step: PackReviewStep; pick?: never; drop?: never; recent?: never; show?: never }
) & { workspace: string; fr: boolean; scope?: string; previewOf?: PreviewLookup; close: () => void }) {
  const [busy, wait] = useState(false)
  const [sampleIndex, setSampleIndex] = useState(0)
  const t = (en: string, french: string) => (fr ? french : en)
  const packs = step.kind === 'pack' ? step.packs : []
  const manifests = packs.map((p) => p.manifest)
  const previews = packs
    .flatMap((p) => p.assets.flatMap((a) => a.preview ? [{ src: a.preview, name: a.meta.names[fr ? 'fr' : 'en'] || a.meta.names.en }] : []))
    .slice(0, 4)
  const selectedIndex = Math.min(sampleIndex, Math.max(0, previews.length - 1))
  const selected = previews[selectedIndex]
  const colors = packs
    .flatMap((p) => p.assets.flatMap((a) => [a.recipe?.ink, a.recipe?.paper, a.recipe?.accent]))
    .filter(Boolean)
    .slice(0, 6)
  const licenses = [...new Set(manifests.map((m) => m.license))]
  const count = packs.reduce((n, p) => n + p.assets.length, 0)
  const starters = manifests.reduce((n, m) => n + (m.starters?.length ?? 0), 0)
  const title = {
    picker: t('Open a file', 'Ouvrir un fichier'),
    duplicate: t('Project already exists', 'Ce projet existe déjà'),
    error: t('Couldn’t open this file', 'Ouverture impossible'),
    pack:
      step.kind === 'pack' && starters
        ? t('Install starter projects?', 'Installer les modèles ?')
        : t('Install a pack', 'Installer un pack'),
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
      width={step.kind === 'pack' && previews.length ? 840 : step.kind === 'picker' || starters ? 555 : 490}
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
                drop?.(e.dataTransfer.files)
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
              <button className="sb dark" onClick={() => pick?.(false)}>
                <FolderOpen size={17} />
                {t('Choose file', 'Choisir un fichier')}
              </button>
            </div>
            <FileLocationHelp fr={fr} />
            {recent && recent.length > 0 && (
              <div className="file-recent">
                <strong>{t('Recent on this device', 'Récents sur cet appareil')}</strong>
                {recent.map((v) => (
                  <button
                    key={v.id}
                    onClick={() => {
                      close()
                      show?.(v.id)
                    }}
                  >
                    {scope && <SmallCover item={v} workspace={scope} previewOf={previewOf}/>}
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
            <div className="file-note duplicate-project">
              {step.existing && scope
                ? <SmallCover item={step.existing} workspace={scope} previewOf={previewOf} />
                : <CheckCircle size={21} />}
              <span>
                <strong>{step.name}</strong>
                {step.existing && <small>
                  {categoryName(step.existing.contentType ?? 'poster',fr)}
                  {step.existing.format && ' · '+formatInfo(step.existing.format).slice(0,2).join(' × ')+' px'}
                </small>}
              </span>
            </div>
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
              {step.file.name}
            </strong>
            <div className={selected ? 'pack-review-content has-samples' : 'pack-review-content'}>
            {selected && (
              <section className="pack-artwork" aria-label={t('Pack artwork', 'Visuels du pack')}>
                <div className="pack-selected-preview">
                  <img src={selected.src} alt={selected.name} />
                </div>
                <div className="pack-sample-caption"><strong>{selected.name}</strong><small>{selectedIndex + 1} / {previews.length}</small></div>
                <div className="pack-samples">
                  {previews.map(({src, name}, i) => (
                    <button type="button" key={src + i} aria-label={name} aria-pressed={selectedIndex === i} onClick={() => setSampleIndex(i)}>
                      <img src={src} alt="" />
                    </button>
                  ))}
                </div>
              </section>
            )}
            <div className="pack-review-facts">
            {!previews.length && !!colors.length && (
              <div className="pack-swatches">
                {colors.map((color, i) => (
                  <span key={i} title={color} style={{ backgroundColor: color }} />
                ))}
              </div>
            )}
            {!!starters && (
              <div className="pack-starters">
                {packs
                  .flatMap(p => (p.manifest.starters ?? []).slice(0,3).map(s=>({s,file:p.blobs.get(s.sha256)})))
                  .slice(0, 3)
                  .map(({s,file}) => (
                    <strong key={s.starterId}>
                      <span className="starter-cover"><StarterCover file={file} fr={fr}/></span>
                      {s.name}
                      <small>
                        {s.projectType} · {s.locales.join(', ')}
                      </small>
                    </strong>
                  ))}
              </div>
            )}
            <dl>
              <dt>{t('Collection', 'Collection')}</dt>
              <dd>
                {manifests.map((m) => (
                  <span key={m.id}>
                    {m.source} · v{m.version}
                  </span>
                ))}
              </dd>
              <dt>{t('Destination', 'Destination')}</dt>
              <dd>
                {workspace} ·{' '}
                {t('Installed packs', 'Packs installés')}
              </dd>
              <dt>{t('Size', 'Taille')}</dt>
              <dd>
                {new Intl.NumberFormat(fr ? 'fr' : 'en').format(step.file.size)} {t('bytes', 'octets')}
              </dd>
              <dt>{t('Assets', 'Ressources')}</dt>
              <dd>{count}</dd>
              {!!starters && (
                <>
                  <dt>{t('Starters', 'Modèles')}</dt>
                  <dd>{starters}</dd>
                </>
              )}
              <dt>{t('Licence', 'Licence')}</dt>
              <dd>
                {licenses.map((l) => (
                  <span key={l}>{l}</span>
                ))}
              </dd>
            </dl>
            <div>
              {!!starters && (
                <p>
                  {t(
                    'Opening a starter creates an editable copy. Installed originals stay unchanged.',
                    'Ouvrir un modèle crée une copie modifiable. Les originaux installés restent intacts.',
                  )}
                </p>
              )}
              <small>
                {t(
                  'Check the licence before publishing.',
                  'Vérifiez la licence avant toute publication.',
                )}
              </small>
            </div>
            </div>
            </div>
          </>
        )}
        <footer>
          {step.kind === 'picker' && (
            <button className="sb" onClick={() => pick?.(true)}>
              {t('Import a copy', 'Importer une copie')}
            </button>
          )}
          <button className="sb" disabled={busy} onClick={cancel}>
            {t('Cancel', 'Annuler')}
          </button>
          {step.kind === 'error' && (
            <button className="sb dark" onClick={() => pick?.(false)}>
              {t('Choose another file', 'Choisir un autre fichier')}
            </button>
          )}
          {(step.kind === 'duplicate' || step.kind === 'pack') && (
            <button className="sb dark" disabled={busy} onClick={() => void submit()}>
              {busy
                ? t('Working…', 'Traitement…')
                : step.kind === 'duplicate'
                  ? t('Import a copy', 'Importer une copie')
                  : starters
                    ? t('Install starters', 'Installer les modèles')
                    : t('Install pack', 'Installer le pack')}
            </button>
          )}
        </footer>
      </div>
    </Dialog>
  )
}
