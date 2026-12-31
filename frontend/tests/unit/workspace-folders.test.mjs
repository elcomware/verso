import assert from 'node:assert/strict'
import test from 'node:test'
import { foldersOf, storeFolders } from '../../src/features/workspace/workspaceFolders.ts'

function fixture(t) {
  const data = new Map()
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  t.after(() =>
    original
      ? Object.defineProperty(globalThis, 'localStorage', original)
      : Reflect.deleteProperty(globalThis, 'localStorage'),
  )
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => data.set(key, value),
    },
  })
  return data
}
const folder = { name: 'Press', id: 'press', items: ['document:one', 'two'] }
test('a stale folder change cannot overwrite another window or another workspace', (t) => {
  const data = fixture(t)
  assert.equal(storeFolders('mine', [], [folder]), true)
  const old = foldersOf('mine')
  assert.equal(storeFolders('mine', old, [{ ...folder, name: 'Launch' }]), true)
  assert.equal(storeFolders('mine', old, []), false)
  assert.deepEqual(foldersOf('mine'), [{ ...folder, name: 'Launch' }])
  assert.deepEqual([...data.keys()], ['mine.folders'])
})
test('folder data stays intact when invalid or read-only', (t) => {
  const data = fixture(t)
  const broken = JSON.stringify([{ ...folder, items: [null] }])
  data.set('mine.folders', broken)
  assert.throws(() => storeFolders('mine', [], [folder]), /Invalid folders/)
  assert.equal(data.get('mine.folders'), broken)
  t.mock.method(localStorage, 'setItem', () => {
    throw Error('storage full')
  })
  assert.throws(() => storeFolders('other', [], [folder]), /storage full/)
  assert.deepEqual(foldersOf('other'), [])
})
