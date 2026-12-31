import type { Handoff } from '../ports/host.ts'
import { desktop, invoke, native } from './wails.ts'
import { base64 } from './blob.ts'

// Base64 plus the JSON envelope stays below the Wails 512 KiB chunk threshold.
const chunkSize = 360 * 1024

export async function saveBlob(blob: Blob, filename: string): Promise<Handoff> {
  if (!native) {
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = filename
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
    return 'saved'
  }
  if (!(await invoke<boolean>('Begin', filename, blob.size))) return 'cancelled'
  try {
    for (let offset = 0; offset < blob.size; offset += chunkSize) {
      const data = await base64(blob.slice(offset, offset + chunkSize))
      await invoke<void>('Append', offset, data)
    }
    return await invoke<Handoff>('Finish')
  } catch (error) {
    await invoke<void>('Abort').catch(() => undefined)
    throw error
  }
}

export async function desktopVideoAvailable() {
  return desktop && await invoke<boolean>('DesktopVideoAvailable').catch(() => false)
}

// Desktop-only fallback. The Go bridge owns the save picker and destination.
// Await every chunk and frame to bound memory and keep cancellation ordered.
export async function encodeDesktopVideo(
  name: string, width: number, height: number, frames: number, fps: number,
  render: (send: (index: number, png: Blob) => Promise<void>) => Promise<void>,
  signal?: AbortSignal,
  audio?: { channels: number; blocks: Iterable<Blob> },
): Promise<Handoff> {
  if (!desktop) throw Error('The desktop encoder is unavailable.')
  if (signal?.aborted) return 'cancelled'
  const started = audio
    ? await invoke<boolean>('BeginVideoWithAudio', name, width, height, frames, fps, audio.channels)
    : await invoke<boolean>('BeginVideo', name, width, height, frames, fps)
  if (!started) return 'cancelled'
  let finished = false
  try {
    if (audio) {
      let offset = 0
      for (const block of audio.blocks) {
        signal?.throwIfAborted()
        await invoke<void>('AppendVideoAudio', offset, await base64(block))
        offset += block.size
      }
    }
    await render(async (index, png) => {
      for (let start = 0; start < png.size; start += chunkSize) {
        signal?.throwIfAborted()
        const data = await base64(png.slice(start, start + chunkSize))
        await invoke<void>('AppendVideo', index, start, data)
      }
      signal?.throwIfAborted()
      await invoke<void>('CommitFrame', index)
    })
    signal?.throwIfAborted()
    await invoke<void>('FinishVideo')
    finished = true
    return 'saved'
  } catch (error) {
    if (signal?.aborted) return 'cancelled'
    throw error
  } finally {
    if (!finished) await invoke<void>('AbortVideo').catch(() => undefined)
  }
}

// The host holds one open input stream. A resume probe and an OS file-open
// event may arrive together, so never interleave requests for their chunks.
let reading = Promise.resolve()
export function incomingFile(pick: boolean, guard: () => void) {
  const next = reading.then(() => {
    guard()
    return readIncoming(pick)
  })
  reading = next.then(() => {}, () => {})
  return next
}

async function readIncoming(pick: boolean) {
  const name=await invoke<string>('IncomingFile',pick)
  if(!name)return
  const parts:BlobPart[]=[]
  let total=0
  while(true){
    const data=await invoke<string>('IncomingChunk')
    if(!data)break
    const part=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
    total+=part.length
    if(total>256<<20)throw Error('Verso file exceeds 256 MiB')
    parts.push(part)
  }
  return new File(parts,name)
}

export type VideoReceipt = { id: string; name: string; size: number }

function checkReceiptID(id: string) {
  if (!desktop || typeof id !== 'string' || !/^[A-Za-z0-9_-]+$/.test(id))
    throw Error('Invalid desktop video reference')
}

export async function takeVideoReceipt(): Promise<VideoReceipt> {
  if (!desktop) throw Error('Desktop only')
  const receipt = await invoke<VideoReceipt>('TakeVideoReceipt')
  checkReceiptID(receipt?.id)
  if (
    typeof receipt.name !== 'string' ||
    !/^[^/\\\x00-\x1f]+\.mp4$/i.test(receipt.name) ||
    !Number.isSafeInteger(receipt.size) ||
    receipt.size <= 0
  ) throw Error('Invalid desktop video receipt')
  return receipt
}

export async function openSavedVideo(id: string, folder: boolean) {
  checkReceiptID(id)
  await invoke<void>('OpenSavedVideo', id, folder)
}
