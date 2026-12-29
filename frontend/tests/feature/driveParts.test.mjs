import { test } from 'node:test'
import assert from 'node:assert/strict'
import { driveDigest, packageMime, packageLimit } from '../../src/features/drive/driveDraft.ts'
import { parseVersion, versionName } from '../../src/features/drive/driveVersions.ts'
import { splitFiles, partSize, validateParts, collectParts, publishParts } from '../../src/features/drive/driveParts.ts'

function mirror() {
  const items = new Map([['root', { id: 'root', parentId: '', name: 'Personal', folder: true }]])
  const data = new Map()
  let uploads = 0
  async function request(path, init) {
    const { pathname, searchParams: q } = new URL(path, 'https://verso.invalid')
    const parent = q.get('parent') || 'root'
    if (pathname === '/api/drive') return Response.json({
      folder: items.get(parent), entries: [...items.values()].filter(e => e.parentId === parent),
    })
    if (pathname === '/api/drive/download') return new Response(data.get(q.get('id')))
    const id = 'item-' + items.size
    let file
    if (pathname === '/api/drive/folder') {
      const body = JSON.parse(init.body)
      file = { id, name: body.name, parentId: body.parent, folder: true }
    } else {
      assert.equal(pathname, '/api/drive/upload')
      const blob = init.body
      uploads++
      file = { id, parentId: parent, folder: false, name: q.get('name'),
        size: blob.size, mime: blob.type, digest: await driveDigest(blob) }
      data.set(id, blob)
    }
    items.set(id, file)
    return Response.json(file)
  }
  return { data, request, count: () => uploads }
}

test('Drive splits a >48 MiB original, reuses identical frames, resumes and verifies full bytes', async () => {
  const block = new Uint8Array(partSize)
  const file = new Blob([block, block, block, 'tail'], { type: 'video/mp4' })
  const sum = await driveDigest(file)
  const inventory = new Map([[sum, file]])
  const { parts, frames } = await splitFiles(inventory)
  assert.equal(parts[sum].length, 4)
  assert.equal(frames.size, 2)
  const store = mirror()
  await publishParts(store.request, new Map([[...frames.entries()][0]]))
  await assert.rejects(collectParts(store.request, parts, inventory))
  await publishParts(store.request, frames)
  await publishParts(store.request, frames)
  assert.equal(store.count(), 2)
  const restored = (await collectParts(store.request, parts, inventory)).get(sum)
  assert.equal(restored.type, file.type)
  assert.equal(await driveDigest(restored), sum)
  const id = [...store.data.keys()].at(-1)
  const frame = store.data.get(id)
  store.data.set(id, new Blob([frame.slice(0, -1), 'x']))
  await assert.rejects(collectParts(store.request, parts, inventory))
})

test('Drive version formats and media manifests enforce type, count and bounded hashes', () => {
  const digest = '1'.repeat(64), item = { id: 'item', name: versionName({ id: 'p', name: 'Example' }, digest),
    mime: packageMime, folder: false, parentId: 'parent', digest, size: packageLimit }
  assert.equal(parseVersion(item).id, 'p')
  assert.equal(parseVersion({ ...item, size: packageLimit + 1 }), undefined)
  const inventory = new Map([[digest, { size: 200e6, type: 'video/mp4' }]])
  validateParts({ [digest]: Array(12).fill(digest) }, inventory)
  for (const parts of [{}, { [digest]: [digest] }, { [digest]: Array(12).fill('../private') },
    { [digest]: Array(12).fill(digest), unrelated: [digest] }]) assert.throws(() => validateParts(parts, inventory))
})
