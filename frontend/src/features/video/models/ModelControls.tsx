import { ModelReview, type ModelCandidate } from './ModelReview'
import {useOperation} from '../../../ui/useOperation'
import { saveBlob } from '../../../adapters/platform'
import { usePolicy } from '../../../app/Policy'
import { useEffect, useRef, useState } from 'react'
import { creativeLibrary } from '../../../adapters/creativeLibrary'
import { hash } from '../../media/versopack'
import type { Installed } from '../../../ports/creative'
import { clipKey, saveClip } from '../motion'
import {validSourceName} from '../../animation/videoSource'
import { newModel, modelCameraDistance,modelViewPresets,type Model3D } from './model'
import { inspect, modelLimit } from './source'
import '../stage3d/stageControls.css'

const controls = [
  ['x', 'X (%)', 'X (%)', 0, 100],
  ['y', 'Y (%)', 'Y (%)', 0, 100],
  ['size', 'Size (%)', 'Taille (%)', 1, 300],
  ['yaw', 'Orbit (°)', 'Orbite (°)', -360, 360],
  ['pitch', 'Elevation (°)', 'Élévation (°)', -90, 90],
  ['orbit', 'Turn (°/s)', 'Rotation (°/s)', -180, 180],
  ['light', 'Key light', 'Éclairage', 0, 4],
] as const
export function ModelControls({
  model,
  change,
  project,
  workspace,
  fr,
  time,
  duration,
}: {
  time: number
  duration: number
  model?: Model3D
  change: (next?: Model3D) => void
  project: string
  workspace?: string
  fr: boolean
}) {
  const policy = usePolicy()
  const begin=useOperation(workspace,project,model?.asset,policy.plan,policy.can('assets.read'),policy.can('projects.write'),policy.enabled('video.stage'),policy.enabled('packs'))
  const t = (en: string, french: string) => (fr ? french : en)
  const [info, set] = useState<ReturnType<typeof inspect>>(),
    [error, warn] = useState(''),
    [busy, wait] = useState(false)
  const [packs, list] = useState<Installed[]>([])
  const [candidate, review] = useState<ModelCandidate>()
  useEffect(() => { review(undefined); warn('') }, [project, workspace, model?.asset])
  const picker = useRef<HTMLInputElement>(null)
  useEffect(() => {
    let live = true
    list([])
    if (workspace)
      creativeLibrary(workspace)
        .list()
        .then((rows) => {
          if (live) list(rows)
        })
        .catch(() => {})
    return () => {
      live = false
    }
  }, [workspace])
  useEffect(() => {
    let live = true
    set(undefined)
    if (model)
      saveClip(clipKey(project, model.asset))
        .then(async (file) => {
          if (!file) throw Error()
          const result = inspect(await file.arrayBuffer())
          if (live) set(result)
        })
        .catch(() => {
          if (live) warn(t('Relink the original model.', 'Reliez le modèle original.'))
        })
    return () => {
      live = false
    }
  }, [project, model?.asset])
  async function add(read: () => Promise<Blob>,providedName?:string) {
    if(!policy.requireAccess('video.stage'))return
    const guard=begin()
    wait(true)
    warn('')
    try {
      const file = await read()
      if (file.size > modelLimit) throw Error('32 MiB maximum')
      const data = await file.arrayBuffer()
      const { loadModel } = await import('./render')
      const loaded = await loadModel(data)
      const { binary, clips } = loaded.info
      loaded.dispose()
      const asset = await hash(new Uint8Array(data))
      guard()
      const original=file instanceof File?file.name:providedName
      const name=validSourceName(original)?original:binary?'model.glb':'model.gltf'
      const placement:Model3D={...newModel(asset),...model,asset,clip:clips.length?0:-1}
      // Do not inherit the previous asset's filename when replacing a model.
      delete placement.name
      if(validSourceName(original))placement.name=original
      review({
        file: new File([data], name, { type: binary ? 'model/gltf-binary' : 'model/gltf+json' }),
        info: loaded.info,
        placement,
        guard,
      })
    } catch (e) {
      warn(
        e instanceof Error && /Unsupported|maximum/.test(e.message)
          ? e.message
          : t(
              'Use a self-contained glTF 2 file with supported geometry and textures.',
              'Utilisez un fichier glTF 2 autonome avec géométrie et textures compatibles.',
            ),
      )
    } finally {
      wait(false)
    }
  }
  async function confirm(placement: Model3D) {
    if (!candidate || busy || !policy.requireAccess('video.stage')) return
    const { file, guard } = candidate
    wait(true)
    try {
      guard()
      const key = clipKey(project, placement.asset)
      if (!(await saveClip(key))) {
        const name = placement.name??(candidate.info.binary?'model.glb':'model.gltf')
        await saveClip(key, new File([file], name, { type: file.type }), true, guard)
      }
      guard()
      change(placement)
      review(undefined)
      warn('')
    } catch {
      warn(t('Could not store this model. Check storage and choose the file again.',
        'Stockage impossible. Vérifiez l’espace libre et resélectionnez le fichier.'))
    } finally { wait(false) }
  }
  async function exportImage(kind: 'still' | 'outline' | 'strip') {
    if (!model || !policy.requireAccess('export.png')) return
    wait(true)
    warn('')
    try {
      const file = await saveClip(clipKey(project, model.asset))
      if (!file) throw Error()
      const { derive } = await import('./derive')
      await saveBlob(await derive(file, model, time, duration, kind), 'Verso-' + kind + '.png')
    } catch {
      warn(t('Could not create the image.', 'Impossible de créer cette image.'))
    } finally {
      wait(false)
    }
  }
  return (
    <div className="model-controls">
      <input
        hidden
        ref={picker}
        type="file"
        accept=".glb,.gltf"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) void add(async () => file)
        }}
      />
      <button
        type="button"
        className="pe-btn outline"
        disabled={busy}
        onClick={() => picker.current?.click()}
      >
        {model ? t('Replace', 'Remplacer') : t('Import', 'Importer')} GLB / glTF
      </button>
      <small>
        {t(
          'Embedded GLB/glTF · 32 MiB max. CPU flat proof: 30k triangles. Full render requires WebGL 2; no material editor.',
          'GLB/glTF intégré · 32 Mio max. Aperçu CPU en aplats : 30 k triangles. Rendu complet avec WebGL 2 ; pas d’éditeur de matériaux.',
        )}
      </small>
      {workspace && policy.enabled('packs') && policy.can('assets.read') &&
        packs
          .filter((p) => !p.manifest.privateWorkspace)
          .flatMap((pack) =>
            pack.assets
              .filter((a) => a.meta.type === 'model')
              .map(({ meta }) => (
                <button
                  type="button"
                  disabled={busy}
                  key={pack.manifest.id + ':' + meta.id}
                  onClick={() =>
                    add(async () => (await creativeLibrary(workspace).open(pack)).blobs.get(meta.sha256)!,meta.file.split('/').at(-1))
                  }
                >
                  {meta.names[fr ? 'fr' : 'en']} · {pack.manifest.source} · {pack.manifest.license}
                </button>
              )),
          )}
      {candidate ? <ModelReview key={candidate.placement.asset} candidate={candidate} busy={busy}
        fr={fr} replacing={!!model} error={error} time={time} duration={duration}
        choose={() => picker.current?.click()} confirm={confirm}
        close={() => { if (!busy) { review(undefined); warn('') } }} />
        : error && <small role="alert">{error}</small>}
      {model && (
        <>
          <div className="vm-model-identity">
            <b title={model.name??model.asset}>{model.name??t('Imported 3D model','Modèle 3D importé')}</b>
            <small>{model.asset.slice(0,12)} · {t('Original checksum','Empreinte originale')}</small>
          </div>
          {info && (
            <>
              <small>
                {info.rig
                  ? t('Skinned mesh', 'Maillage articulé')
                  : t('Object · no skin', 'Objet · sans squelette')}{' '}
                · {info.clips.length} {info.clips.length === 1 ? 'clip' : 'clips'} · {info.triangles}{' '}
                triangles
                {info.unsupported.length > 0 && (
                  <>
                    {' '}
                    · {t('Ignored', 'Ignoré')} : {info.unsupported.join(', ')}
                  </>
                )}
              </small>
              {!!info.clips.length && (
                <label>
                  Animation
                  <select
                    aria-label="Animation"
                    value={model.clip}
                    onChange={(e) => change({ ...model, clip: +e.target.value })}
                  >
                    <option value={-1}>{t('Rest pose', 'Pose de repos')}</option>
                    {info.clips.map((name, i) => (
                      <option key={i} value={i}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {!!info.clips.length&&model.clip>=0&&<label>
                {t('Animation speed','Vitesse de l’animation')} · {(model.clipSpeed??1).toFixed(2)}×
                <input type="range" min={.25} max={2} step={.25} aria-label={t('Animation speed','Vitesse de l’animation')}
                  value={model.clipSpeed??1} onChange={e=>change({...model,clipSpeed:+e.target.value})}/>
              </label>}
            </>
          )}
          <details className="stage3d-extra" open>
            <summary>{t('Camera','Caméra')}</summary>
            <label>
              {t('View','Vue')}
              <select aria-label={t('View','Vue')} title={t('Azimuth preset; elevation remains independent.','Préréglage d’azimut ; élévation indépendante.')}
                value={model.yaw} onChange={e=>change({...model,yaw:+e.target.value})}>
                {!modelViewPresets.some(view=>view.yaw===model.yaw)&&<option value={model.yaw}>{t('Custom','Personnalisée')} · {model.yaw}°</option>}
                {modelViewPresets.map(view=><option key={view.yaw} value={view.yaw}>{t(view.en,view.fr)}</option>)}
              </select>
            </label>
            <label>
              {t('Camera distance','Distance caméra')} · {modelCameraDistance(model).toFixed(1)}×
              <input type="range" min={2.5} max={8} step={.1} aria-label={t('Camera distance','Distance caméra')}
                title={t('Distance in multiples of the model bounding radius, not metres.','Distance en multiples du rayon du modèle, pas en mètres.')}
                value={modelCameraDistance(model)} onChange={e=>{
                  const next={...model},value=+e.target.value
                  if(value===3.3)delete next.cameraDistance
                  else next.cameraDistance=value
                  change(next)
                }}/>
            </label>
            <div className="stage3d-pair">
            {controls.filter(([key])=>key==='yaw'||key==='pitch'||key==='orbit').map(([key, en, french, min, max]) => (
              <label key={key}>
                {t(en, french)} · {model[key]}
                <input
                  aria-label={t(en, french)}
                  type="range"
                  min={min}
                  max={max}
                  step={1}
                  value={model[key]}
                  onChange={(e) => change({ ...model, [key]: +e.target.value })}
                />
              </label>
            ))}
            </div>
          </details>
          <details className="stage3d-extra">
            <summary>{t('Placement','Placement')} · {model.size}%</summary>
            <div className="stage3d-pair">{controls.filter(([key])=>key==='x'||key==='y'||key==='size').map(([key,en,french,min,max])=><label key={key}>
              {t(en,french)} · {model[key]}
              <input aria-label={t(en,french)} type="range" min={min} max={max} step={1} value={model[key]}
                onChange={e=>change({...model,[key]:+e.target.value})}/>
            </label>)}</div>
          </details>
          <details className="stage3d-extra">
            <summary>{t('Lighting','Éclairage')} · {model.light.toFixed(1)}</summary>
            <label>{t('Key light','Éclairage principal')} · {model.light}
              <input aria-label={t('Key light','Éclairage')} type="range" min={0} max={4} step={.1} value={model.light}
                onChange={e=>change({...model,light:+e.target.value})}/>
            </label>
          </details>
          <details>
            <summary>{t('Create PNG copy', 'Créer une copie PNG')}</summary>
            <div className="stage3d-pair">
              {(
                [
                  ['still', 'Still', 'Image'],
                  ['outline', 'Silhouette outline', 'Contour'],
                  ['strip', '8-frame strip', 'Bande de 8 images'],
                ] as const
              ).map(([kind, en, label]) => (
                <button
                  type="button"
                  disabled={busy}
                  data-access="export.png"
                  key={kind}
                  onClick={() => void exportImage(kind)}
                >
                  {t(en, label)}
                </button>
              ))}
            </div>
          </details>
          <button type="button" className="vm-remove" onClick={() => change()}>
            {t('Remove model', 'Retirer le modèle')}
          </button>
        </>
      )}
    </div>
  )
}
