import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compareVersions, history, parseVersion, versionName } from '../../src/features/drive/driveVersions.ts'
import { validDriveName } from '../../src/features/drive/driveDraft.ts'

const hash = (letter) => letter.repeat(64)
const project = { name: 'École / 界'.repeat(42), id: 'p'.repeat(64) }
function version(digest, parent) {
  const file = {
    name: versionName(project, hash(digest), parent ? hash(parent) : ''),
    id: digest, digest: hash(digest), parentId: 'root', size: 1024, folder: false, mime: 'application/json',
  }
  assert.ok(validDriveName(file.name))
  return parseVersion(file)
}
const a = version('a')
const b = version('b', 'a')
const c = version('c', 'b')
const base = { remote: hash('a'), local: hash('f') }

test('Drive versions match the file digest and preserve the stable project identity', () => {
  assert.equal(a.id, project.id)
  assert.equal(parseVersion({ ...a.file, digest: hash('c') }), undefined)
  assert.equal(parseVersion({ ...a.file, name: 'Old backup.json' }), undefined)
  assert.equal(parseVersion({ ...a.file, size: 20 << 20 }), undefined)
})
test('Devices can start, receive, send and catch up across skipped versions in any list order', () => {
  assert.equal(compareVersions([], hash('a')), 'send')
  assert.equal(compareVersions([a], ''), 'receive')
  assert.equal(compareVersions([a], hash('a')), 'same')
  assert.equal(compareVersions([a], base.local, base), 'same')
  assert.equal(compareVersions([a], hash('d'), base), 'send')
  assert.equal(compareVersions([b, a, c], base.local, base), 'update')
  assert.equal(compareVersions([b, a, c], hash('d'), base), 'conflict')
  assert.equal(compareVersions([], base.local, base), 'missing')
  assert.equal(compareVersions([a], hash('d')), 'conflict')
})
test('Concurrent uploads, missing history and cycles cannot replace a local draft', () => {
  for (const versions of [[a, b, version('d','a')], [b], [a, a], [b, version('a', 'b')], [a, c]]) {
    assert.equal(history(versions).intact, false)
    assert.equal(compareVersions(versions, base.local, base), 'conflict')
  }
})
