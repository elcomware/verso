import { Mesh, PerspectiveCamera, SkinnedMesh, Triangle, Vector3, type MeshStandardMaterial } from 'three'

// Flat CPU proof. A depth buffer matters even for a small rig: the average
// depth of a large head triangle can obscure an eye on its near corner.
export function flatProof() {
  const canvas = document.createElement('canvas')
  const surface = canvas.getContext('2d')!
  let depth = new Float32Array(),
    image: ImageData
  return (meshes: Mesh[], camera: PerspectiveCamera, light: number, res: number) => {
    const size = Math.min(768, res)
    if (!image || image.width !== size) {
      canvas.width = canvas.height = size
      image = surface.createImageData(size, size)
      depth = new Float32Array(size * size)
    }
    image.data.fill(0)
    depth.fill(Infinity)
    let triangles = 0
    for (const mesh of meshes) {
      const g = mesh.geometry,
        index = g.index,
        n = index?.count ?? g.attributes.position.count
      triangles += n / 3
      if (triangles > 30000) throw Error('WebGL 2 required / WebGL 2 requis (>30k)')
      if (mesh instanceof SkinnedMesh) mesh.skeleton.update()
      const material = [mesh.material].flat()[0] as MeshStandardMaterial
      const vertices = new Map<number, Vector3>()
      function vertex(i: number) {
        const j = index ? index.getX(i) : i
        let v = vertices.get(j)
        if (!v) {
          v = mesh.getVertexPosition(j, new Vector3()).applyMatrix4(mesh.matrixWorld)
          vertices.set(j, v)
        }
        return v
      }
      for (let i = 0; i + 2 < n; i += 3) {
        const points = [vertex(i), vertex(i + 1), vertex(i + 2)]
        const normal = new Triangle(...points).getNormal(new Vector3())
        const color = material.color
          .clone()
          .multiplyScalar(0.45 + light * 0.65 * Math.abs(normal.dot(new Vector3(0.4, 0.65, 0.64))))
          .convertLinearToSRGB()
        const [a, b, c] = points.map((p) => {
          const v = p.clone().project(camera)
          return v.set(((1 + v.x) * size) / 2, ((1 - v.y) * size) / 2, v.z)
        })
        const det = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y)
        if (!det) continue
        const right = Math.min(size, Math.ceil(Math.max(a.x, b.x, c.x))),
          bottom = Math.min(size, Math.ceil(Math.max(a.y, b.y, c.y)))
        for (let y = Math.max(0, Math.floor(Math.min(a.y, b.y, c.y))); y < bottom; y++)
          for (let x = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x))); x < right; x++) {
            const u = ((b.y - c.y) * (x + 0.5 - c.x) + (c.x - b.x) * (y + 0.5 - c.y)) / det
            const v = ((c.y - a.y) * (x + 0.5 - c.x) + (a.x - c.x) * (y + 0.5 - c.y)) / det
            if (u < 0 || v < 0 || u + v > 1) continue
            const z = u * a.z + v * b.z + (1 - u - v) * c.z,
              k = y * size + x
            if (z >= depth[k]) continue
            depth[k] = z
            image.data[4 * k] = 255 * color.r
            image.data[4 * k + 1] = 255 * color.g
            image.data[4 * k + 2] = 255 * color.b
            image.data[4 * k + 3] = 255 * material.opacity
          }
      }
    }
    surface.putImageData(image, 0, 0)
    return canvas
  }
}
