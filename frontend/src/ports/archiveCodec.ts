import { strToU8, unzipSync, zipSync } from 'fflate'

export const projectExtension = '.verso'
export const packExtension = '.versopack'
export const workspaceExtension = '.verso-workspace.zip'
export const projectMime = 'application/vnd.verso.project+zip'
export const packMime = 'application/vnd.verso.pack+zip'
export const workspaceMime = 'application/vnd.verso.workspace+zip'
export const nativeVersion = 1
export type InventoryRow = { path: string; size: number; sha256: string; type: string; name?: string }
export type Payload = Record<string, Uint8Array>
const formats = {
  project: { extension: projectExtension, mime: projectMime },
  pack: { extension: packExtension, mime: packMime },
  workspace: { extension: workspaceExtension, mime: workspaceMime },
}
type Kind = keyof typeof formats
export const jsonBytes = (value: unknown) => strToU8(JSON.stringify(value))
const utf8 = new TextDecoder('utf-8', { fatal: true })
export const parseJSON = (bytes: Uint8Array) => JSON.parse(utf8.decode(bytes))
export async function hash(data: Uint8Array) {
  const bytes =
    data.buffer instanceof ArrayBuffer ? (data as Uint8Array<ArrayBuffer>) : new Uint8Array(data)
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
}
export class InvalidVersoFile extends Error {
  constructor(){
    super('Invalid or damaged Verso file')
    this.name='InvalidVersoFile'
  }
}
function check(ok: unknown): asserts ok {
  if (!ok) throw new InvalidVersoFile()
}
const types: Record<string, string> = {
  json: 'application/json',
  md: 'text/markdown',
  txt: 'text/plain',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  glb: 'model/gltf-binary',
  gltf: 'model/gltf+json',
  mp4: 'video/mp4',
  wav: 'audio/wav',
  [projectExtension.slice(1)]: projectMime,
}
export function fileType(path: string) {
  const ext = path.split('.').pop()!.toLowerCase()
  check(Object.hasOwn(types, ext))
  return types[ext]
}
// The workspace format is deliberately a separate allowlisted envelope,
// not a pack, an installation snapshot, or an arbitrary filesystem ZIP.
const workspaceMedia=new Set([
  'image/jpeg','image/png','image/webp','image/svg+xml','audio/wav','audio/mpeg',
  'audio/flac','audio/ogg','video/mp4','video/webm','model/gltf-binary','model/gltf+json',
])
export const workspaceMediaType=(value:unknown):value is string=>typeof value==='string'&&workspaceMedia.has(value)
function workspaceMember(row:InventoryRow){
  check(row&&typeof row.path==='string'&&row.name===undefined&&Object.keys(row).length===4)
  if(row.path==='workspace.json'||/^brands\/[\w-]{1,64}\.json$/.test(row.path))check(row.type==='application/json')
  else if(/^projects\/[\w-]{1,64}\.verso$/.test(row.path))check(row.type===projectMime)
  else check(/^media\/[a-f0-9]{64}$/.test(row.path)&&row.path==='media/'+row.sha256&&workspaceMediaType(row.type))
}
export async function seal(kind: Kind, meta: object, payload: Payload, rows?: InventoryRow[]) {
  const files =
    rows ??
    (await Promise.all(
      Object.entries(payload).map(async ([path, data]) => ({
        path,
        size: data.length,
        sha256: await hash(data),
        type: fileType(path),
      })),
    ))
  if(kind==='workspace'){
    check(Object.keys(meta).length===1&&(meta as {scope?:unknown}).scope==='local-workspace-copy'&&
      Object.hasOwn(payload,'workspace.json')&&files.length===Object.keys(payload).length)
    const paths=new Set(Object.keys(payload))
    for(const row of files){
      workspaceMember(row)
      check(paths.delete(row.path)&&payload[row.path].length===row.size&&await hash(payload[row.path])===row.sha256)
    }
  }
  const manifest = jsonBytes({ ...meta, format: 'verso.' + kind, version: nativeVersion, files })
  check(
    manifest.length <= 512 * 1024 &&
      files.length <= 1022 &&
      Object.values(payload).reduce((sum, value) => sum + value.length, manifest.length + 64) <=
        256 << 20,
  )
  const bytes = zipSync(
    { ...payload, 'manifest.json': manifest, 'manifest.sha256': strToU8(await hash(manifest)) },
    { level: 0 },
  )
  check(bytes.length <= 256 << 20)
  return new Blob([new Uint8Array(bytes)], { type: formats[kind].mime })
}
// One budget per outer file, including expanded starter documents. Preflight
// the entire directory before inflating any entry. Never extract to disk.
export type Budget = { bytes: number; entries: number }
export async function unpack(
  file: Blob,
  kind: Kind,
  budget: Budget = { bytes: 256 << 20, entries: 1024 },
) {
  if ('name' in file)
    check(typeof file.name === 'string' && file.name.toLowerCase().endsWith(kind==='workspace'?'.zip':formats[kind].extension))
  check(file.size >= 22 && file.size <= 256 << 20)
  const input = new Uint8Array(await file.arrayBuffer())
  const names = new Set<string>()
  const sizes = new Map<string, number>()
  const view = new DataView(input.buffer)
  const end = input.length - 22
  check(
    view.getUint32(end, true) === 0x06054b50 &&
      view.getUint16(end + 20, true) === 0 &&
      view.getUint32(end + 4, true) === 0 &&
      view.getUint16(end + 8, true) === view.getUint16(end + 10, true),
  )
  let central = view.getUint32(end + 16, true)
  check(central + view.getUint32(end + 12, true) === end)
  let offset = 0
  unzipSync(input, {
    filter: (e) => {
      const path = e.name
      const local = view.getUint32(central + 42, true)
      check(
        view.getUint32(central, true) === 0x02014b50 &&
          local === offset &&
          view.getUint32(local, true) === 0x04034b50,
      )
      const start = local + 30 + view.getUint16(local + 26, true)
      check(
        view.getUint16(central + 8, true) === view.getUint16(local + 6, true) &&
          view.getUint32(central + 16, true) === view.getUint32(local + 14, true),
      )
      check(
        utf8.decode(input.subarray(local + 30, start)) === path &&
          !(view.getUint16(local + 6, true) & 9) &&
          view.getUint16(local + 8, true) === e.compression &&
          view.getUint32(local + 18, true) === e.size &&
          view.getUint32(local + 22, true) === e.originalSize,
      )
      offset = start + view.getUint16(local + 28, true) + e.size
      central +=
        46 +
        view.getUint16(central + 28, true) +
        view.getUint16(central + 30, true) +
        view.getUint16(central + 32, true)
      check(
        /^(?:[\w-][\w.-]{0,119}\/){0,10}[\w-][\w.-]{0,127}$/.test(path) &&
          !Object.hasOwn(Object.prototype, path) &&
          !names.has(path),
      )
      check(
        --budget.entries >= 0 &&
          (budget.bytes -= e.originalSize) >= 0 &&
          e.originalSize > 0 &&
          e.originalSize <= Math.max(65536, e.size * 100) &&
          ((e.compression === 0 && e.size === e.originalSize) || e.compression === 8) &&
          [0, 0x8000].includes((e.attrs >>> 16) & 0xf000),
      )
      if (path === 'manifest.json') check(e.originalSize <= 512 * 1024)
      else if (path === 'manifest.sha256') check(e.originalSize === 64)
      else if (path.endsWith('.json')) check(e.originalSize <= 16 << 20)
      else if (kind === 'pack' && !path.endsWith(projectExtension)) check(e.originalSize <= 32 << 20)
      names.add(path)
      sizes.set(path, e.originalSize)
      return false
    },
  })
  check(
    central === end &&
      offset === view.getUint32(end + 16, true) &&
      names.delete('manifest.json') &&
      names.delete('manifest.sha256'),
  )
  const files = unzipSync(input)
  const manifest = files['manifest.json']
  check(utf8.decode(files['manifest.sha256']) === (await hash(manifest)))
  const info = parseJSON(manifest)
  check(
    info?.format === 'verso.' + kind &&
      info.version === nativeVersion &&
      Array.isArray(info.files) &&
      info.files.length === names.size,
  )
  for (const row of info.files as InventoryRow[]) {
    check(
      names.delete(row.path) &&
        row.size === sizes.get(row.path) &&
        row.size === files[row.path].length &&
        row.sha256 === (await hash(files[row.path])),
    )
    if(kind==='workspace')workspaceMember(row)
    else if (kind === 'project' && row.path.startsWith('media/'))
      check(/^(audio|video|model|image)\/[\w.+-]+(?:;[\w=., -]+)?$/.test(row.type))
    else check(row.type === fileType(row.path) && (kind === 'pack' || row.type === 'application/json'))
    if (row.name !== undefined) check(typeof row.name === 'string' && row.name.length <= 255)
    const bytes = files[row.path]
    if (row.type === 'application/json') parseJSON(bytes)
    if (row.type.startsWith('text/')) check(!utf8.decode(bytes).includes('\0'))
    if (kind === 'pack' || (kind==='workspace'&&row.path.startsWith('media/'))) {
      const signature = (offset: number, ...expected: number[]) =>
        expected.every((v, i) => bytes[offset + i] === v)
      switch (row.type) {
        case 'image/png':
          check(signature(0, 137, 80, 78, 71, 13, 10, 26, 10))
          break
        case 'image/jpeg':
          check(signature(0, 255, 216, 255))
          break
        case 'image/webp':
          check(signature(0, 82, 73, 70, 70) && signature(8, 87, 69, 66, 80))
          break
        case 'video/mp4':
          check(signature(4, 102, 116, 121, 112))
          break
        case 'model/gltf-binary':
          check(signature(0, 103, 108, 84, 70))
          break
        case 'audio/wav':
          check(signature(0, 82, 73, 70, 70) && signature(8, 87, 65, 86, 69))
          break
      }
    }
  }
  if(kind==='workspace')check(Object.hasOwn(files,'workspace.json')&&info.scope==='local-workspace-copy'&&Object.keys(info).length===4)
  delete files['manifest.json']
  delete files['manifest.sha256']
  return { info, files, budget }
}
