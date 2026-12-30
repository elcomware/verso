// Bound all inputs before handing them to a loader. No sibling files, URL
// resolution, decoder downloads, sparse expansions or instancing extensions.
export const modelLimit = 32 * 1024 * 1024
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
  if (v.getUint32(0) === 0x89504e47) return v.getUint32(16) * v.getUint32(20)
  check(v.getUint16(0) === 0xffd8)
  for (let i = 2; i < data.length;) {
    check(data[i] === 255)
    if ([192, 193, 194].includes(data[i + 1])) return v.getUint16(i + 5) * v.getUint16(i + 7)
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
      check(v.getUint32(end + 4, true) === 0x004e4942 && end + 8 + v.getUint32(end, true) === data.byteLength)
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
        uint(b.byteLength, raw.length - start) &&
        uint(b.byteStride ?? 0, 252),
    )
    check((allocated += b.byteLength) <= 64 * 1024 * 1024)
    return raw.subarray(start, start + b.byteLength)
  })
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
  }
  let triangles = 0
  for (const node of doc.nodes) {
    if (node.mesh === undefined) continue
    const mesh = doc.meshes[node.mesh]
    check(mesh && Array.isArray(mesh.primitives) && mesh.primitives.length <= 256)
    for (const primitive of mesh.primitives) {
      const positions = doc.accessors[primitive.attributes.POSITION]
      const stream = primitive.indices === undefined ? positions : doc.accessors[primitive.indices]
      check(positions?.type === 'VEC3' && stream && (primitive.mode ?? 4) === 4 && stream.count % 3 === 0)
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
    check(size > 0 && (area += size) <= 16777216)
  }
  const seen = new Set<number>()
  function visit(n: number, depth: number) {
    check(depth < 64 && !seen.has(n) && uint(n, doc.nodes.length - 1))
    seen.add(n)
    for (const child of doc.nodes[n].children ?? []) visit(child, depth + 1)
  }
  check(doc.scenes?.length === 1)
  for (const n of doc.scenes[0].nodes) visit(n, 0)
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
