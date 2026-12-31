import {useOperation} from '../../ui/useOperation'
import { useEffect, useRef, useState } from 'react'
import { creativeLibrary } from '../../adapters/creativeLibrary'
import { usePolicy } from '../../app/Policy'
import type { Installed } from '../../ports/creative'
import type { Page, Project } from '../projects/model'
import { stack, validLayers } from '../layers/layers'
import { getMotionAccess } from './motionAccess'
import { choices, materialize } from './packMotion'

export function MotionAssets({
  workspace,
  page,
  project,
  drawing,
  change,
  choose,
}: {
  workspace: string
  page: Page
  project: Project
  drawing: boolean
  change: (patch: Partial<Page>) => void
  choose: (id: string) => void
}) {
  const policy = usePolicy()
  const begin=useOperation(workspace,project.id,page.id,policy.plan,policy.can('assets.read'),policy.can('projects.write'),policy.enabled('packs'),policy.enabled('tool.graphics'),policy.enabled(drawing?'video.draw':'video.animation'))
  const [packs, list] = useState<Installed[]>([]),
    [busy, setBusy] = useState(false),
    [error, warn] = useState(false)
  const current = useRef<Page | undefined>(page)
  const fr = project.locale === 'fr'
  useEffect(() => {
    current.current = page
    return () => {
      current.current = undefined
    }
  }, [page])
  useEffect(() => {
    let live = true
    creativeLibrary(workspace)
      .list()
      .then((rows) => {
        if (live) list(rows)
      })
      .catch(() => {
        if (live) warn(true)
      })
    return () => {
      live = false
    }
  }, [workspace])
  const items = packs.flatMap((pack) =>
    choices(pack)
      .filter((entry) => (entry.action === undefined) === drawing)
      .map((entry) => ({ pack, entry })),
  )
  if (!policy.enabled('packs') || !policy.can('assets.read') || !policy.can('projects.write') || (!items.length && !error)) return null
  return (
    <details className="stage3d-extra">
      <summary>
        {fr ? 'Animations des packs' : 'Pack animations'} · {items.length}
      </summary>
      <p>
        {fr
          ? 'Calques locaux : tracés ou éléments PNG avec poses échantillonnées (128 max.). Vérifiez les droits avant diffusion.'
          : 'Local layers: paths or PNG parts with sampled poses (128 max). Check rights before distribution.'}
      </p>
      {items.map(({ pack, entry }) => (
        <button
          key={pack.manifest.id + ':' + entry.path}
          className="pe-btn outline"
          type="button"
          disabled={busy}
          onClick={async () => {
            if (
              !policy.requireAccess('tool.graphics') ||
              !policy.requireAccess(drawing ? 'video.draw' : 'video.animation')
            )
              return
            const guard=begin()
            setBusy(true)
            warn(false)
            try {
              const bundle = await creativeLibrary(workspace).open(pack)
              const added = await materialize(bundle, entry, project.format, page.duration)
              guard()
              const layers = [...stack(page), ...added]
              if (current.current !== page || !validLayers({ ...page, layers })) throw Error()
              if (!added.flatMap(getMotionAccess).every((k) => policy.requireAccess(k))) return
              change({ layers })
              choose(added[0].id)
            } catch {
              warn(true)
            } finally {
              setBusy(false)
            }
          }}
        >
          {entry.asset.names[project.locale]}
          {entry.action ? ' · ' + entry.action : ''} · {pack.manifest.license}
        </button>
      ))}
      {error && (
        <p role="alert">
          {fr
            ? 'Vérifiez le pack et les calques disponibles, puis réessayez.'
            : 'Check the pack and available layers, then retry.'}
        </p>
      )}
    </details>
  )
}
