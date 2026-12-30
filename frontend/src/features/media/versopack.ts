import { ownerScope } from '../../adapters/ownerScope.ts'
import { validComponent } from './component.ts'
import { inspect } from '../video/models/source.ts'
import { strFromU8 } from 'fflate'
import {
  hash,
  unpack,
  seal,
  jsonBytes,
  fileType,
  projectMime,
  projectExtension,
  type Payload,
  type InventoryRow,
} from '../../ports/nativeFiles.ts'
import { readProject, privateDesign } from '../projects/verso.ts'
export { hash }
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
      row.path ??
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
          label(row.provenance) &&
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
        ['glb', 'model/gltf-binary'],
      ]).get(extension ?? '')
    }
    const mime = row.mime_type ?? row.mime ?? infer(file)
    const type =
      mime === 'model/gltf-binary'
        ? 'model'
        : mime === 'application/json'
          ? (row.type ?? row.asset_type)
          : row.category === 'background'
            ? 'background'
            : 'image'
    for (const ref of [row.master, row.draw_recipe, row.rig, row.motion_preview]) {
      if (ref !== undefined) check(typeof ref === 'string' && names.has(ref))
    }
    const asset: CreativeAsset = {
      id: row.id ?? row.asset_id,
      file,
      type,
      mime,
      category: row.category ?? row.kind,
      names: { en: row.name_en ?? row.name?.en, fr: row.name_fr ?? row.name?.fr },
      keywords: {
        en: row.tags_en ?? row.tags ?? row.keywords?.en ?? [],
        fr: row.tags_fr ?? row.tags ?? row.keywords?.fr ?? [],
      },
      dependencies: row.dependencies?.filter((key: string) => !names.has(key)) ?? [],
      sha256: row.sha256 ?? (await hash(new Uint8Array(data))),
      width: row.dimensions?.width ?? row.width,
      height: row.dimensions?.height ?? row.height,
      orientation: row.orientation,
      faceVisibility: row.face_visibility ?? row.faces,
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
    provenance:
      editorial && raw.provenance
        ? [raw.provenance.method, raw.provenance.created, raw.provenance.notes].join(' · ')
        : 'Local intake',
    assets,
  }
}
async function decodeCatalog(
  manifest: PackManifest,
  files: Payload,
  names: Set<string>,
  candidate: boolean,
): Promise<Bundle> {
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
          xml.replace(/url\(#[\w-]+\)/g, ''),
        ),
      )
    }
    const prepared = await prepareImage(new File([data], r.file, { type: r.mime }))
    check(
      prepared.original.type === r.mime &&
        (r.mime === 'image/svg+xml' || r.width === undefined || r.width === prepared.width) &&
        (r.mime === 'image/svg+xml' || r.height === undefined || r.height === prepared.height),
    )
    return prepared.src
  }
  for (const meta of manifest.assets) {
    const thumb = meta.thumbnail && (await image(meta.thumbnail))
    const sample = meta.preview && (await image(meta.preview))
    if (meta.type === 'sound') {
      const data = await content(meta)
      check(
        meta.mime === 'audio/wav' &&
          data.length >= 44 &&
          strFromU8(data.slice(0, 4)) === 'RIFF' &&
          strFromU8(data.slice(8, 12)) === 'WAVE',
      )
      const { decodeTrack } = await import('../video/motionAudio')
      await decodeTrack(new File([data], meta.file, { type: meta.mime }))
      assets.push({ meta, capabilities: ['play'] })
    } else if (meta.type === 'model') {
      const data = await content(meta)
      const info = inspect(data.buffer)
      if (typeof document !== 'undefined') {
        const {loadModel}=await import('../video/models/render')
        const model=await loadModel(data.buffer)
        model.dispose()
      }
      check(meta.mime === (info.binary ? 'model/gltf-binary' : 'model/gltf+json'))
      assets.push({
        meta,
        preview: sample ?? thumb,
        model: { rig: info.rig },
        capabilities: info.clips.length ? ['place', 'orbit', 'animate'] : ['place', 'orbit'],
      })
    } else if (meta.type === 'component') {
      const data = await content(meta)
      check(meta.mime === 'application/json' && data.length <= 256 * 1024)
      const component = decode(data)
      check(validComponent(component, meta.dependencies))
      assets.push({ meta, component, preview: sample ?? thumb, capabilities: ['animate'] })
    } else if (meta.type === 'image' || meta.type === 'background') {
      let preview: string
      if (candidate && meta.mime === 'image/svg+xml' && sample) {
        const data = await content(meta)
        safeVector(data)
        preview = sample
      } else preview = await image(meta)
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
  if (!candidate) check(used.size === names.size)
  return { manifest, assets, blobs }
}
function safeVector(data: Uint8Array) {
  const xml = new TextDecoder('utf-8', { fatal: true }).decode(data)
  check(
    !/<!|<\?|\s(?:on\w+|(?:xlink:)?href|style)\s*=|url\s*\(/i.test(xml.replace(/url\(#[\w-]+\)/g, '')),
  )
  const root = new DOMParser().parseFromString(xml, 'image/svg+xml').documentElement
  for (const node of [root, ...root.querySelectorAll('*')]) {
    check(!node.namespaceURI || node.namespaceURI === 'http://www.w3.org/2000/svg')
    for (const attr of node.attributes)
      check(
        !/^(?:on|style$|href$)/i.test(attr.localName) &&
          !(/url\s*\(/i.test(attr.value) && !/^url\(#[\w-]+\)$/.test(attr.value)),
      )
  }
  check(
    root.localName === 'svg' &&
      [...root.querySelectorAll('*')].every((e) =>
        [
          'g',
          'path',
          'ellipse',
          'circle',
          'rect',
          'defs',
          'linearGradient',
          'stop',
          'line',
          'polygon',
          'polyline',
          'title',
          'desc',
        ].includes(e.localName),
      ),
  )
}
export const shareable = (m: PackManifest) =>
  !m.privateWorkspace && !m.starters && !m.resources && ['CC0-1.0', 'CC-BY-4.0'].includes(m.license)
export async function restore(file: Blob, privateWorkspace?: string) {
  return restoreContents(await unpack(file, 'pack'),privateWorkspace)
}
export class PrivatePackError extends Error {
  constructor() { super('Private workspace required / Espace privé requis') }
}
export async function restoreContents({info:m,files,budget}:Awaited<ReturnType<typeof unpack>>,privateWorkspace?:string){
  const candidate = m.releaseStatus === 'candidate-review-required'
  const restricted = m.visibility === 'private-elcomware-only'
  if (restricted && (!privateWorkspace || ownerScope(privateWorkspace) !== privateWorkspace))
    throw new PrivatePackError()
  check(
    label(m.packId) &&
      identifier.test(m.packId) &&
      label(m.name) &&
      (candidate
        ? m.visibility === 'public-candidate' || restricted
        : m.releaseStatus === 'local' && m.visibility === 'local') &&
      (restricted || !/^elcomware\./i.test(m.packId)) &&
      ['assets', 'components', 'templates', 'mixed', 'starter-projects'].includes(m.packKind) &&
      Array.isArray(m.projects) &&
      Array.isArray(m.catalogs) &&
      m.catalogs.length <= 100 &&
      m.projects.length <= 100 &&
      new Set(m.catalogs).size === m.catalogs.length &&
      (m.projects.length
        ? ['starter-projects', 'mixed'].includes(m.packKind)
        : m.packKind !== 'starter-projects'),
  )
  const rows = new Map<string, InventoryRow>(m.files.map((r: InventoryRow) => [r.path, r]))
  const catalogs: Bundle[] = []
  const starters = new Map<string, Record<string, any>>()
  const claimed = new Set<string>(m.catalogs)
  for (const path of m.catalogs) {
    check(rows.get(path)?.type === 'application/json')
    const raw = decode(files[path])
    if (raw.starters) {
      check(
        candidate &&
          raw.packId === m.packId &&
          raw.schemaVersion === 1 &&
          Array.isArray(raw.starters) &&
          (!raw.visibility || raw.visibility === m.visibility),
      )
      for (const row of raw.starters) {
        check(
          identifier.test(row.id) &&
            !starters.has(row.id) &&
            restricted === (row.visibility === 'private-elcomware-only'),
        )
        starters.set(row.id, row)
      }
      continue
    }
    const prefix = path.slice(0, path.lastIndexOf('/') + 1)
    const local: Payload = Object.create(null)
    for (const [name, data] of Object.entries(files))
      if (name.startsWith(prefix) && !m.catalogs.includes(name) && rows.get(name)?.type !== projectMime)
        local[name.slice(prefix.length)] = data
    const names = new Set(Object.keys(local))
    if (candidate && raw.assets)
      for (const asset of raw.assets) {
        for (const name of asset.dependencies ?? []) if (name.includes('/')) check(names.has(name))
      }
    if (raw.schemaVersion === 1 && raw.packId) {
      check(
        candidate &&
          raw.packId === m.packId &&
          raw.visibility === m.visibility &&
          raw.assets.every((a: any) => a.licenseStatus === 'review-required'),
      )
      raw.pack_id = raw.packId
    }
    if (raw.files)
      for (const [key, row] of Object.entries(raw.files) as [string, any][]) {
        check(
          names.has(key) &&
            row.sha256 === rows.get(prefix + key)?.sha256 &&
            row.size_bytes === local[key].length,
        )
      }
    if (raw.pack_id)
      check(
        candidate &&
          (!raw.plan || raw.plan === 'free') &&
          (m.catalogs.length > 1 || raw.pack_id === m.packId),
      )
    const manifest: PackManifest = raw.pack_id && candidate ? await intake(raw, local, names) : raw
    const bundle = await decodeCatalog(manifest, local, names, candidate)
    for (const a of manifest.assets)
      for (const r of [a, a.thumbnail, a.preview])
        if (r) {
          check(rows.get(prefix + r.file)?.type === r.mime)
          claimed.add(prefix + r.file)
        }
    check(!catalogs.some((b) => b.manifest.id === manifest.id))
    catalogs.push(bundle)
  }
  if (!candidate && !m.projects.length) {
    check(
      catalogs.length &&
        claimed.size === rows.size &&
        (catalogs.length === 1 ? m.packId === catalogs[0].manifest.id : m.packKind === 'mixed'),
    )
    return catalogs
  }
  const manifest: PackManifest = {
    schema: 1,
    id: m.packId,
    version: m.revision ?? 1,
    source: m.name,
    license: candidate ? 'pending-distribution-review' : 'local-use-only',
    plan: 'free',
    assets: [],
    resources: [],
    starters: [],
  }
  check(Number.isSafeInteger(manifest.version) && manifest.version > 0)
  if (restricted) manifest.privateWorkspace = privateWorkspace
  const assets: Entry[] = [],
    blobs = new Map<string, Blob>()
  for (const b of catalogs) {
    for (const a of b.assets) {
      check(!assets.some((x) => x.meta.id === a.meta.id))
      assets.push(a)
      manifest.assets.push(a.meta)
    }
    for (const [key, value] of b.blobs) blobs.set(key, value)
  }
  const ids = new Set<string>(),
    editions = new Set<string>()
  for (const p of m.projects) {
    const row = rows.get(p.path),
      source = starters.get(p.starterId)
    check(restricted || !/^elcomware\./i.test(p.starterId))
    check(
      row?.type === projectMime &&
        !claimed.has(p.path) &&
        label(p.starterId) &&
        identifier.test(p.starterId) &&
        (!starters.size ||
          (source &&
            (!source.archive || source.archive === p.path) &&
            source.kind === (p.creativeMode ?? p.projectType))),
    )
    const blob = new Blob([new Uint8Array(files[p.path])], { type: projectMime })
    const doc = await readProject(blob, 'starter', budget)
    const info = doc.info
    check(
      !ids.has(info.projectId) &&
        p.projectType === info.projectType &&
        JSON.stringify(p.locales) === JSON.stringify(info.locales) &&
        (p.creativeMode ?? p.projectType) === (info.creativeMode ?? info.projectType),
    )
    if (doc.kind === 'visual') {
      check(restricted || !privateDesign(doc.project))
      const portable = await import('../projects/portable')
      await portable.prepareRestore(doc)
      await portable.checkPictures(doc.project)
    } else check(!restricted)
    for (const locale of p.locales) {
      const key = p.starterId + ':' + locale
      check(!editions.has(key))
      editions.add(key)
    }
    claimed.add(p.path)
    ids.add(info.projectId)
    blobs.set(row.sha256, blob)
    manifest.starters!.push({
      file: p.path,
      mime: projectMime,
      sha256: row.sha256,
      name: info.name,
      starterId: p.starterId,
      projectType: p.projectType,
      creativeMode: p.creativeMode,
      locales: p.locales,
    })
  }
  check(
    (assets.length || ids.size) &&
      (!assets.length || m.packKind !== 'starter-projects') &&
      [...starters.keys()].every((id) => manifest.starters!.some((s) => s.starterId === id)),
  )
  const primary = new Set(blobs.keys())
  for (const r of rows.values()) {
    check(r.type !== projectMime || claimed.has(r.path))
    if (r.type === 'image/svg+xml') safeVector(files[r.path])
    if (r.type.startsWith('model/') && !blobs.has(r.sha256))
      inspect(new Uint8Array(files[r.path]).buffer)
    if (!primary.has(r.sha256)) {
      manifest.resources!.push({ file: r.path, mime: r.type, sha256: r.sha256 })
      blobs.set(r.sha256, new Blob([new Uint8Array(files[r.path])], { type: r.type }))
    }
  }
  return [{ manifest, assets, blobs }]
}
export async function readPack(file: Blob, privateWorkspace?: string) {
  const packs = await restore(file, privateWorkspace)
  check(packs.length === 1)
  return packs[0]
}
export async function backup(packs: Bundle[]) {
  check(packs.length && packs.length <= 100)
  const payload: Payload = Object.create(null),
    catalogs: string[] = []
  let total = 0
  for (const { manifest, blobs } of packs) {
    validate(manifest)
    check(shareable(manifest))
    const prefix = catalogs.length + '/'
    catalogs.push(prefix + 'catalog.json')
    payload[prefix + 'catalog.json'] = jsonBytes(manifest)
    for (const a of manifest.assets)
      for (const r of [a, a.thumbnail, a.preview]) {
        if (!r) continue
        const blob = blobs.get(r.sha256)
        check(blob && fileType(r.file) === r.mime && r.file !== 'catalog.json')
        const key = prefix + r.file
        if (!payload[key]) {
          total += blob.size
          check(total <= limit)
          payload[key] = new Uint8Array(await blob.arrayBuffer())
        }
        check((await hash(payload[key])) === r.sha256)
      }
  }
  const single = packs.length === 1 ? packs[0].manifest : undefined
  return seal(
    'pack',
    {
      packId: single?.id ?? 'verso.library',
      name: single?.source ?? 'Verso library',
      visibility: 'local',
      releaseStatus: 'local',
      packKind: single ? 'assets' : 'mixed',
      catalogs,
      projects: [],
    },
    payload,
  )
}
export const writePack = (pack: Bundle) => backup([pack])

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


// Wrap the exact validated archive, including grouped layers, performances,
// fonts inventory and portable media. Never grant a distribution licence.
export async function starterPack(file: Blob) {
  const { info } = await readProject(file, 'open')
  const path = 'projects/starter' + projectExtension
  const bytes = new Uint8Array(await file.arrayBuffer())
  const id = 'local.' + (await hash(bytes))
  const pack = await seal('pack', {
    packId: id, name: info.name, packKind: 'starter-projects',
    releaseStatus: 'local', visibility: 'local', catalogs: [],
    projects: [{ path, starterId: id, projectType: info.projectType,
      locales: info.locales, creativeMode: info.creativeMode }],
  }, { [path]: bytes })
  // Same dependency, private-edition and aggregate budget checks as installation.
  await readPack(pack)
  return pack
}
