import type { Format } from '../projects/model.ts'

export type ImageKind = 'png' | 'jpg' | 'webp'
export type ImageFile = { blob: Blob; filename: string }
export type JobState =
  'queued' | 'rendering' | 'cancelled' | 'failed' | 'ready' | 'saving' | 'saved' | 'shared'
export type ImageJob = {
  size: Format
  state: JobState
  error?: string
  file?: ImageFile | ImageFile[]
}
type Render = (size: Format, current: () => boolean) => Promise<ImageFile | ImageFile[]>
type Save = (files: ImageFile[]) => Promise<'saved' | 'shared' | 'cancelled'>

// One worker per open batch. A cancellation invalidates the exact in-flight
// attempt. Canvas encoding can still finish, but its output cannot be saved.
export function createImageQueue(sizes: Format[], render: Render, changed: (jobs: ImageJob[]) => void) {
  let jobs: ImageJob[] = [...new Set(sizes)].map((size) => ({ size, state: 'queued' }))
  let live = true
  let active = false
  let saving = false
  function put(next: ImageJob) {
    jobs = jobs.map((j) => (j.size === next.size ? next : j))
    if (live) changed(jobs)
  }
  async function run() {
    if (active || !live) return
    active = true
    try {
      while (live) {
        const pending = jobs.find((j) => j.state === 'queued')
        if (!pending) break
        const size = pending.size
        const attempt: ImageJob = { size, state: 'rendering' }
        put(attempt)
        try {
          const current = () => live && jobs.includes(attempt)
          const file = await render(size, current)
          if (current()) put({ size, state: 'ready', file })
        } catch (error) {
          if (live && jobs.includes(attempt))
            put({ size, state: 'failed', error: error instanceof Error ? error.message : '' })
        }
      }
    } finally {
      active = false
    }
  }
  return {
    run,
    cancel(size: Format) {
      const job = jobs.find((j) => j.size === size)
      if (live && job && (job.state === 'queued' || job.state === 'rendering'))
        put({ size, state: 'cancelled' })
    },
    retry(size: Format) {
      const job = jobs.find((j) => j.size === size)
      if (!live || !job || (job.state !== 'failed' && job.state !== 'cancelled')) return
      put({ size, state: 'queued' })
      return run()
    },
    async save(save: Save, size?: Format) {
      if (!live || saving) return
      const ready = jobs.filter((j) => j.state === 'ready' && (size === undefined || j.size === size))
      if (!ready.length) return
      saving = true
      for (const j of ready) put({ ...j, state: 'saving' })
      try {
        const state = await save(ready.flatMap((j) => j.file!))
        if (live) for (const j of ready) put(state === 'cancelled' ? j : { size: j.size, state })
      } catch (e) {
        if (live) for (const j of ready) put(j)
        throw e
      } finally {
        saving = false
      }
    },
    dispose() {
      live = false
      jobs = []
    },
  }
}
