import * as codec from './archiveCodec.ts'
export * from './archiveCodec.ts'
type Work = { signal?: AbortSignal; progress?: (step: 'reading' | 'verified') => void }
type Args = Parameters<typeof codec.unpack> | Parameters<typeof codec.seal>
function offload<T>(method: 'seal' | 'unpack', args: Args, work: Work): Promise<T> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./archive.worker.ts', import.meta.url), { type: 'module' })
    function stop() {
      worker.terminate()
      work.signal?.removeEventListener('abort', cancel)
    }
    function cancel() {
      stop()
      reject(work.signal?.reason)
    }
    work.signal?.addEventListener('abort', cancel, { once: true })
    worker.onerror = (e) => {
      stop()
      reject(Error('Archive worker unavailable / Traitement indisponible: ' + e.message))
    }
    worker.onmessage = ({ data }) => {
      stop()
      if (data.error) reject(data.invalidFile?new codec.InvalidVersoFile():Error(data.error))
      else resolve(data.value)
    }
    try {
      worker.postMessage({ method, args })
    } catch (e) {
      stop()
      reject(e)
    }
  })
}
export async function unpack(
  file: Blob,
  kind: Parameters<typeof codec.unpack>[1],
  budget: codec.Budget = { bytes: 256 << 20, entries: 1024 },
  work: Work = {},
) {
  work.signal?.throwIfAborted()
  work.progress?.('reading')
  const result =
    typeof Worker !== 'undefined' && file.size >= 512 * 1024
      ? await offload<Awaited<ReturnType<typeof codec.unpack>>>('unpack', [file, kind, budget], work)
      : await codec.unpack(file, kind, budget)
  work.signal?.throwIfAborted()
  Object.assign(budget, result.budget)
  work.progress?.('verified')
  return { ...result, budget }
}
export async function seal(...args: Parameters<typeof codec.seal>) {
  if (typeof Worker !== 'undefined' && Object.values(args[2]).some((f) => f.length >= 512 * 1024))
    return offload<Blob>('seal', args, {})
  return codec.seal(...args)
}
