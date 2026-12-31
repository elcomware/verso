import { test } from 'node:test'
import assert from 'node:assert/strict'
import { browserDraftAllowed } from '../../src/adapters/offline/storage.ts'
import { createProject } from '../../src/features/projects/model.ts'
import {
  driveProjectBlob,
  driveDraftCopy,
  draftMime,
  draftLimit,
  driveDigest,
  validDriveName,
  localOriginalName,
} from '../../src/features/drive/driveDraft.ts'

test('Drive snapshots preserve exact saved JSON and restore with fresh identities', async () => {
  const project = { ...createProject(), revision: 4 }
  const data = driveProjectBlob(project)
  assert.equal(await data.text(), JSON.stringify(project))
  assert.match(await driveDigest(data), /^[0-9a-f]{64}$/)
  const copy = await driveDraftCopy(data)
  assert.equal(copy.revision, 0)
  assert.notEqual(copy.id, project.id)
  assert.notEqual(copy.id, (await driveDraftCopy(data)).id)
  assert.deepEqual(copy.pages, project.pages)
})
test('Both directions reject a private pack, malformed or oversized project', async () => {
  const doc = createProject()
  doc.pages[0].edition = 'account-brand'
  const data = (text) => new Blob([text], { type: draftMime })
  assert.throws(() => driveProjectBlob(doc))
  await assert.rejects(driveDraftCopy(data(JSON.stringify(doc))))
  await assert.rejects(driveDraftCopy(data('{}')))
  await assert.rejects(driveDraftCopy(data(new Uint8Array(draftLimit + 1))))
  assert.throws(() => driveProjectBlob({ ...doc, pages: [] }))
})
test('Media copies use safe names and known MIME extensions', () => {
  assert.equal(validDriveName('Lomé 🎨'), true)
  for (const name of ['x/y', 'x\\y', '..', ' a', '\npic', 'é'.repeat(201)])
    assert.equal(validDriveName(name), false)
  assert.equal(localOriginalName('Atelier.txt', 'audio/mp4'), 'Atelier.m4a')
  assert.throws(() => localOriginalName('x', 'text/html'))
})

test('Legacy reserved brand titles stay out of browser drafts and Drive in both directions', async () => {
  for (const dash of ['—', '–', '-']) {
    const project = { ...createProject(), name: 'ELCOMWARE ' + dash + ' Internal' }
    assert.equal(browserDraftAllowed(project), false)
    assert.throws(() => driveProjectBlob(project), /Private/)
    const incoming = new Blob([JSON.stringify(project)], { type: draftMime })
    await assert.rejects(driveDraftCopy(incoming), /Private/)
  }
  const publicWork = { ...createProject(), name: 'Elcomware white paper' }
  assert.ok(browserDraftAllowed(publicWork))
  assert.ok(await driveDraftCopy(driveProjectBlob(publicWork)))
})
