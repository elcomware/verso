import { profileKeys } from '../../adapters/profileKeys'
import type { Project } from '../projects/model'
import { clipKey, retrieve, type Motion } from './motion'
import { localVideo, releaseVideo } from './clipPreview'
import {mergeVideoSource} from '../animation/videoSource'
import {verifyClipIdentity} from './clipIdentity'

type Source = { asset: string; scene: number; key: string } & (
  { kind: 'clip'; seconds: number; name?:string;sha256?:string; scenes:number[]; sceneTitle:string } | { kind: 'model'; model: NonNullable<Motion['model']> }
)

// Look up keys only: opening Export must not decode or copy every original.
// Multiple cuts may point at one file. Preserve the first affected scene.
export async function missingSource(project: Project, signal: AbortSignal): Promise<Source | undefined> {
  const sources = new Map<string, Source>()
  project.pages.forEach((page, index) => {
    const settings = retrieve(project.id, page)
    const scene = index + 1
    const clip = settings?.source
    const model = settings?.model
    if (clip) {
      const prior=sources.get(clip.asset)
      if(prior?.kind==='clip'){
        const merged=mergeVideoSource(prior,clip)
        sources.set(clip.asset,{...prior,...merged,scenes:[...prior.scenes,scene]})
      }else if(!prior)sources.set(clip.asset, {
        kind: 'clip',
        scene,
        key: clipKey(project.id, clip.asset),
        ...clip,
        scenes:[scene],
        sceneTitle:page[project.locale].title.trim()||page[project.locale].alt.trim(),
      })
      else throw Error('Conflicting video and model sources')
    }
    if (model && !sources.has(model.asset))
      sources.set(model.asset, {
        kind: 'model',
        scene,
        key: clipKey(project.id, model.asset),
        asset: model.asset,
        model,
      })
  })
  if (!sources.size) return
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(profileKeys.clips, 1)
    req.onupgradeneeded = () => req.result.createObjectStore('clips')
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      const db = req.result
      if (signal.aborted) {
        db.close()
        reject(signal.reason)
        return
      }
      const tx = db.transaction('clips', 'readonly')
      const store = tx.objectStore('clips')
      let first: Source | undefined
      for (const source of sources.values()) {
        const lookup = store.getKey(source.key)
        lookup.onsuccess = () => {
          if (lookup.result === undefined) first ??= source
        }
      }
      tx.onabort = () => reject(tx.error)
      tx.oncomplete = () => resolve(first)
      db.close()
    }
  })
}

export type MissingSource = Source
export async function checkCandidate(project: Project, source: Source, file: File) {
  const fr = project.locale === 'fr'
  if (source.kind === 'clip') {
    if (file.size > 200e6 || !/\.(webm|mp4)$/i.test(file.name))
      throw Error(fr ? 'MP4 ou WebM · 200 Mo maximum.' : 'MP4 or WebM · 200 MB maximum.')
    await verifyClipIdentity(file,source,project.locale)
    const video = await localVideo(file, project.locale)
    try {
      if (Math.abs(source.seconds - video.duration) > 0.05 || source.seconds > video.duration + 1e-6)
        throw Error(fr ? 'La durée diffère de l’original.' : 'The duration differs from the original.')
    } finally {
      releaseVideo(video)
    }
    return { file, preview: file }
  }
  const { modelLimit, inspect } = await import('./models/source')
  if (file.size > modelLimit) throw Error('32 MiB maximum')
  const data = await file.arrayBuffer()
  const { hash } = await import('../media/versopack')
  if ((await hash(new Uint8Array(data))) !== source.asset)
    throw Error(fr ? 'Choisissez le modèle original.' : 'Choose the exact original model.')
  const type = inspect(data).binary ? 'model/gltf-binary' : 'model/gltf+json'
  const { verifyModel } = await import('../projects/dependencies')
  const name = await verifyModel(project, source.asset, data, type)
  const original = new File([data], name, { type })
  const { derive } = await import('./models/derive')
  return {
    file: original,
    preview: await derive(original, source.model, 0, project.pages[source.scene - 1].duration, 'still'),
  }
}
