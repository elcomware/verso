import { useRef,useState } from 'react'
import { Shuffle, UploadCloud, CheckCircle2, X, FolderOpen } from 'lucide-react'
import { Dialog } from '../../ui/UI'
import { FileLocationHelp } from '../../ui/FileLocationHelp'
import { defaultTile, motifs, patternTile, type Tile } from '../backgrounds/patternTile'
import { FolderMatches } from './FolderMatches'
import type { Asset, PhotoGroup, Relink } from './mediaStore'
import { acceptedImages,sameImage, type prepareImage } from './mediaFiles'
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
  | { kind: 'relink'; key: string; file: string; values: Original; verified: boolean; others?:Relink[] }
  | { kind: 'import'; items: Asset[]; destination?:string; name?:string }
  | { kind: 'replace'; previous: Asset; item: Asset }
export function MediaReview({
  fr,
  step,
  busy,
  close,
  commit,
  library,
  collections,
  add,
  choose,
  reselect,
  importRoutes,
}: Common & {
  step: MediaStep
  commit: (step: Exclude<MediaStep, { kind: 'pattern' }>) => void
  library: Asset[]
  collections: PhotoGroup[]
  add: (file: File, name: string) => void
  choose: () => void
  reselect: (file:File)=>void
  importRoutes?: string
}) {
  const alternate=useRef<HTMLInputElement>(null)
  const [matches,list] = useState<Relink[]>([])
  const [scanning,scan] = useState(false)
  const [destination,select] = useState('')
  const [name,rename] = useState('')
  const exists = collections.some(c => c.name.toLowerCase()===name.trim().toLowerCase())
  const [agreed, agree] = useState(false)
  const [skipped, skip] = useState<string[]>([])
  const t = (en: string, french: string) => (fr ? french : en)
  if (step.kind === 'pattern') return <PatternReview {...{ fr, close, busy, add }} />
  const rows = step.kind === 'import' ? step.items.filter((a) => !skipped.includes(a.id)) : []
  const duplicate = (a: Asset, i: number) =>
    library.some((b) => sameImage(a, b)) || rows.slice(0, i).some((b) => sameImage(a, b))
  const count = rows.filter((a, i) => !duplicate(a, i)).length
  const original=step.kind==='relink'?library.find(a=>a.id===step.key):undefined
  return (
    <Dialog
      title={
        step.kind === 'relink'
          ? t('Locate missing media', 'Localiser le média manquant')
          : step.kind === 'replace'
            ? t('Replace library file?', 'Remplacer le fichier ?')
            : t('Import images', 'Importer des images')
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
            <p className="media-relink-intro">{t('Restore the missing original to this library. Its saved details and collections are retained.',
              'Réassociez l’original manquant à cette médiathèque. Ses détails et collections seront conservés.')}</p>
            {original&&<dl className="media-relink-original">
              <div><dt>{t('Missing library item','Élément manquant')}</dt><dd>{original.name}{original.format?' · '+original.format:''}</dd></div>
            </dl>}
            <div className="media-candidate media-relink-selected">
              <img alt={t('Selected file preview','Aperçu du fichier sélectionné')} src={step.values.src} />
              <strong>
                <small>{t('Selected replacement','Fichier de remplacement sélectionné')}</small>
                <span>{step.file}</span>
                <small>
                  {step.values.format} · {step.values.width} × {step.values.height}
                </small>
              </strong>
              <input type="file" hidden accept={acceptedImages} ref={alternate} aria-label={t('Choose another original','Choisir un autre original')}
                onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)reselect(file)}}/>
              <button type="button" className="sb" disabled={busy||scanning} onClick={()=>alternate.current?.click()}>
                <FolderOpen size={16}/>{t('Change file','Changer le fichier')}
              </button>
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
            <FolderMatches files={library.filter(a=>a.id!==step.key && a.source==='My uploads' && !!a.digest && !a.original)}
              fr={fr} busy={busy} change={(items,pending)=>{list(items);scan(pending)}}/>
            {matches.length>0 && <ul className="folder-found">
              {matches.map(({id})=><li key={id}>{library.find(a=>a.id===id)?.name}</li>)}
            </ul>}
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
            {importRoutes&&<small>{importRoutes}</small>}
            <FileLocationHelp fr={fr} includeExtensions={false} />
            {rows.length>0&&<p className="media-intake-summary" role="status">
              {t(count+' ready to import',count+(count===1?' prêt à importer':' prêts à importer'))}
              {rows.length>count&&' · '+t((rows.length-count)+(rows.length-count===1?' duplicate skipped':' duplicates skipped'),(rows.length-count)+(rows.length-count===1?' doublon ignoré':' doublons ignorés'))}
            </p>}
            <div>
              {rows.map((a, i) => (
                <div className="media-candidate" data-duplicate={duplicate(a,i)} key={a.id}>
                  <img src={a.src} alt="" />
                  <strong>
                    {a.origin}
                    <small>
                      {a.format} · {a.original?.size.toLocaleString(fr ? 'fr' : 'en')}{' '}
                      {t('bytes', 'octets')}
                    </small>
                  </strong>
                  <small className="media-intake-state">{duplicate(a,i)?(library.some(b=>sameImage(a,b))?t('Already in this library','Déjà dans cette médiathèque'):t('Duplicate in this batch','Doublon dans ce lot')):t('Ready','Prêt')}</small>
                  <button
                    className={duplicate(a,i)?'sb small media-skip-duplicate':'iconbtn'}
                    disabled={busy}
                    aria-label={t('Skip ', 'Ignorer ') + a.origin}
                    onClick={() => skip([...skipped, a.id])}
                  >
                    {duplicate(a,i)?t('Skip duplicate','Ignorer le doublon'):<X size={15}/>}
                  </button>
                </div>
              ))}
            </div>
            <label className="media-target">
              {t('Destination collection','Collection de destination')}
              <select disabled={busy} value={destination} onChange={e=>select(e.target.value)}>
                <option value="">{t('My uploads only','Mes imports uniquement')}</option>
                {collections.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}
                <option value="new">{t('New collection…','Nouvelle collection…')}</option>
              </select>
            </label>
            {destination==='new' && <label className="media-target">
              {t('Collection name','Nom de la collection')}
              <input value={name} maxLength={60} disabled={busy} onChange={e=>rename(e.target.value)}/>
              {exists && <small role="alert">{t('This name is already used.','Ce nom est déjà utilisé.')}</small>}
            </label>}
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
              (step.kind === 'relink' && scanning) ||
              (step.kind === 'import' && (!agreed || !count || (destination==='new' && (!name.trim() || exists))))
            }
            onClick={() => commit(step.kind === 'import' ? { ...step, items: rows,destination,name:name.trim() }
              : step.kind==='relink'?{...step,others:matches}:step)}
          >
            {step.kind === 'replace'
              ? t('Replace file', 'Remplacer le fichier')
              : step.kind === 'relink'
                ? matches.length ? t('Relink '+(1+matches.length)+' files','Réassocier '+(1+matches.length)+' fichiers') : t('Relink file', 'Réassocier le fichier')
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
