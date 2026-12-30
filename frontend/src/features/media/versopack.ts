import {validComponent} from './component.ts'
import {inspect} from '../video/models/source.ts'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { prepareImage } from './mediaFiles.ts'
import { builtInFace } from '../typography/faces.ts'
import type {
  Bundle,
  CreativeAsset,
  Entry,
  Installed,
  PackManifest,
  Representation,
  Recipe,
} from '../../ports/creative'

const limit = 64 * 1024 * 1024
const identifier = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,79}$/
const path = /^(?:[a-zA-Z0-9_-]+\/){0,5}[a-zA-Z0-9_-][\w.-]{0,120}$/
function check(ok: unknown): asserts ok {
  if (!ok) throw Error('Invalid or incomplete Verso pack')
}
const label = (v: unknown) =>
  typeof v === 'string' && v.trim() && v.length <= 512 && !/[\x00-\x1f]/.test(v)
const list = (v: unknown) => Array.isArray(v) && v.length <= 100 && v.every(label)
const keys = (obj: object, allowed: string) =>
  Object.keys(obj).every((k) => allowed.split(' ').includes(k))
const decode = (data: Uint8Array) => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(data))
export async function hash(data: Uint8Array<ArrayBuffer>) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', data)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
}
function representation(r: Representation) {
  check(
    r &&
      label(r.file) &&
      path.test(r.file) &&
      typeof r.sha256 === 'string' &&
      /^[a-f0-9]{64}$/.test(r.sha256),
  )
  const formats: Record<string, RegExp> = {
    'image/jpeg': /\.jpe?g$/i,
    'image/png': /\.png$/i,
    'image/webp': /\.webp$/i,
    'image/svg+xml': /\.svg$/i,
    'audio/wav': /\.wav$/i,
    'model/gltf-binary': /\.glb$/i,
    'model/gltf+json': /\.gltf$/i,
    'application/json': /\.json$/i,
  }
  check(typeof r.mime === 'string' && Object.hasOwn(formats, r.mime) && formats[r.mime].test(r.file))
  check(
    r.durationMs === undefined &&
      [r.width, r.height].every(
        (n) => n === undefined || (Number.isSafeInteger(n) && n > 0 && n <= 32768),
      ),
  )
}
function validate(m: PackManifest) {
  check(
    m?.schema === 1 &&
      m.plan === 'free' &&
      label(m.id) &&
      identifier.test(m.id) &&
      Number.isSafeInteger(m.version) &&
      m.version > 0 &&
      label(m.source) &&
      label(m.license) &&
      (m.provenance === undefined || label(m.provenance)) &&
      keys(m, 'schema plan id version source license provenance assets') &&
      Array.isArray(m.assets) &&
      m.assets.length > 0 &&
      m.assets.length <= 100,
  )
  const dependencies = new Map<string, string[]>()
  for (const a of m.assets) {
    check(
      keys(
        a,
        'id names keywords category type dependencies role subject faceVisibility orientation descriptions copySpace palette thumbnail preview editable file mime sha256 width height durationMs',
      ) &&
        label(a.id) &&
        identifier.test(a.id) &&
        !dependencies.has(a.id) &&
        label(a.category) &&
        label(a.names?.en) &&
        label(a.names?.fr) &&
        list(a.keywords?.en) &&
        list(a.keywords?.fr) &&
        list(a.dependencies) &&
        [a.role, a.subject, a.orientation, a.faceVisibility, a.copySpace].every(
          (v) => v === undefined || label(v),
        ) &&
        [a.editable, a.palette].every((v) => v === undefined || list(v)) &&
        (!a.descriptions || (label(a.descriptions.en) && label(a.descriptions.fr))),
    )
    check(
      keys(a.names, 'en fr') &&
        keys(a.keywords, 'en fr') &&
        (a.descriptions === undefined || keys(a.descriptions, 'en fr')) &&
        new Set(a.dependencies).size === a.dependencies.length,
    )
    representation(a)
    for (const r of [a.thumbnail, a.preview])
      if (r !== undefined) {
        check(r && keys(r, 'file mime sha256 width height'))
        representation(r)
      }
    dependencies.set(a.id, a.dependencies)
  }
  const done = new Set<string>()
  function visit(id: string, stack = new Set<string>()) {
    if (done.has(id)) return
    check(!stack.has(id) && dependencies.has(id))
    stack.add(id)
    for (const child of dependencies.get(id)!) visit(child, stack)
    stack.delete(id)
    done.add(id)
  }
  for (const id of dependencies.keys()) visit(id)
}
function recipe(meta: CreativeAsset, data: Uint8Array) {
  check(meta.mime === 'application/json' && meta.file.endsWith('.json') && data.length <= 16384)
  const value = decode(data)
  if (meta.type === 'palette')
    check(
      keys(value, 'ink paper accent') &&
        [value.ink, value.paper, value.accent].every(
          (c) => typeof c === 'string' && /^#[a-f0-9]{6}$/i.test(c),
        ),
    )
  else
    check(
      meta.type === 'typography' &&
        keys(value, 'font heading') &&
        typeof value.font === 'string' &&
        builtInFace(value.font) &&
        (value.heading === undefined ||
          (typeof value.heading === 'string' && builtInFace(value.heading))),
    )
  return value
}
// Owner handoffs are intake data, never distribution grants. Keep the draft
// metadata independent of filenames and never infer animation from a still.
async function intake(
  raw: Record<string, any>,
  files: Record<string, Uint8Array>,
  names: Set<string>,
): Promise<PackManifest> {
  check(
    raw.schema === undefined &&
      label(raw.pack_id) &&
      Array.isArray(raw.assets) &&
      raw.assets.length <= 100,
  )
  const editorial = raw.schema_version === '0.1-draft'
  if (editorial)
    check(raw.status === 'candidate-review' && raw.rights_status === 'pending-distribution-review')
  const assets: CreativeAsset[] = []
  for (const row of raw.assets) {
    const file =
      row.file ??
      row.files?.original ??
      row.files?.source ??
      row.files?.main ??
      row.files?.svg ??
      row.files?.png ??
      row.files?.json
    check(typeof file === 'string' && names.has(file))
    const data = files[file]
    if (editorial)
      check(
        row.size_bytes === data.length &&
          row.sha256 &&
          row.mime_type === 'image/png' &&
          row.provenance === 'ai-generated' &&
          row.rights_status === raw.rights_status,
      )
    function infer(name: string) {
      const extension = name.split('.').pop()?.toLowerCase()
      return new Map([
        ['jpg', 'image/jpeg'],
        ['jpeg', 'image/jpeg'],
        ['png', 'image/png'],
        ['webp', 'image/webp'],
        ['svg', 'image/svg+xml'],
        ['json', 'application/json'],
      ]).get(extension ?? '')
    }
    const mime = row.mime_type ?? row.mime ?? infer(file)
    const type =
      mime === 'application/json'
        ? (row.type ?? row.asset_type)
        : row.category === 'background'
          ? 'background'
          : 'image'
    const asset: CreativeAsset = {
      id: row.id ?? row.asset_id,
      file,
      type,
      mime,
      category: row.category,
      names: { en: row.name_en ?? row.name?.en, fr: row.name_fr ?? row.name?.fr },
      keywords: { en: row.tags_en ?? row.keywords?.en ?? [], fr: row.tags_fr ?? row.keywords?.fr ?? [] },
      dependencies: row.dependencies ?? [],
      sha256: row.sha256 ?? (await hash(new Uint8Array(data))),
      width: row.dimensions?.width,
      height: row.dimensions?.height,
      orientation: row.orientation,
      faceVisibility: row.face_visibility,
      subject: row.subject,
      role: row.roles?.join(' '),
      palette: row.colors,
      copySpace: row.copy_space,
      editable: row.editable_properties ?? (row.editability ? [row.editability] : []),
    }
    if (row.description_en) asset.descriptions = { en: row.description_en, fr: row.description_fr }
    for (const key of ['preview', 'thumbnail'] as const) {
      const name = row.files?.[key] ?? row[key]
      if (!name || name === file) continue
      check(typeof name === 'string' && names.has(name))
      const mime = infer(name)
      check(mime)
      asset[key] = { file: name, mime, sha256: await hash(new Uint8Array(files[name])) }
    }
    assets.push(asset)
  }
  names.delete('README.md')
  return {
    schema: 1,
    plan: 'free',
    id: raw.pack_id,
    version: 1,
    license: 'pending-distribution-review',
    source: raw.provenance?.provider ?? raw.name_en ?? raw.pack_id,
    provenance: editorial
      ? [raw.provenance.method, raw.provenance.created, raw.provenance.notes].join(' · ')
      : 'Local intake',
    assets,
  }
}
export async function readPack(file: Blob): Promise<Bundle> {
  check(file.size > 0 && file.size <= limit)
  const names = new Set<string>()
  let total = 0
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (e) => {
      total += e.originalSize
      check(
        path.test(e.name) &&
          !names.has(e.name) &&
          names.size < 302 &&
          total <= limit &&
          e.originalSize > 0 &&
          e.originalSize <= 20 * 1024 * 1024 &&
          ((e.compression === 0 && e.originalSize === e.size) || e.compression === 8) &&
          ((e.attrs >>> 16) & 0xf000) !== 0xa000 &&
          e.originalSize <= Math.max(65536, e.size * 100) &&
          !Object.hasOwn(Object.prototype, e.name),
      )
      names.add(e.name)
      return true
    },
  })
  check(names.delete('manifest.json') && files['manifest.json'].length <= 256 * 1024)
  if (names.delete('manifest.sha256'))
    check(
      new TextDecoder().decode(files['manifest.sha256']) ===
        (await hash(new Uint8Array(files['manifest.json']))),
    )
  const raw = decode(files['manifest.json'])
  const manifest: PackManifest = raw.pack_id ? await intake(raw, files, names) : raw
  validate(manifest)
  const blobs = new Map<string, Blob>(),
    assets: Entry[] = []
  const used = new Set<string>()
  async function content(r: Representation) {
    check(
      label(r.file) &&
        names.has(r.file) &&
        typeof r.sha256 === 'string' &&
        /^[a-f0-9]{64}$/.test(r.sha256),
    )
    const data = new Uint8Array(files[r.file])
    check((await hash(data)) === r.sha256)
    used.add(r.file)
    blobs.set(r.sha256, new Blob([data], { type: r.mime }))
    return data
  }
  async function image(r: Representation) {
    check(['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'].includes(r.mime))
    const data = await content(r)
    if (r.mime === 'image/svg+xml') {
      // Uploads keep sanitized geometry. Packs also retain original bytes,
      // so reject active content even in labels discarded by the sanitizer.
      const xml = new TextDecoder('utf-8', { fatal: true }).decode(data)
      check(
        !/<(?:[\w-]+:)?(?:script|foreignObject|style|image|use)\b|\s(?:on\w+|(?:xlink:)?href|style)\s*=|url\s*\(/i.test(
          xml,
        ),
      )
    }
    const prepared = await prepareImage(new File([data], r.file, { type: r.mime }))
    check(
      prepared.original.type === r.mime &&
        (r.width === undefined || r.width === prepared.width) &&
        (r.height === undefined || r.height === prepared.height),
    )
    return prepared.src
  }
  for (const meta of manifest.assets) {
    const thumb = meta.thumbnail && (await image(meta.thumbnail))
    const sample = meta.preview && (await image(meta.preview))
    if(meta.type==='sound'){
      const data=await content(meta)
      check(meta.mime==='audio/wav'&&data.length>=44&&strFromU8(data.slice(0,4))==='RIFF'&&strFromU8(data.slice(8,12))==='WAVE')
      const {decodeTrack}=await import('../video/motionAudio')
      await decodeTrack(new File([data],meta.file,{type:meta.mime}))
      assets.push({meta,capabilities:['play']})
    }else if(meta.type==='model'){
      const data=await content(meta)
      const info=inspect(data.buffer)
      check(meta.mime===(info.binary?'model/gltf-binary':'model/gltf+json'))
      assets.push({meta,preview:sample??thumb,capabilities:info.clips.length?['place','orbit','animate']:['place','orbit']})
    }else if(meta.type==='component'){
      const data=await content(meta)
      check(meta.mime==='application/json'&&data.length<=256*1024)
      const component=decode(data)
      check(validComponent(component,meta.dependencies))
      assets.push({meta,component,preview:sample??thumb,capabilities:['animate']})
    }else if (meta.type === 'image' || meta.type === 'background') {
      const preview = await image(meta)
      assets.push({ meta, preview, capabilities: ['place'] })
    } else {
      assets.push({
        meta,
        preview: sample ?? thumb,
        recipe: recipe(meta, await content(meta)),
        capabilities: [meta.type === 'palette' ? 'recolor' : 'typeset'],
      })
    }
  }
  check(used.size === names.size)
  return { manifest, assets, blobs }
}
export const shareable = (m: PackManifest) => ['CC0-1.0', 'CC-BY-4.0'].includes(m.license)
export async function writePack({ manifest, blobs }: Bundle) {
  validate(manifest)
  check(shareable(manifest))
  const files: Record<string, Uint8Array> = Object.create(null)
  files['manifest.json'] = strToU8(JSON.stringify(manifest))
  files['manifest.sha256'] = strToU8(await hash(new Uint8Array(files['manifest.json'])))
  for (const a of manifest.assets)
    for (const r of [a, a.thumbnail, a.preview]) {
      if (!r) continue
      const blob = blobs.get(r.sha256)
      check(blob)
      const data = new Uint8Array(await blob.arrayBuffer())
      check((await hash(data)) === r.sha256)
      files[r.file] = data
    }
  const zip = new Uint8Array(zipSync(files, { level: 0 }))
  check(zip.length <= limit)
  return new Blob([zip], { type: 'application/zip' })
}

// A library archive contains only independently verifiable portable packs.
// No profile, account, absolute path, database or directory handle is serialized.
export async function backup(packs: Bundle[]) {
  const files: Record<string, Uint8Array> = {}
  const items: { name: string; sha256: string }[] = []
  let size = 0
  for (const pack of packs) {
    const data = new Uint8Array(await (await writePack(pack)).arrayBuffer())
    size += data.length
    check(size <= limit && items.length < 100)
    const name = items.length + '.versopack'
    files[name] = data
    items.push({ name, sha256: await hash(data) })
  }
  check(items.length)
  files['library.json'] = strToU8(JSON.stringify({ schema: 1, items }))
  const zip = new Uint8Array(zipSync(files, { level: 0 }))
  check(zip.length <= limit)
  return new Blob([zip], { type: 'application/zip' })
}
export async function restore(file: Blob) {
  // Both formats are ZIPs. Identify by their index rather than an extension.
  check(file.size > 0 && file.size <= limit)
  const input = new Uint8Array(await file.arrayBuffer())
  let single = false,
    count = 0
  unzipSync(input, {
    filter: (e) => {
      check(++count <= 302)
      if (e.name === 'manifest.json') single = true
      return false
    },
  })
  if (single) return [await readPack(file)]
  const seen = new Set<string>()
  let size = 0
  const files = unzipSync(input, {
    filter: (e) => {
      size += e.size
      check(
        size <= limit &&
          e.compression === 0 &&
          e.originalSize === e.size &&
          /^(library\.json|\d{1,2}\.versopack)$/.test(e.name) &&
          !seen.has(e.name),
      )
      seen.add(e.name)
      return true
    },
  })
  check(files['library.json']?.length <= 16384)
  const index = decode(files['library.json'])
  check(
    index.schema === 1 &&
      Array.isArray(index.items) &&
      index.items.length &&
      index.items.length + 1 === seen.size,
  )
  const packs: Bundle[] = []
  let expanded = 0
  for (const { name, sha256 } of index.items) {
    check(name === packs.length + '.versopack' && seen.has(name))
    const data = new Uint8Array(files[name])
    check((await hash(data)) === sha256)
    unzipSync(data, {
      filter: (e) => {
        expanded += e.originalSize
        check(expanded <= limit)
        return false
      },
    })
    const pack = await readPack(new Blob([data]))
    check(!packs.some((p) => p.manifest.id === pack.manifest.id))
    packs.push(pack)
  }
  return packs
}

// Resolve dependencies in the installed revision, never by a filesystem path.
// Apply parent properties last so an editable recipe can refine its defaults.
export function styleFor(pack: Installed, id: string): Recipe {
  const entries = new Map(pack.assets.map((a) => [a.meta.id, a]))
  const visited = new Set<string>()
  const style: Recipe = {}
  function add(key: string) {
    if (visited.has(key)) return
    visited.add(key)
    const entry = entries.get(key)
    check(entry)
    entry.meta.dependencies.forEach(add)
    Object.assign(style, entry.recipe)
  }
  add(id)
  return style
}
