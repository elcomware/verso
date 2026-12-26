import { Download, Eye, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { deliver } from './export'
import { Preview } from './Preview'
import { request } from './project'
import { type Project, type Summary } from './model'

// Read the persisted revision. The editor keeps its own undo stack and mutable selection.
export function MasterPreview({ item, notify }: { item: Summary; notify: (message: string) => void }) {
  const [project, set] = useState<Project>()
  const [index, select] = useState(0)
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (project) dialog.current?.showModal()
  }, [project])
  async function preview() {
    wait(true)
    try {
      const doc = await request<Project>('/' + item.id)
      select(0)
      warn('')
      set(doc)
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Unable to preview template.')
    } finally {
      wait(false)
    }
  }
  async function download(doc: Project) {
    wait(true)
    try {
      await deliver(doc, index, 'json', () => {})
    } catch (e) {
      warn(e instanceof Error ? e.message : 'Unable to export template.')
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <button
        title={'Preview ' + item.name + ' as template'}
        disabled={busy}
        onClick={() => void preview()}
      >
        <Eye />
      </button>
      {project &&
        createPortal(
          <dialog
            className="master-preview"
            aria-label="Saved template"
            ref={dialog}
            onClose={() => set(undefined)}
          >
            <header>
              <strong>{project.name}</strong>
              <button title="Close template preview" onClick={() => dialog.current?.close()}>
                <X />
              </button>
            </header>
            <Preview p={project.pages[index]} format={project.format} lang={project.locale} scale={0.65} />
            <footer>
              <small>v{project.revision}</small>
              {project.pages.length > 1 && (
                <select
                  aria-label="Template page"
                  onChange={(e) => select(Number(e.target.value))}
                  value={index}
                >
                  {project.pages.map((pg, i) => (
                    <option key={pg.id} value={i}>
                      Page {i + 1}
                    </option>
                  ))}
                </select>
              )}
              <button disabled={busy} onClick={() => void download(project)}>
                <Download />
                Export template
              </button>
            </footer>
            {error && <small role="alert">{error}</small>}
          </dialog>,
          document.body,
        )}
    </>
  )
}
