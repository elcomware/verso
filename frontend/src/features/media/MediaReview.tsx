import { useState } from 'react'
import { Shuffle, UploadCloud, CheckCircle2, X } from 'lucide-react'
import { Dialog } from '../../ui/UI'
import { FileLocationHelp } from '../../ui/FileLocationHelp'
import { defaultTile, motifs, patternTile, type Tile } from '../backgrounds/patternTile'
import type { Asset } from './mediaStore'
import { sameImage, type prepareImage } from './mediaFiles'
import './mediaReview.css'

type Common = { fr: boolean; close: () => void; busy: boolean }
export function PatternReview({
  fr,
  close,
  busy,
  add,
}: Common & { add: (file: File, name: string) => void }) {
  const [tile, set] = useState(defaultTile)
  const t = (en: string, french: string) => (fr ? french : en)
  const update = (patch: Partial<Tile>) => set({ ...tile, ...patch })
  const svg = patternTile(tile)
  const labels = {
    curves: t('Bauhaus curves', 'Courbes Bauhaus'),
    petals: t('Petals', 'Pétales'),
    arcs: t('Concentric arcs', 'Arcs concentriques'),
  }
  const submit = () => add(new File([svg], 'pattern.svg', { type: 'image/svg+xml' }), labels[tile.motif])
  return (
    <Dialog
      title={t('Generate a pattern', 'Générer un motif')}
      width={840}
      close={close}
      onEscape={close}
      closeLabel={t('Close', 'Fermer')}
    >
      <div className="file-review media-review">
        <div className="tile-layout">
          <img
            alt={t('Pattern preview', 'Aperçu du motif')}
            src={'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)}
          />
          <fieldset disabled={busy}>
            <label>
              {t('Motif', 'Motif')}
              <select
                value={tile.motif}
                onChange={(e) => update({ motif: e.target.value as Tile['motif'] })}
              >
                {motifs.map((key) => (
                  <option key={key} value={key}>
                    {labels[key]}
                  </option>
                ))}
              </select>
            </label>
            <div>
              <strong>Palette</strong>
              <div className="tile-colors">
                {tile.colors.map((color, i) => (
                  <input
                    key={i}
                    type="color"
                    value={color}
                    aria-label={t('Colour ', 'Couleur ') + (i + 1)}
                    onChange={(e) =>
                      update({ colors: tile.colors.map((c, n) => (i === n ? e.target.value : c)) })
                    }
                  />
                ))}
              </div>
            </div>
            <div className="tile-options">
              <label>
                {t('Tile size', 'Taille du carreau')}
                <select
                  value={tile.size}
                  onChange={(e) => update({ size: Number(e.target.value) as Tile['size'] })}
                >
                  {[80, 120, 160, 240].map((n) => (
                    <option key={n} value={n}>
                      {n} px
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Rotation
                <select
                  value={tile.rotation}
                  onChange={(e) => update({ rotation: Number(e.target.value) as Tile['rotation'] })}
                >
                  {[0, 90, 180, 270].map((n) => (
                    <option key={n} value={n}>
                      {n}°
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              {t('Arrangement', 'Disposition')}
              <select
                value={tile.mirror ? 'mirror' : 'repeat'}
                onChange={(e) => update({ mirror: e.target.value === 'mirror' })}
              >
                <option value="repeat">{t('Repeat', 'Répétition')}</option>
                <option value="mirror">{t('Mirror', 'Miroir')}</option>
              </select>
            </label>
            <small>{t('Saved as SVG · vector shapes', 'Enregistré en SVG · formes vectorielles')}</small>
          </fieldset>
        </div>
        <footer>
          <button
            className="sb"
            disabled={busy}
            onClick={() =>
              update({ seed: tile.seed + 1, colors: [...tile.colors.slice(1), tile.colors[0]] })
            }
          >
            <Shuffle size={15} />
            {t('Shuffle', 'Mélanger')}
          </button>
          <button className="sb" disabled={busy} onClick={close}>
            {t('Cancel', 'Annuler')}
          </button>
          <button className="sb dark" disabled={busy} onClick={submit}>
            {t('Add to library', 'Ajouter à la médiathèque')}
          </button>
        </footer>
      </div>
    </Dialog>
  )
}
type Original = Awaited<ReturnType<typeof prepareImage>>
export type MediaStep =
  | { kind: 'pattern' }
  | { kind: 'relink'; key: string; file: string; values: Original; verified: boolean }
  | { kind: 'import'; items: Asset[] }
  | { kind: 'replace'; previous: Asset; item: Asset }
export function MediaReview({
  fr,
  step,
  busy,
  close,
  commit,
  library,
  add,
  choose,
}: Common & {
  step: MediaStep
  commit: (step: Exclude<MediaStep, { kind: 'pattern' }>) => void
  library: Asset[]
  add: (file: File, name: string) => void
  choose: () => void
}) {
  const [agreed, agree] = useState(false)
  const [skipped, skip] = useState<string[]>([])
  const t = (en: string, french: string) => (fr ? french : en)
  if (step.kind === 'pattern') return <PatternReview {...{ fr, close, busy, add }} />
  const rows = step.kind === 'import' ? step.items.filter((a) => !skipped.includes(a.id)) : []
  const duplicate = (a: Asset, i: number) =>
    library.some((b) => sameImage(a, b)) || rows.slice(0, i).some((b) => sameImage(a, b))
  const count = rows.filter((a, i) => !duplicate(a, i)).length
  return (
    <Dialog
      title={
        step.kind === 'relink'
          ? t('Locate missing media', 'Localiser le média manquant')
          : step.kind === 'replace'
            ? t('Replace library file?', 'Remplacer le fichier ?')
            : t('Import media', 'Importer des médias')
      }
      width={570}
      close={close}
      onEscape={close}
      closeLabel={t('Close', 'Fermer')}
    >
      <div className="file-review media-review">
        {step.kind === 'replace' ? (
          <>
            {[step.previous, step.item].map((item) => (
              <div className="media-candidate" key={item.id}>
                <img alt="" src={item.src} />
                <strong>
                  {item.name}
                  <small>{item.format}</small>
                </strong>
              </div>
            ))}
            <p>
              {t(
                'Saved projects keep their images. Collections will use the new file. Previous tags, credits and rights notes will be cleared.',
                'Les projets conservent leurs images. Les collections utiliseront le nouveau fichier. Les mots-clés, crédits et droits antérieurs seront effacés.',
              )}
            </p>
            <label>
              <input type="checkbox" checked={agreed} onChange={(e) => agree(e.target.checked)} />{' '}
              {t('I have the rights to use this file.', 'Je dispose des droits sur ce fichier.')}
            </label>
          </>
        ) : step.kind === 'relink' ? (
          <>
            <div className="media-candidate">
              <img alt="" src={step.values.src} />
              <strong>
                {step.file}
                <small>
                  {step.values.format} · {step.values.width} × {step.values.height}
                </small>
              </strong>
            </div>
            <p className="file-note">
              <CheckCircle2 size={18} />
              {step.verified
                ? t('Original file hash matches.', 'Empreinte du fichier identique.')
                : t(
                    'No original hash is available. Confirm this replacement by its preview.',
                    'Aucune empreinte disponible. Vérifiez le remplacement dans l’aperçu.',
                  )}
            </p>
          </>
        ) : (
          <>
            <button className="file-target" disabled={busy} onClick={choose}>
              <UploadCloud />
              {t(
                'Drop images here or browse your computer',
                'Déposez des images ou parcourez votre ordinateur',
              )}
              <small>JPEG, PNG, WebP, SVG</small>
            </button>
            <FileLocationHelp fr={fr} />
            <div>
              {rows.map((a, i) => (
                <div className="media-candidate" key={a.id}>
                  <img src={a.src} alt="" />
                  <strong>
                    {a.origin}
                    <small>
                      {a.format} · {a.original?.size.toLocaleString(fr ? 'fr' : 'en')}{' '}
                      {t('bytes', 'octets')}
                    </small>
                  </strong>
                  <small>{duplicate(a, i) ? t('Duplicate', 'Doublon') : t('Ready', 'Prêt')}</small>
                  <button
                    className="iconbtn"
                    disabled={busy}
                    aria-label={t('Skip ', 'Ignorer ') + a.origin}
                    onClick={() => skip([...skipped, a.id])}
                  >
                    <X size={15} />
                  </button>
                </div>
              ))}
            </div>
            <label>
              <input type="checkbox" checked={agreed} onChange={(e) => agree(e.target.checked)} />{' '}
              {t(
                'I have the rights to use these files.',
                'Je dispose des droits nécessaires pour utiliser ces fichiers.',
              )}
            </label>
          </>
        )}
        <footer>
          <button className="sb" disabled={busy} onClick={close}>
            {t('Cancel', 'Annuler')}
          </button>
          <button
            className="sb dark"
            disabled={
              busy ||
              (step.kind === 'replace' && !agreed) ||
              (step.kind === 'import' && (!agreed || !count))
            }
            onClick={() => commit(step.kind === 'import' ? { ...step, items: rows } : step)}
          >
            {step.kind === 'replace'
              ? t('Replace file', 'Remplacer le fichier')
              : step.kind === 'relink'
                ? t('Relink file', 'Réassocier le fichier')
                : t(
                    'Import ' + count + ' file' + (count === 1 ? '' : 's'),
                    'Importer ' + count + ' fichier' + (count === 1 ? '' : 's'),
                  )}
          </button>
        </footer>
      </div>
    </Dialog>
  )
}
