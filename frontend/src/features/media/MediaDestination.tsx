import { useState } from 'react'
import { request } from '../projects/project'
import type { Project, Summary } from '../projects/model'
import { useOperation } from '../../ui/useOperation'
import type { ImageSource } from '../../ports/imageSource'
import type { Layer } from '../layers/layers'
export type Destination = { doc: Project; index: number }
export type Placement = Destination & { layer: Layer; source?: ImageSource; credit?: string }

export function MediaDestination({
  rows,
  fr,
  cancel,
  insert,
  busy,
}: {
  rows: Summary[]
  fr: boolean
  cancel: () => void
  insert: (target: Destination) => void
  busy: boolean
}) {
  const [doc, open] = useState<Project>()
  const [index, select] = useState(0)
  const [query, search] = useState('')
  const [status, set] = useState<'loading' | 'error'>()
  const begin = useOperation(rows.map((r) => r.id + ':' + r.revision).join('|'))
  const t = (en: string, french: string) => (fr ? french : en)
  const matches = rows.filter(
    (r) => r.contentType !== 'video' && r.name.toLowerCase().includes(query.trim().toLowerCase()),
  )
  async function preview(row: Summary) {
    const guard = begin()
    set('loading')
    try {
      const project = await request<Project>('/' + encodeURIComponent(row.id))
      guard()
      if (
        project.id !== row.id ||
        project.videoProject ||
        project.contentType === 'video' ||
        project.revision !== row.revision
      )
        throw Error()
      open(project)
      select(0)
      set(undefined)
    } catch (e) {
      if ((e as Error).name !== 'AbortError') set('error')
    }
  }
  return (
    <div className="file-review media-destination">
      {doc ? (
        <>
          <strong>{doc.name}</strong>
          <label>
            {t('Destination page', 'Page de destination')}
            <select value={index} onChange={(e) => select(Number(e.target.value))}>
              {doc.pages.map((p, i) => (
                <option key={p.id} value={i}>
                  Page {i + 1} · {p[fr ? 'fr' : 'en'].title}
                </option>
              ))}
            </select>
          </label>
          <p>
            {t(
              'Add a new image layer without replacing the background.',
              'Ajouter un calque d’image sans remplacer l’arrière-plan.',
            )}
          </p>
        </>
      ) : (
        <>
          <input
            type="search"
            placeholder={t('Search projects', 'Rechercher un projet')}
            aria-label={t('Search projects', 'Rechercher un projet')}
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <div className="file-recent">
            {matches.map((row) => (
              <button key={row.id} disabled={status === 'loading'} onClick={() => preview(row)}>
                {row.name}
              </button>
            ))}
          </div>
          {!matches.length && (
            <p>{t('No matching visual projects.', 'Aucun projet visuel correspondant.')}</p>
          )}
          {status === 'loading' && <progress />}
          {status === 'error' && (
            <p role="alert">
              {t(
                'Project changed or unavailable. Reopen the library.',
                'Projet modifié ou indisponible. Rouvrez la médiathèque.',
              )}
            </p>
          )}
        </>
      )}
      <footer>
        <button className="sb" disabled={busy} onClick={cancel}>
          {t('Cancel', 'Annuler')}
        </button>
        {doc && (
          <button className="sb dark" disabled={busy} onClick={() => insert({ doc, index })}>
            {t('Insert on page', 'Insérer sur la page')}
          </button>
        )}
      </footer>
    </div>
  )
}
