import { flatProof } from './proof.ts'
import * as T from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { inspect } from './source.ts'
import {modelAnimationTime,modelCameraDistance,type Model3D} from './model.ts'

export async function loadModel(data: ArrayBuffer) {
  const info = inspect(data)
  const manager = new T.LoadingManager()
  manager.setURLModifier((url) => {
    if (!/^(blob:|data:)/.test(url)) throw Error('External glTF resource')
    return url
  })
  let missingTexture = false
  manager.onError = () => {
    missingTexture = true
  }
  const { scene, animations } = await new GLTFLoader(manager).parseAsync(data, '')
  if (missingTexture) throw Error('Invalid texture / Texture invalide')
  const meshes: T.Mesh[] = []
  scene.traverse((o) => {
    if (o instanceof T.Mesh) meshes.push(o)
  })
  const bounds = new T.Box3().setFromObject(scene, true).getBoundingSphere(new T.Sphere())
  if (!meshes.length || !(bounds.radius > 0 && Number.isFinite(bounds.radius))) throw Error('Empty glTF')
  const world = new T.Scene(),
    key = new T.DirectionalLight(0xfff4e3, 3)
  key.position.set(4, 6, 5)
  world.add(scene, key, new T.HemisphereLight(0xffffff, 0xb7c3e2, 1.65))
  const camera = new T.PerspectiveCamera(38, 1, 0.01, 100)
  const mixer = new T.AnimationMixer(scene)
  let active = -1
  function pose(m: Model3D, time: number) {
    if (active !== m.clip) {
      mixer.stopAllAction()
      if (m.clip >= 0) {
        if (!animations[m.clip]) throw Error('Missing clip / Animation absente')
        mixer.clipAction(animations[m.clip]).play()
      }
      active = m.clip
    }
    mixer.setTime(modelAnimationTime(m,time))
    world.updateMatrixWorld(true)
    const r = bounds.radius
    camera.near = r * 0.01
    camera.far = r * 100
    camera.position
      .setFromSphericalCoords(
        modelCameraDistance(m) * r,
        T.MathUtils.degToRad(90 - m.pitch),
        T.MathUtils.degToRad(m.yaw + m.orbit * (time + m.offset)),
      )
      .add(bounds.center)
    camera.lookAt(bounds.center)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    key.intensity = 3 * m.light
  }
  function dispose() {
    mixer.stopAllAction()
    for (const mesh of meshes) {
      mesh.geometry.dispose()
      if (mesh instanceof T.SkinnedMesh) mesh.skeleton.dispose()
      for (const material of [mesh.material].flat()) {
        for (const value of Object.values(material))
          if (value instanceof T.Texture) {
            value.dispose()
            value.image?.close?.()
          }
        material.dispose()
      }
    }
  }
  return { world, camera, meshes, pose, dispose, info }
}
type Loaded = Awaited<ReturnType<typeof loadModel>>
export function modelPlayer() {
  const proof = flatProof()
  let gpu: T.WebGLRenderer | undefined,
    loaded: Loaded | undefined,
    address = '',
    disposed = false,
    generation = 0
  return {
    async frame(
      id: string,
      file: () => Promise<File | undefined>,
      m: Model3D,
      time: number,
      detail: number,
      cpu: boolean,
    ) {
      if (disposed) throw Error('Closed')
      const request = ++generation
      if (!loaded || address !== id) {
        const original = await file()
        if (!original) throw Error('Missing glTF / Fichier glTF absent')
        const next = await loadModel(await original.arrayBuffer())
        if (disposed || generation !== request) {
          next.dispose()
          throw Error('Closed')
        }
        loaded?.dispose()
        loaded = next
        address = id
      }
      const model = loaded
      // Adaptive mode may simplify geometry-only proofs, never discard authored
      // base-colour/normal/roughness/emissive texture maps. The shared actual
      // WebGL material path is required for such objects even during playback.
      const needsGPU=!cpu||model.info.triangles>30000||model.info.textures
      if (needsGPU && !gpu) {
        const canvas = document.createElement('canvas'),
          context = canvas.getContext('webgl2', { alpha: true, antialias: true })
        if (context) gpu = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
      }
      return (ctx: CanvasRenderingContext2D, w: number, h: number) => {
        if (disposed || loaded !== model) throw Error('Model changed / Modèle modifié')
        if (needsGPU && (!gpu || gpu.getContext().isContextLost()))
          throw Error(
            'WebGL 2 unavailable. Reopen before export. / WebGL 2 indisponible. Rouvrez avant l’export.',
          )
        model.pose(m, time)
        const size = (Math.min(w, h) * m.size) / 100
        ctx.save()
        try {
          ctx.translate((w * m.x) / 100, (h * m.y) / 100)
          const res = Math.max(32, Math.min(2048, Math.round(size * detail)))
          if (needsGPU && gpu && !gpu.getContext().isContextLost()) {
            if (gpu.domElement.width !== res || gpu.domElement.height !== res)
              gpu.setSize(res, res, false)
            gpu.render(model.world, model.camera)
            ctx.drawImage(gpu.domElement, -size / 2, -size / 2, size, size)
          } else if (!needsGPU)
            ctx.drawImage(
              proof(model.meshes, model.camera, m.light, res),
              -size / 2,
              -size / 2,
              size,
              size,
            )
        } finally {
          ctx.restore()
        }
      }
    },
    dispose() {
      if (disposed) return
      disposed = true
      loaded?.dispose()
      gpu?.dispose()
      gpu?.forceContextLoss()
    },
  }
}
