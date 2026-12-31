import {sharedPosters} from '../creative/starterSources'
import { Proof } from '../creative/OfficialGallery'
import { ReadingCopy } from '../articles/WritingGallery'
import { readProject } from '../projects/verso'
import { useOperation } from '../../ui/useOperation'
import { usePolicy } from '../../app/Policy'
import { useEffect, useState } from 'react'
import { creativeLibrary } from '../../adapters/creativeLibrary'
import type { Installed } from '../../ports/creative'
import { projectExtension } from '../../ports/nativeFiles'

type Props = {
  workspace: string
  privateWorkspace?: string
  fr: boolean
  kind?: string
  sharedQuery?: string
  showEmpty?: boolean
  useStarter?: (file: File, restricted: boolean) => void
}
function matches(
  s: NonNullable<Installed['manifest']['starters']>[number],
  query: string,
  kind?: string,
) {
  return (
    (!kind || kind === s.projectType) &&
    [s.name, s.projectType, s.creativeMode, ...s.locales]
      .join(' ')
      .toLowerCase()
      .includes(query.toLowerCase().trim())
  )
}
export function StarterButtons({
  workspace,
  privateWorkspace,
  fr,
  kind,
  useStarter,
  pack,
  query = '',
}: Props & { pack: Installed; query?: string }) {
  const [busy, setBusy] = useState(false)
  const [error, warn] = useState(false)
  const policy = usePolicy()
  const begin = useOperation(
    workspace,
    privateWorkspace,
    policy.plan,
    policy.can('assets.read'),
    policy.can('projects.write'),
    policy.enabled('packs'),
    pack.manifest.id,
    pack.manifest.version,
  )
  const [bytes, setBytes] = useState(0)
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof readProject>>>()
  const [selected, select] = useState('')
  const m = pack.manifest
  if (!useStarter || (m.privateWorkspace && m.privateWorkspace !== privateWorkspace)) return null
  return (
    <>
      {m.starters
        ?.filter((s) => matches(s, query, kind))
        .map((s) => (
          <details
            key={s.file}
            onToggle={async (e) => {
              if (!e.currentTarget.open || !policy.requireAccess('packs')) return
              const guard = begin()
              select(s.file)
              setPreview(undefined)
              warn(false)
              try {
                const blob = (await creativeLibrary(workspace).open(pack)).blobs.get(s.sha256)
                if (!blob) throw Error()
                const doc = await readProject(blob, 'starter')
                guard()
                setBytes(blob.size)
                setPreview(doc)
              } catch (e) {
                if ((e as Error).name !== 'AbortError') warn(true)
              }
            }}
            name={'starter-' + m.id}
          >
            <summary style={{ padding: '12px 0', cursor: 'pointer' }}>
              {s.name} · {s.creativeMode || s.projectType} · {s.locales.join('/')}
            </summary>
            <p>
              {m.source} · {m.license} · {m.provenance}
            </p>
            {selected === s.file && preview && (
              <div style={{ maxHeight: '50vh', overflow: 'auto' }}>
                <small>
                  {fr ? 'Archive vérifiée' : 'Archive verified'} · {Math.ceil(bytes / 1024)} KiB
                </small>
                {preview.kind === 'visual' ? (
                  <>
                    <p>
                      {preview.project.format} · {preview.project.pages.length}{' '}
                      {fr ? 'pages / scènes' : 'pages / scenes'}
                    </p>
                    <Proof doc={preview.project} start={0} fr={fr} />
                  </>
                ) : (
                  <ReadingCopy draft={preview.article} fr={fr} />
                )}
              </div>
            )}
            <button
              className="sb"
              disabled={busy}
              onClick={async () => {
                if (!policy.requireAccess('packs')) return
                const guard = begin()
                setBusy(true)
                warn(false)
                try {
                  const library = creativeLibrary(workspace)
                  const current = (await library.list()).find((p) => p.manifest.id === m.id)
                  if (!current || current.manifest.version !== m.version) throw Error()
                  const blob = (await library.open(current)).blobs.get(s.sha256)
                  if (!blob) throw Error()
                  guard()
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
          </details>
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
  const [term, search] = useState('')
  const query=props.sharedQuery??term
  const [packs, set] = useState<Installed[]>([])
  const [state,status]=useState<'loading'|'ready'|'error'>('loading')
  useEffect(() => {
    set([])
    status('loading')
    let active = true
    creativeLibrary(props.workspace)
      .list()
      .then((rows) => {
        if (active) set(rows.map(p=>p.manifest.id==='verso.starters.showcase.03'?{...p,manifest:{...p.manifest,starters:p.manifest.starters?.filter(s=>!sharedPosters.has(s.starterId))}}:p))
        if(active)status('ready')
      })
      .catch(() => {if(active)status('error')})
    return () => {
      active = false
    }
  }, [props.workspace])
  const matchingPacks=packs.filter(({manifest:m})=>
    (!m.privateWorkspace||m.privateWorkspace===props.privateWorkspace)
    &&m.starters?.some(s=>matches(s,'',props.kind)))
  const available=matchingPacks.filter(({manifest:m})=>m.starters?.some(s=>matches(s,query,props.kind)))
  return (
    <>
      {props.sharedQuery===undefined && matchingPacks.length>0 && (
        <input
          type="search"
          value={query}
          onChange={(e) => search(e.target.value)}
          placeholder={props.fr ? 'Nom, type ou langue' : 'Name, kind or language'}
          aria-label={props.fr ? 'Rechercher un projet installé' : 'Search installed starters'}
        />
      )}
      {state==='error'&&<p role="alert">{props.fr?'Impossible de lire les packs installés.':'Installed packs are unavailable.'}</p>}
      {props.showEmpty&&state==='ready'&&!available.length&&<p role="status">
        {props.fr?'Aucun modèle installé ne correspond.':'No matching installed starters.'}
      </p>}
      {available.map((pack) => (
          <section key={pack.manifest.id} className="ml-portable">
            <strong>
              {props.fr ? 'Pack installé' : 'Installed pack'} · {pack.manifest.source}
            </strong>
            <StarterButtons {...props} pack={pack} query={query} />
          </section>
        ))}
    </>
  )
}
