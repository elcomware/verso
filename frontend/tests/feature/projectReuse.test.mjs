import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { createProject } from '../../src/features/projects/model.ts'
import { defaults } from '../../src/features/animation/timing.ts'
import { newModel } from '../../src/features/video/models/model.ts'

// Keep the real workspace binding logic. Supply only the installed host's answer.
const code = await build({
  stdin: {
    resolveDir: fileURLToPath(new URL('../../src/', import.meta.url)),
    contents: `export { prepareProject } from './features/workspace/projectReuse'
      export { bindOwnerScope, revokeOwnerScope } from './adapters/ownerScope'`,
  },
  bundle: true, format: 'esm', write: false,
  define: { 'import.meta.url': JSON.stringify(import.meta.url) },
  plugins: [{ name: 'local-host', setup(builder) {
    builder.onLoad({ filter: /adapters\/wails\.ts$/ }, () => ({
      contents: "export const native=true, invoke=async method=>method==='OwnerWorkspace'?'a'.repeat(32):''",
    }))
  }}],
})
const { prepareProject, bindOwnerScope, revokeOwnerScope } = await import(
  'data:text/javascript;base64,' + Buffer.from(code.outputFiles[0].text).toString('base64'))

const rights = (blocked, limit = 20) => ({
  enabled: key => key !== blocked,
  can: action => action !== blocked,
  projectLimit: () => limit,
})

test('A copy, restored revision or starter respects 3D scenes, animation controls and capacity', async () => {
  const source = { ...createProject(), videoProject: true }
  source.pages[0].timing = { ...defaults, model: newModel('a'.repeat(64)), fps: 60 }
  for (const intent of ['copy', 'restore', 'starter']) {
    for (const gate of ['video', 'video.stage', 'video.fps.60', 'assets.read']) {
      await assert.rejects(prepareProject(source, 'guest', rights(gate), intent), /permissions/)
    }
    await assert.rejects(prepareProject(source, 'guest', rights('', 0), intent), /permissions/)
    const saved = await prepareProject(source, 'guest', rights(), intent)
    assert.deepEqual(saved.pages[0].timing, source.pages[0].timing)
    assert.equal(saved.id === source.id, intent === 'restore')
  }
  await assert.rejects(prepareProject(source, 'guest', rights('tool.templates'), 'starter'))
  assert.equal((await prepareProject(source, 'guest', rights('video.stage'), 'rename')).id, source.id)
})

test('A reserved project can be copied in the verified owner workspace only', async () => {
  const owner = 'social-studio.device.organisation.' + 'a'.repeat(32)
  const source = { ...createProject(), name: 'Elcomware — internal' }
  await assert.rejects(prepareProject(source, owner, rights(), 'copy'), /Private/)
  await bindOwnerScope(owner)
  try {
    await assert.rejects(prepareProject(source, 'guest', rights(), 'copy'), /Private/)
    const copy = await prepareProject(source, owner, rights(), 'copy')
    assert.equal(copy.ownerRestricted, true)
    assert.notEqual(copy.id, source.id)
  } finally {
    revokeOwnerScope()
  }
})
