import { useEffect, useState } from 'react'
import { creativeLibrary } from '../../adapters/creativeLibrary'
import type { Installed } from '../../ports/creative'
import { projectExtension } from '../../ports/nativeFiles'

type Props = {
  workspace: string
  privateWorkspace?: string
  fr: boolean
  kind?: string
  useStarter?: (file: File, restricted: boolean) => void
}
export function StarterButtons({
  workspace,
  privateWorkspace,
  fr,
  kind,
  useStarter,
  pack,
}: Props & { pack: Installed }) {
  const [busy, setBusy] = useState(false)
  const [error, warn] = useState(false)
  const m = pack.manifest
  if (!useStarter || (m.privateWorkspace && m.privateWorkspace !== privateWorkspace)) return null
  return (
    <>
      {m.starters
        ?.filter((s) => !kind || kind === s.projectType)
        .map((s) => (
          <button
            className="sb"
            key={s.file}
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              warn(false)
              try {
                const library = creativeLibrary(workspace)
                const current = (await library.list()).find((p) => p.manifest.id === m.id)
                if (!current || current.manifest.version !== m.version) throw Error()
                const blob = (await library.open(current)).blobs.get(s.sha256)
                if (!blob) throw Error()
                await useStarter(
                  new File([blob], s.starterId + projectExtension, { type: s.mime }),
                  !!m.privateWorkspace,
                )
              } catch {
                warn(true)
              } finally {
                setBusy(false)
              }
            }}
          >
            {fr ? 'Utiliser le projet' : 'Use starter'} · {s.name} ({s.locales.join('/')})
          </button>
        ))}
      {error && (
        <p role="alert">
          {fr
            ? 'Vérifiez le pack installé et son stockage.'
            : 'Check the installed pack and its storage.'}
        </p>
      )}
    </>
  )
}
export function InstalledStarters(props: Props) {
  const [packs, set] = useState<Installed[]>([])
  useEffect(() => {
    let active = true
    creativeLibrary(props.workspace)
      .list()
      .then((rows) => {
        if (active) set(rows)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [props.workspace])
  return (
    <>
      {packs
        .filter(
          ({ manifest: m }) =>
            (!m.privateWorkspace || m.privateWorkspace === props.privateWorkspace) &&
            m.starters?.some((s) => !props.kind || s.projectType === props.kind),
        )
        .map((pack) => (
          <section key={pack.manifest.id} className="ml-portable">
            <strong>
              {props.fr ? 'Pack installé' : 'Installed pack'} · {pack.manifest.source}
            </strong>
            <StarterButtons {...props} pack={pack} />
          </section>
        ))}
    </>
  )
}
