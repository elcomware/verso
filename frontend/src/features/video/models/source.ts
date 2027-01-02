// Bound all inputs before handing them to a loader. No sibling files, URL
// resolution, decoder downloads, sparse expansions or instancing extensions.
export const modelLimit = 32 * 1024 * 1024
// Permit common five-map 2K PBR objects while bounding each GPU dimension
// and aggregate decoded texture allocation (96 MiB RGBA, before mipmaps).
const maxTextureSide=4096,texturePixels=24*1024*1024
function textureArea(width:number,height:number){
  check(Number.isSafeInteger(width)&&Number.isSafeInteger(height)&&width>0&&height>0&&width<=maxTextureSide&&height<=maxTextureSide)
  return width*height
}
function check(ok: unknown): asserts ok {
  if (!ok) throw Error('Invalid, external or oversized glTF / glTF invalide, externe ou trop volumineux')
}
const uint = (n: number, max: number) => Number.isSafeInteger(n) && n >= 0 && n <= max
function embedded(uri: string, mime: RegExp) {
  check(typeof uri === 'string' && mime.test(uri))
  return Uint8Array.from(atob(uri.slice(uri.indexOf(',') + 1)), (c) => c.charCodeAt(0))
}
function pixels(data: Uint8Array) {
  const v = new DataView(data.buffer, data.byteOffset, data.length)
  if (v.getUint32(0) === 0x89504e47) return textureArea(v.getUint32(16),v.getUint32(20))
  check(v.getUint16(0) === 0xffd8)
  for (let i = 2; i < data.length;) {
    check(data[i] === 255)
    if ([192, 193, 194].includes(data[i + 1])) return textureArea(v.getUint16(i + 7),v.getUint16(i + 5))
    i += 2 + v.getUint16(i + 2)
  }
  throw Error('JPEG')
}
export function inspect(data: ArrayBuffer) {
  check(data.byteLength <= modelLimit)
  const v = new DataView(data),
    binary = v.getUint32(0, true) === 0x46546c67
  let bytes = new Uint8Array(data),
    bin: Uint8Array | undefined
  if (binary) {
    const end = 20 + v.getUint32(12, true)
    check(
      v.getUint32(4, true) === 2 &&
        v.getUint32(8, true) === data.byteLength &&
        v.getUint32(16, true) === 0x4e4f534a &&
        end % 4 === 0 &&
        end <= data.byteLength,
    )
    bytes = bytes.subarray(20, end)
    if (end < data.byteLength) {
      check(
        v.getUint32(end + 4, true) === 0x004e4942 &&
          end + 8 + v.getUint32(end, true) === data.byteLength,
      )
      bin = new Uint8Array(data, end + 8)
    }
  }
  const doc = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  check(
    doc.asset?.version === '2.0' &&
      doc.nodes?.length <= 1024 &&
      doc.meshes?.length > 0 &&
      doc.buffers?.length === 1,
  )
  const buffer = doc.buffers[0]
  const raw =
    buffer.uri === undefined
      ? bin
      : embedded(buffer.uri, /^data:application\/(octet-stream|gltf-buffer);base64,/)
  check(raw && uint(buffer.byteLength, raw.length) && raw.length - buffer.byteLength <= 3)
  check(
    Array.isArray(doc.meshes) &&
      Array.isArray(doc.nodes) &&
      Array.isArray(doc.accessors) &&
      Array.isArray(doc.bufferViews),
  )
  check(doc.meshes.length <= 1024 && doc.accessors.length <= 8192 && doc.bufferViews.length <= 8192)
  let allocated = 0
  const views = doc.bufferViews.map((b: any) => {
    const start = b.byteOffset ?? 0
    check(
      b.buffer === 0 &&
        uint(start, raw.length) &&
        uint(b.byteLength, buffer.byteLength - start) &&
        b.byteLength > 0 &&
        (b.byteStride === undefined || (b.byteStride >= 4 && b.byteStride % 4 === 0)) &&
        uint(b.byteStride ?? 0, 252),
    )
    check((allocated += b.byteLength) <= 64 * 1024 * 1024)
    return raw.subarray(start, start + b.byteLength)
  })
  const stats: { max: number; ordered: boolean }[] = []
  let count = 0
  for (const a of doc.accessors) {
    const dimensions = new Map([
      ['SCALAR', 1],
      ['VEC2', 2],
      ['VEC3', 3],
      ['VEC4', 4],
      ['MAT4', 16],
    ])
    const width = new Map([
      [5120, 1],
      [5121, 1],
      [5122, 2],
      [5123, 2],
      [5125, 4],
      [5126, 4],
    ]).get(a.componentType)
    const components = dimensions.get(a.type)
    check(
      width &&
        components &&
        uint(a.bufferView, views.length - 1) &&
        uint(a.byteOffset ?? 0, views[a.bufferView].length),
    )
    const stride = doc.bufferViews[a.bufferView].byteStride ?? width * components
    check(
      stride >= width * components &&
        a.count > 0 &&
        (a.byteOffset ?? 0) + (a.count - 1) * stride + width * components <= views[a.bufferView].length,
    )
    check(!a.sparse && views[a.bufferView] && uint(a.count, 1000000) && (count += a.count) <= 3000000)
    const view = doc.bufferViews[a.bufferView],
      offset = a.byteOffset ?? 0
    check(
      offset % width === 0 && ((view.byteOffset ?? 0) + offset) % width === 0 && stride % width === 0,
    )
    check(!a.normalized || [5120, 5121, 5122, 5123].includes(a.componentType))
    const data = views[a.bufferView],
      dv = new DataView(data.buffer, data.byteOffset, data.length)
    let max = -Infinity,
      ordered = true
    for (let i = 0; i < a.count; i++)
      for (let k = 0; k < components; k++) {
        const at = offset + i * stride + k * width
        const value =
          a.componentType === 5126
            ? dv.getFloat32(at, true)
            : width === 1
              ? dv.getUint8(at)
              : width === 2
                ? dv.getUint16(at, true)
                : dv.getUint32(at, true)
        check(Number.isFinite(value))
        if (value < 0 || value <= max) ordered = false
        max = Math.max(max, value)
      }
    stats.push({ max, ordered })
  }
  const ref = (items: any[], index: number) => {
    check(Array.isArray(items) && uint(index, items.length - 1))
    return items[index]
  }
  const access = (index: number, type: string, types = [5126]) => {
    const a = ref(doc.accessors, index)
    check(a.type === type && types.includes(a.componentType))
    return a
  }
  const finite = (values: number[], length: number) =>
    check(Array.isArray(values) && values.length === length && values.every(Number.isFinite))
  for (const skin of doc.skins ?? []) {
    check(
      Array.isArray(skin.joints) &&
        skin.joints.length > 0 &&
        skin.joints.length <= 1024 &&
        new Set(skin.joints).size === skin.joints.length,
    )
    for (const joint of skin.joints) ref(doc.nodes, joint)
    if (skin.skeleton !== undefined) ref(doc.nodes, skin.skeleton)
    if (skin.inverseBindMatrices !== undefined)
      check(access(skin.inverseBindMatrices, 'MAT4').count >= skin.joints.length)
  }
  for (const mesh of doc.meshes) {
    check(Array.isArray(mesh.primitives) && mesh.primitives.length > 0 && mesh.primitives.length <= 256)
    const morphs = mesh.primitives[0].targets?.length ?? 0
    if (mesh.weights !== undefined) finite(mesh.weights, morphs)
    for (const p of mesh.primitives) {
      const pos = access(p.attributes.POSITION, 'VEC3')
      check((p.mode ?? 4) === 4 && (p.targets?.length ?? 0) === morphs && morphs <= 32)
      if (p.material !== undefined) ref(doc.materials, p.material)
      if (p.indices !== undefined) {
        const a = access(p.indices, 'SCALAR', [5121, 5123, 5125])
        check(
          !a.normalized &&
            !doc.bufferViews[a.bufferView].byteStride &&
            a.count % 3 === 0 &&
            stats[p.indices].max < pos.count,
        )
      } else check(pos.count % 3 === 0)
      for (const [key, i] of Object.entries(p.attributes) as [string, number][]) {
        const a = ref(doc.accessors, i)
        check(a.count === pos.count)
        if (key === 'NORMAL') access(i, 'VEC3')
        if (key === 'TANGENT') access(i, 'VEC4')
        if (key.startsWith('JOINTS_')) check(!access(i, 'VEC4', [5121, 5123]).normalized)
        if (/^(WEIGHTS|COLOR|TEXCOORD)_/.test(key)) {
          access(
            i,
            key.startsWith('TEXCOORD')
              ? 'VEC2'
              : key.startsWith('COLOR') && a.type === 'VEC3'
                ? 'VEC3'
                : 'VEC4',
            [5121, 5123, 5126],
          )
          check(a.componentType === 5126 || a.normalized)
        }
      }
      for (const target of p.targets ?? []) {
        check(Object.keys(target).length > 0)
        for (const [key, i] of Object.entries(target) as [string, number][])
          check(
            ['POSITION', 'NORMAL', 'TANGENT'].includes(key) &&
              p.attributes[key] !== undefined &&
              access(i, 'VEC3').count === pos.count,
          )
      }
    }
  }
  for (const node of doc.nodes) {
    if (node.matrix !== undefined) check(!node.translation && !node.scale && !node.rotation)
    for (const [key, size] of Object.entries({ translation: 3, scale: 3, rotation: 4, matrix: 16 }))
      if (node[key] !== undefined) finite(node[key], size)
    if (node.rotation) check(Math.abs(Math.hypot(...node.rotation) - 1) < 0.002)
    if (node.mesh !== undefined) ref(doc.meshes, node.mesh)
    if (node.weights !== undefined)
      finite(node.weights, ref(doc.meshes, node.mesh).primitives[0].targets?.length ?? 0)
    if (node.skin !== undefined) {
      const skin = ref(doc.skins, node.skin)
      for (const p of ref(doc.meshes, node.mesh).primitives) {
        check(p.attributes.WEIGHTS_0 !== undefined && p.attributes.JOINTS_0 !== undefined)
        for (const key of Object.keys(p.attributes).filter((k) => k.startsWith('JOINTS_')))
          check(stats[p.attributes[key]].max < skin.joints.length)
      }
    }
  }
  check((doc.animations?.length ?? 0) <= 64)
  for (const clip of doc.animations ?? []) {
    check(
      Array.isArray(clip.samplers) &&
        clip.samplers.length > 0 &&
        clip.samplers.length <= 4096 &&
        Array.isArray(clip.channels) &&
        clip.channels.length > 0 &&
        clip.channels.length <= 4096,
    )
    for (const s of clip.samplers) {
      access(s.input, 'SCALAR')
      check(
        stats[s.input].ordered &&
          ['STEP', 'LINEAR', 'CUBICSPLINE'].includes(s.interpolation ?? 'LINEAR'),
      )
      ref(doc.accessors, s.output)
    }
    const targets = new Set()
    for (const c of clip.channels) {
      const s = ref(clip.samplers, c.sampler),
        node = ref(doc.nodes, c.target.node),
        path = c.target.path
      const key = c.target.node + ':' + path
      check(
        !node.matrix &&
          !targets.has(key) &&
          ['translation', 'scale', 'rotation', 'weights'].includes(path),
      )
      targets.add(key)
      const width = path === 'weights' ? ref(doc.meshes, node.mesh).primitives[0].targets?.length : 1
      const output = access(
        s.output,
        path === 'rotation' ? 'VEC4' : path === 'weights' ? 'SCALAR' : 'VEC3',
      )
      check(
        width &&
          output.count ===
            doc.accessors[s.input].count * width * (s.interpolation === 'CUBICSPLINE' ? 3 : 1),
      )
    }
  }
  let triangles = 0
  for (const node of doc.nodes) {
    if (node.mesh === undefined) continue
    const mesh = doc.meshes[node.mesh]
    check(mesh && Array.isArray(mesh.primitives) && mesh.primitives.length <= 256)
    for (const primitive of mesh.primitives) {
      const positions = doc.accessors[primitive.attributes.POSITION]
      const stream = primitive.indices === undefined ? positions : doc.accessors[primitive.indices]
      check(
        positions?.type === 'VEC3' && stream && (primitive.mode ?? 4) === 4 && stream.count % 3 === 0,
      )
      check((triangles += stream.count / 3) <= 500000 && (primitive.targets?.length ?? 0) <= 32)
    }
  }
  check(triangles > 0)
  let area = 0
  check((doc.images?.length ?? 0) <= 16 && (doc.animations?.length ?? 0) <= 64)
  for (const image of doc.images ?? []) {
    const size = pixels(
      image.uri === undefined
        ? views[image.bufferView]
        : embedded(image.uri, /^data:image\/(png|jpeg);base64,/),
    )
    check(size > 0 && (area += size) <= texturePixels)
  }
  const seen = new Set<number>()
  function visit(n: number, depth: number) {
    check(depth < 64 && !seen.has(n) && uint(n, doc.nodes.length - 1))
    seen.add(n)
    for (const child of doc.nodes[n].children ?? []) visit(child, depth + 1)
  }
  check(doc.scenes?.length === 1 && (doc.scene ?? 0) === 0)
  for (const n of doc.scenes[0].nodes) visit(n, 0)
  // Validate disconnected nodes too, without treating a child as a second root.
  const children = new Set<number>(doc.nodes.flatMap((n: any) => n.children ?? []))
  for (let i = 0; i < doc.nodes.length; i++) if (!seen.has(i) && !children.has(i)) visit(i, 0)
  check(seen.size === doc.nodes.length)
  const supported = [
    'KHR_materials_unlit',
    'KHR_materials_specular',
    'KHR_materials_ior',
    'KHR_texture_transform',
    'KHR_materials_emissive_strength',
  ]
  check(Array.isArray(doc.extensionsUsed ?? []) && Array.isArray(doc.extensionsRequired ?? []))
  const unsupported = (doc.extensionsUsed ?? []).filter((s: string) => !supported.includes(s))
  for (const ext of doc.extensionsRequired ?? [])
    if (!supported.includes(ext)) throw Error('Unsupported / non pris en charge: ' + ext)
  // Reject unsafe extension payloads even if omitted from extensionsUsed.
  function scan(o: any, depth = 0) {
    check(depth < 96)
    if (!o || typeof o !== 'object') return
    for (const [k, value] of Object.entries(o)) {
      check(!['__proto__', 'prototype', 'constructor'].includes(k))
      if (k === 'extensions')
        for (const ext of Object.keys(value as object)) {
          if (!supported.includes(ext)) throw Error('Unsupported / non pris en charge: ' + ext)
        }
      scan(value, depth + 1)
    }
  }
  scan(doc)
  return {
    binary,
    triangles,
    unsupported,
    clips: (doc.animations ?? []).map((a: any, i: number) =>
      String(a.name || '#' + (i + 1)).slice(0, 80),
    ) as string[],
    rig: doc.nodes.some((n: any) => n.skin !== undefined && doc.skins?.[n.skin]?.joints?.length),
    textures: area > 0,
  }
}
