import { renderer, retrieve } from '../../src/features/video/motion.ts'
import { video } from '../../src/features/video/encode.ts'
import { makeBackup, openBackup } from '../../src/features/projects/portable.ts'

export async function prove(p, key) {
  p.name += ' · QA'
  // The supplied presenter occupies the centre, behind the right-hand text.
  // Reframe the editable test copy only, never the installed starter.
  for (const page of p.pages) {
    if (page.timing?.stage) {
      page.timing.stage.frame = 'left'
      page.fill = '#faf6ed'
    }
  }
  const { project, restore } = await openBackup(await makeBackup(p), 'copy')
  await restore(async () => {})
  if (
    project.id === p.id ||
    !project.name.includes('QA') ||
    JSON.stringify(p.narrationScript) !== JSON.stringify(project.narrationScript)
  )
    throw Error('motion copy')
  const { clipKey, saveClip } = await import('../../src/features/video/motion.ts')
  const { hash } = await import('../../src/features/media/versopack.ts')
  for (const g of project.pages) {
    const asset = g.timing?.model?.asset
    if (!asset) continue
    const original = await saveClip(clipKey(project.id, asset))
    if (!original || (await hash(new Uint8Array(await original.arrayBuffer()))) !== asset)
      throw Error('Model bytes changed')
  }
  await window.persistQA?.('projects', project)
  const engine = renderer(),
    c = document.createElement('canvas')
  try {
    for (const g of project.pages) {
      const draw = async (t) => {
        await engine.draw(c, project, g, t, retrieve(project.id, g), 0.35, undefined, 0.35)
        return c.getContext('2d').getImageData(0, 0, c.width, c.height).data
      }
      const a = await draw(0.08),
        b = await draw(g.duration * 0.39)
      const error = (frame) => a.reduce((total, v, i) => total + Math.abs(v - frame[i]), 0) / a.length
      const drift = error(await draw(0.08)),
        movement = error(b)
      if (movement <= drift || drift > 0.15)
        throw Error(
          'motion seek: ' +
            key +
            ' scene ' +
            project.pages.indexOf(g) +
            ' movement ' +
            movement +
            ' drift ' +
            drift,
        )
    }
  } finally {
    engine.dispose()
  }
  const movie = await video(
    project,
    () => {},
    'proof',
    () => {},
  )
  const reader = new FileReader()
  await new Promise((resolve, reject) => {
    reader.onload = resolve
    reader.onerror = reject
    reader.readAsDataURL(movie)
  })
  await window.saveMotionProof(
    key,
    reader.result.split(',')[1],
    project.pages.reduce((s, g) => s + g.duration, 0),
  )
}

export async function collection(pack) {
  const { choices, materialize } = await import('../../src/features/animation/packMotion.ts')
  const { blankPage, createProject } = await import('../../src/features/projects/model.ts')
  const { validLayers } = await import('../../src/features/layers/layers.ts')
  const { newModel } = await import('../../src/features/video/models/model.ts')
  const { inspect } = await import('../../src/features/video/models/source.ts')
  const { clipKey, saveClip } = await import('../../src/features/video/motion.ts')
  const { defaults } = await import('../../src/features/animation/timing.ts')
  const p = {
    ...createProject(),
    name: 'Collection',
    format: 'custom-960x540',
    videoProject: true,
    pages: [],
  }
  const scene = () => ({
    ...blankPage(),
    duration: 4,
    layers: [],
    fill: '#faf6ed',
    timing: { ...defaults, fps: 24 },
  })
  const entries = choices(pack)
  if (entries.length !== 12) throw Error('Missing recipes: ' + entries.length)
  // A partial rig or mismatched drawing is not an editable import.
  for (const entry of [entries.find((e) => e.action), entries.find((e) => !e.action)]) {
    const row = pack.manifest.resources.find((r) => r.file === entry.path)
    const blobs = new Map(pack.blobs)
    if (entry.action) {
      const part = pack.manifest.resources.find((r) =>
        r.file.startsWith(entry.path.split('/motions/')[0] + '/parts/'),
      )
      blobs.delete(part.sha256)
    } else {
      const recipe = JSON.parse(await blobs.get(row.sha256).text())
      recipe.strokes[0].operation = 'unsupported'
      blobs.set(row.sha256, new Blob([JSON.stringify(recipe)]))
    }
    const rejected = await materialize({ ...pack, blobs }, entry, p.format, 4).then(
      () => false,
      () => true,
    )
    if (!rejected) throw Error('Incomplete recipe accepted')
  }
  for (const entry of entries) {
    const g = scene()
    g.layers = await materialize(pack, entry, p.format, g.duration)
    if (!validLayers(g) || g.layers.length < 4) throw Error('Bad layers: ' + entry.path)
    if (
      entry.path.includes('growth-chart') ||
      entry.path.includes('wave.') ||
      entry.path.includes('explain.')
    )
      p.pages.push(g)
  }
  for (const meta of pack.manifest.assets.filter((a) => a.type === 'model')) {
    const blob = pack.blobs.get(meta.sha256),
      info = inspect(await blob.arrayBuffer())
    await saveClip(clipKey(p.id, meta.sha256), new File([blob], 'original.glb', { type: meta.mime }))
    const g = scene()
    delete g.layers
    g.timing.model = { ...newModel(meta.sha256), orbit: 40, clip: info.clips.length ? 0 : -1 }
    p.pages.push(g)
  }
  if (p.pages.length !== 7) throw Error('Missing collection scenes')
  await prove(p, 'collection1')
}
