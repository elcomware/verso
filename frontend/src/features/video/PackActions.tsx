import { useEffect, useState } from 'react'
import { creativeLibrary } from '../../adapters/creativeLibrary'
import type { Installed } from '../../ports/creative'
import type { ObjectMotion } from '../animation/objectMotion'
import type { Stage } from './stage3d/validateStage'
import { shareable } from '../media/versopack'

export function PackActions({
  workspace,
  fr,
  action,
  stage,
  transition,
  sound,
}: {
  workspace?: string
  fr: boolean
  action?: (motion: ObjectMotion) => void
  stage?: (s: Stage) => void
  transition?: (seconds: number) => void
  sound?: (f: File) => void
}) {
  const [packs, set] = useState<Installed[]>([]),
    [failed, warn] = useState(false)
  useEffect(() => {
    let live = true
    set([])
    if (workspace)
      creativeLibrary(workspace)
        .list()
        .then((items) => {
          if (live) set(items.filter((p) => shareable(p.manifest) || (!p.manifest.privateWorkspace && p.manifest.license === "local-use-only")))
        })
        .catch(() => {
          if (live) warn(true)
        })
    return () => {
      live = false
    }
  }, [workspace])
  if (!workspace) return null
  return (
    <>
      {failed && <small role="alert">{fr ? 'Bibliothèque indisponible' : 'Library unavailable'}</small>}
      {packs.map((pack) =>
        pack.assets.map(({ meta, component }) => {
          const name = meta.names[fr ? 'fr' : 'en']
          const label = name + ' · ' + pack.manifest.source + ' · ' + pack.manifest.license
          const key = pack.manifest.id + ':' + meta.id
          if (meta.type === 'sound' && sound)
            return (
              <button
                key={key}
                className="pe-btn outline"
                type="button"
                onClick={async () => {
                  try {
                    const blob = (await creativeLibrary(workspace).open(pack)).blobs.get(meta.sha256)
                    if (!blob) throw Error()
                    sound(new File([blob], name + '.wav', { type: 'audio/wav' }))
                  } catch {
                    warn(true)
                  }
                }}
              >
                {label}
              </button>
            )
          return component?.parts.map((part, i) => {
            const run =
              part.kind === 'action' && action
                ? () => action(structuredClone(part.motion))
                : part.kind === 'stage' && stage
                  ? () => stage(structuredClone(part.stage))
                  : part.kind === 'transition' && transition
                    ? () => transition(part.dissolve)
                    : undefined
            return (
              run && (
                <button key={key + ':' + i} className="pe-btn outline" type="button" onClick={run}>
                  {label}
                  {component.parts.length > 1 ? ' · ' + (i + 1) : ''}
                </button>
              )
            )
          })
        }),
      )}
    </>
  )
}
