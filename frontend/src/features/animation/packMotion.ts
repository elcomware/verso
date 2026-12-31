// Convert the bounded draft drawing and planar rotation formats to native
// layer tracks. Neither the source files nor pack scripts run at playback.
import type { Bundle, Installed, CreativeAsset } from '../../ports/creative'
import { id, formatInfo, type Format } from '../projects/model'
import type { Layer } from '../layers/layers'
import { staticSVG } from '../media/mediaFiles'
import { importStrokes } from './importStrokes'
import { rest } from './poses'

type Choice = { asset: CreativeAsset; path: string; action?: string }
export function choices({ manifest }: Installed) {
  const result: Choice[] = []
  if (manifest.privateWorkspace) return result
  for (const asset of manifest.assets) {
    if (asset.mime !== 'image/svg+xml') continue
    const dir = asset.file.slice(0, asset.file.lastIndexOf('/') + 1)
    for (const { file } of manifest.resources ?? []) {
      if (file.endsWith('/' + asset.file.replace(/\.svg$/, '.draw.json'))) result.push({ asset, path: file })
      const action = file.match(/\/motions\/([a-z0-9-]+)\.json$/)?.[1]
      if (
        action &&
        asset.file === dir + 'assembled.svg' &&
        file.endsWith('/' + dir + 'motions/' + action + '.json')
      )
        result.push({ asset, path: file, action })
    }
  }
  return result
}
function check(ok: unknown): asserts ok {
  if (!ok) throw Error('Unsupported motion recipe')
}
async function picture(source: string, w: number, h: number) {
  const url = URL.createObjectURL(staticSVG(source))
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const c = document.createElement('canvas')
    c.width = Math.ceil(w)
    c.height = Math.ceil(h)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return c.toDataURL()
  } finally {
    URL.revokeObjectURL(url)
  }
}
type Joint = {
  id: string
  parent: string
  offset: number[]
  pivot: number[]
  view_box: number[]
  file: string
}
type Point = { x: number; y: number; angle: number }
function transform(parent: Point, x: number, y: number, angle = 0) {
  const r = (parent.angle * Math.PI) / 180,
    c = Math.cos(r),
    s = Math.sin(r)
  return { x: parent.x + x * c - y * s, y: parent.y + y * c + x * s, angle: parent.angle + angle }
}
function rotation(track: number[][] | undefined, t: number) {
  if (!track) return 0
  const i = track.findIndex(([at]) => at >= t)
  if (i <= 0) return track[i < 0 ? track.length - 1 : 0][1]
  const [a, x] = track[i - 1],
    [b, y] = track[i]
  return x + ((y - x) * (t - a)) / (b - a)
}
export async function materialize(
  pack: Bundle,
  { asset, path, action }: Choice,
  format: Format,
  duration: number,
) {
  const read = async (file: string) => {
    const row = pack.manifest.resources?.find((r) => r.file === file)
    const blob = row && pack.blobs.get(row.sha256)
    check(blob && blob.size <= 512 * 1024)
    return blob.text()
  }
  const recipe = JSON.parse(await read(path))
  check(
    recipe.schema_version === '0.1-draft' &&
      Number.isFinite(recipe.duration_seconds) &&
      recipe.duration_seconds >= 0.05 &&
      recipe.duration_seconds <= 60,
  )
  const [W, H] = formatInfo(format),
    side = 0.88 * Math.min(W, H)
  const group = { folderId: id(), folderName: asset.names.en.slice(0, 48) }
  const layers: Layer[] = []
  if (!action) {
    check(recipe.asset_id === asset.id && recipe.source === asset.file.split('/').pop())
    const source = await pack.blobs.get(asset.sha256)!.text()
    const doc = new DOMParser().parseFromString(source, 'image/svg+xml')
    const paths = Array.from(doc.querySelectorAll('path'))
    const original = importStrokes(source)
    check(
      paths.length === original.length &&
        paths.length === recipe.strokes.length &&
        paths.length > 0 &&
        paths.length <= 32,
    )
    const w = side / W,
      h = side / H
    const used = new Set()
    for (const step of recipe.strokes) {
      const i = paths.findIndex((p) => p.id === step.id)
      check(
        i >= 0 &&
          !used.has(i) &&
          step.operation === 'draw-path-by-length' &&
          Number.isFinite(step.start_seconds) &&
          step.start_seconds >= 0 &&
          Number.isFinite(step.duration_seconds) &&
          step.duration_seconds >= 0.05 &&
          step.start_seconds + step.duration_seconds <= recipe.duration_seconds + 0.000001,
      )
      used.add(i)
      const node = paths[i],
        style = node.parentElement!
      check(
        style.getAttribute('fill') === 'none' &&
          doc.documentElement.getAttribute('viewBox') === '0 0 600 600',
      )
      const copy = doc.cloneNode(true) as Document
      copy.querySelectorAll('path').forEach((p, j) => {
        if (i !== j) p.remove()
      })
      layers.push({
        ...group,
        id: id(),
        name: step.id,
        kind: 'image',
        x: (1 - w) / 2,
        y: (1 - h) / 2,
        w,
        h,
        photo: await picture(new XMLSerializer().serializeToString(copy), 800, 800),
        motion: {
          interactionType: 'draw_trace',
          paths: [original[i]],
          strokeColor: style.getAttribute('stroke')!,
          strokeWidth: (Number(style.getAttribute('stroke-width')) * side * 1080) / (600 * W),
          fillMode: 'none',
          startTime: Math.round(step.start_seconds * 1000),
          drawDuration: Math.round(step.duration_seconds * 1000),
        },
      })
    }
    return layers
  }
  const dir = path.slice(0, path.lastIndexOf('/motions/') + 1)
  const rig = JSON.parse(await read(dir + 'rig.json'))
  check(
    rig.schema_version === '0.1-draft' &&
      rig.asset_id === asset.id &&
      recipe.rig_id === asset.id &&
      recipe.name === action &&
      rig.clips.includes(action) &&
      rig.coordinate_system === 'y down, positive rotation clockwise; offsets in parent local SVG units' &&
      Array.isArray(rig.canvas) &&
      rig.canvas.length === 2 &&
      rig.canvas.every((v: number) => v === 720) &&
      rig.root.id === 'root' &&
      typeof recipe.loop === 'boolean',
  )
  const nodes: Joint[] = rig.nodes,
    order: string[] = rig.draw_order
  check(
    Array.isArray(nodes) &&
      nodes.length > 0 &&
      nodes.length <= 24 &&
      Array.isArray(order) &&
      order.length === nodes.length &&
      new Set(order).size === nodes.length,
  )
  const tracks = new Map(Object.entries<number[][]>(recipe.rotation_degrees))
  const pair = (v: number[]) => Array.isArray(v) && v.length === 2 && v.every(Number.isFinite)
  check(pair(rig.root.offset))
  const seen = new Set(['root'])
  for (const n of nodes) {
    check(
      /^[a-z0-9-]+$/.test(n.id) &&
        !seen.has(n.id) &&
        seen.has(n.parent) &&
        order.includes(n.id) &&
        n.file === 'parts/' + n.id + '.svg' &&
        pair(n.offset) &&
        pair(n.pivot) &&
        n.pivot.every((v) => v === 0) &&
        n.view_box.length === 4 &&
        n.view_box.every(Number.isFinite) &&
        n.view_box.slice(2).every((v) => v > 0 && v <= 720),
    )
    seen.add(n.id)
  }
  for (const [key, track] of tracks)
    check(
      key !== 'root' &&
        seen.has(key) &&
        Array.isArray(track) &&
        track.length &&
        track.length <= 128 &&
        track.every(
          (v, i) => pair(v) && v[0] >= 0 && v[0] <= recipe.duration_seconds && (!i || v[0] > track[i - 1][0]),
        ),
    )
  // Bake hierarchy into editable world transforms, with the shared 128-key budget.
  const span = Math.round(1000 * (recipe.loop ? duration : Math.min(duration, recipe.duration_seconds)))
  const count = Math.min(127, Math.ceil(span / 80))
  const samples = Array.from({ length: count + 1 }, (_, i) => {
    const ms = Math.round((i * span) / count),
      t = recipe.loop ? (ms / 1000) % recipe.duration_seconds : ms / 1000
    const joints = new Map([['root', { x: rig.root.offset[0], y: rig.root.offset[1], angle: 0 }]])
    const centers = new Map<string, Point>()
    for (const n of nodes) {
      const [x, y, w, h] = n.view_box
      const joint = transform(joints.get(n.parent)!, n.offset[0], n.offset[1], rotation(tracks.get(n.id), t))
      joints.set(n.id, joint)
      centers.set(n.id, transform(joint, x + w / 2, y + h / 2))
    }
    return { ms, centers }
  })
  const sx = side / 720 / W,
    sy = side / 720 / H
  for (const name of order) {
    const n = nodes.find((n) => n.id === name)!,
      [, , w, h] = n.view_box
    const base = samples[0].centers.get(name)!
    const poses = samples.map(({ ms, centers }) => {
      const p = centers.get(name)!
      return {
        ...rest,
        ms,
        x: (p.x - base.x) * sx * 100,
        y: (p.y - base.y) * sy * 100,
        angle: p.angle - base.angle,
      }
    })
    layers.push({
      ...group,
      id: id(),
      name,
      kind: 'image',
      angle: base.angle,
      x: 0.5 + (base.x - 360 - w / 2) * sx,
      y: 0.5 + (base.y - 360 - h / 2) * sy,
      w: w * sx,
      h: h * sy,
      photo: await picture(await read(dir + n.file), w * 2, h * 2),
      motion: { interactionType: 'show', poses },
    })
  }
  return layers
}
