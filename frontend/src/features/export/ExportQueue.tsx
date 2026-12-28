import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Download, RotateCcw, X } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { imageFile } from './export'
import { formatInfo, formats, type Format, type Project } from '../projects/model'
import { prepareMarks } from '../brand/legacyMarks'
import { saveBlob } from '../../adapters/platform'
import { targetOf } from '../publishing/placement'
import { Preview } from '../rendering/Preview'
import { Dialog } from '../../ui/UI'
import { reflowEditorial } from '../catalog/EditorialData'
import { createImageQueue, type ImageFile, type ImageJob, type ImageKind } from '../media/imageQueue'
import './exportQueue.css'

type Props = {
  project: Project
  page: number
  kind: string
  busy: boolean
  reflow?: typeof import('../catalog/editions').reflow
}

const sizesFr: Record<string, string> = {
  portrait: 'Portrait',
  square: 'Carré',
  story: 'Story',
  wide: 'Aperçu de lien',
  landscape: 'Paysage',
  pin: 'Épingle',
  cover: 'Couverture',
}
const labels = {
  queued: ['Queued', 'En attente'],
  rendering: ['Rendering…', 'En cours…'],
  cancelled: ['Cancelled', 'Annulé'],
  failed: ['Failed', 'Échec'],
  ready: ['Ready', 'Prêt'],
  saving: ['Saving…', 'Enregistrement…'],
  saved: ['Saved', 'Enregistré'],
  shared: ['Share requested', 'Partage demandé'],
}

export function WebHint({ project }: { project: Project }) {
  const target = targetOf(project)
  const name = target !== 'Other' ? target : ''
  return (
    <small className="eq-hint">
      {project.locale === 'fr'
        ? 'WebP pour le Web. Le planificateur prépare un JPEG' +
          (name ? ' pour ' + name : '') +
          ' et accepte aussi le PNG.'
        : 'WebP is for the web. The planner prepares JPEG' +
          (name ? ' for ' + name : '') +
          ' and also accepts PNG.'}
    </small>
  )
}

export function ExportQueue(props: Props) {
  const { project, kind, busy } = props
  const rights = usePolicy()
  const [open, show] = useState(false)
  if (kind !== 'png' && kind !== 'jpg' && kind !== 'webp') return null
  if (!rights.enabled('control.size') || !rights.exportable(kind, 1)) return null
  return (
    <>
      <button className="eq-trigger" disabled={busy} aria-haspopup="dialog" onClick={() => show(true)}>
        {project.locale === 'fr' ? 'Plusieurs tailles' : 'Multiple sizes'}
        <small>
          {project.locale === 'fr' ? 'Page actuelle' : 'Current page'} ·{' '}
          {project.locale === 'fr' ? 'Lot' : 'Batch'}
        </small>
      </button>
      {open && createPortal(<Batch {...props} kind={kind} close={() => show(false)} />, document.body)}
    </>
  )
}

function Batch({ project, page, kind, reflow, close }: Props & { kind: ImageKind; close: () => void }) {
  const rights = usePolicy()
  const rightsRef = useRef(rights)
  rightsRef.current = rights
  const fr = project.locale === 'fr'
  const source = project.pages[page]
  // Distinct pixel dimensions, even when a custom size matches a built-in.
  const sizes = useMemo(() => {
    const seen = new Set<string>()
    return [project.format, ...(Object.keys(formats) as Format[])].filter((size) => {
      const id = formatInfo(size).slice(0, 2).join('x')
      if (seen.has(id)) return false
      seen.add(id)
      return true
    })
  }, [project.format])
  const pages = useMemo(
    () =>
      new Map(
        sizes.map((size) => {
          const next =
            size === project.format
              ? source
              : (reflowEditorial(source, project.format, size) ??
                reflow?.(source, project.format, size) ??
                source)
          return [size, next]
        }),
      ),
    [sizes, source, project.format, reflow],
  )
  const [selection, choose] = useState(sizes.slice(0, 3))
  const [jobs, update] = useState<ImageJob[]>([])
  const [error, fail] = useState('')
  const queue = useRef<ReturnType<typeof createImageQueue> | null>(null)
  const saving = jobs.some((j) => j.state === 'saving')
  const running = jobs.some((j) => j.state === 'rendering' || j.state === 'queued')
  const ready = jobs.filter((j) => j.state === 'ready').length
  const delivered = jobs.filter((j) => j.state === 'saved' || j.state === 'shared').length
  const panel = useRef<HTMLDivElement>(null)
  // A native save picker may deliver Escape to the enclosing modal. Retain
  // its state until the handoff has completed or the user cancels the picker.
  useEffect(() => {
    const modal = panel.current?.closest('dialog')
    if (!saving || !modal) return
    const prevent = (event: Event) => event.preventDefault()
    modal.addEventListener('cancel', prevent)
    return () => modal.removeEventListener('cancel', prevent)
  }, [saving])
  useEffect(
    () => () => {
      queue.current?.dispose()
      queue.current = null
    },
    [],
  )
  function check(archive = false) {
    const current = rightsRef.current
    if (
      !current.enabled('control.size') ||
      !current.exportable(kind, 1) ||
      (archive && !current.exportable('zip', 1))
    )
      throw Error(fr ? 'Vérifiez votre offre.' : 'Check your plan.')
  }
  function run() {
    if (queue.current || !selection.length) return
    queue.current = createImageQueue(
      selection,
      async (size) => {
        check()
        const doc = {
          ...project,
          format: size,
          pages: project.pages.map((p, i) => (i === page ? pages.get(size)! : p)),
        }
        const file = await imageFile(doc, page, kind, rightsRef.current.plan)
        check()
        return file
      },
      update,
    )
    void queue.current.run()
  }
  async function save(size?: Format) {
    fail('')
    const send = async (files: ImageFile[]) => {
      let { blob, filename } = files[0]
      if (!size) {
        const { zipSync } = await import('fflate')
        const entries: Record<string, Uint8Array> = {}
        for (const file of files) entries[file.filename] = new Uint8Array(await file.blob.arrayBuffer())
        blob = new Blob([new Uint8Array(zipSync(entries, { level: 0 }))], { type: 'application/zip' })
        filename = 'studio-' + project.locale + '-' + (page + 1) + '-' + kind + '-sizes.zip'
      }
      await prepareMarks(project, page)
      check(!size)
      if (!queue.current) return 'cancelled' as const
      return saveBlob(blob, filename)
    }
    try {
      await queue.current?.save(send, size)
    } catch (e) {
      fail(e instanceof Error ? e.message : fr ? 'Enregistrement impossible.' : 'Unable to save.')
    }
  }
  function reset() {
    queue.current?.dispose()
    queue.current = null
    update([])
    fail('')
  }
  const title = fr ? 'Exporter plusieurs tailles' : 'Export multiple sizes'
  return (
    <Dialog
      title={title}
      close={() => {
        if (!saving) {
          reset()
          close()
        }
      }}
      width={570}
    >
      <div className="eq" ref={panel} lang={project.locale}>
        <div className="eq-summary">
          <b>
            {kind === 'jpg' ? 'JPEG' : kind === 'webp' ? 'WebP' : 'PNG'} · Page {page + 1}
          </b>
          <span role="status">
            {jobs.length
              ? delivered && !running && !ready && !saving
                ? delivered + ' / ' + jobs.length + (fr ? ' terminés' : ' complete')
                : ready + ' / ' + jobs.length + (fr ? ' prêts' : ' ready')
              : fr
                ? 'Choisissez les tailles'
                : 'Select sizes'}
          </span>
        </div>
        {kind === 'webp' && <WebHint project={project} />}
        <div className={'eq-list' + (jobs.length ? ' eq-jobs' : '')}>
          {(jobs.length ? jobs.map((j) => j.size) : sizes).map((size) => {
            const [w, h, label] = formatInfo(size)
            const name = fr ? (sizesFr[size] ?? 'Sur mesure') : label
            const job = jobs.find((j) => j.size === size)
            const selected = selection.includes(size)
            const preview = (
              <span className="eq-proof" aria-hidden="true">
                <Preview
                  p={pages.get(size)!}
                  format={size}
                  lang={project.locale}
                  scale={Math.min(0.22, 150 / Math.max(w, h))}
                />
              </span>
            )
            const info = (
              <span className="eq-info">
                <strong>{name}</strong>
                <small>
                  {w} × {h} px
                </small>
              </span>
            )
            if (!job)
              return (
                <button
                  key={size}
                  aria-pressed={selected}
                  onClick={() =>
                    choose((prev) => (selected ? prev.filter((s) => s !== size) : [...prev, size]))
                  }
                >
                  {preview}
                  {info}
                  {selected && <Check size={16} />}
                </button>
              )
            const cancel = job.state === 'queued' || job.state === 'rendering'
            const retry = job.state === 'failed' || job.state === 'cancelled'
            const action = cancel
              ? fr
                ? 'Annuler'
                : 'Cancel'
              : retry
                ? fr
                  ? 'Réessayer'
                  : 'Retry'
                : fr
                  ? 'Enregistrer'
                  : 'Save'
            return (
              <div key={size} className="eq-job" data-size={size} data-state={job.state}>
                {preview}
                {info}
                <span className="eq-state">{labels[job.state][fr ? 1 : 0]}</span>
                {(cancel || retry || job.state === 'ready') && (
                  <button
                    aria-label={action + ' ' + name}
                    title={action + ' ' + name}
                    disabled={saving}
                    onClick={() => {
                      if (cancel) queue.current?.cancel(size)
                      else if (retry) void queue.current?.retry(size)
                      else void save(size)
                    }}
                  >
                    {cancel ? <X /> : retry ? <RotateCcw /> : <Download />}
                    <span>{action}</span>
                  </button>
                )}
                {job.state === 'failed' && (
                  <small role="alert">
                    {fr
                      ? 'Vérifiez la mise en page et le format, puis réessayez.'
                      : job.error || 'Check the layout and retry.'}
                  </small>
                )}
              </div>
            )
          })}
        </div>
        {error && <small role="alert">{error}</small>}
        {(ready > 0 || running) && (
          <small className="eq-note">
            {fr ? 'Enregistrez vos images avant de fermer.' : 'Save your images before closing.'}
          </small>
        )}
        <div className="eq-actions">
          {!jobs.length ? (
            <button className="sb dark" disabled={!selection.length} onClick={run}>
              {fr ? 'Préparer' : 'Prepare'} ({selection.length})
            </button>
          ) : (
            <>
              <button className="sb" disabled={saving || running} onClick={reset}>
                {fr ? 'Modifier les tailles' : 'Edit sizes'}
              </button>
              {ready > 0 && rights.exportable('zip', 1) && (
                <button className="sb dark" disabled={saving || running} onClick={() => void save()}>
                  {fr ? 'Enregistrer le ZIP' : 'Save ZIP'} ({ready})
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </Dialog>
  )
}
