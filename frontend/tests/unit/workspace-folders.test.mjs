import assert from 'node:assert/strict'
import test from 'node:test'
import { foldersOf, storeFolders, folderPath, canPlaceFolder, removeFolder } from '../../src/features/workspace/workspaceFolders.ts'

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

test('nested folders preserve legacy roots, exact workspace scope, and paths',t=>{
  fixture(t)
  const nested={id:'child',name:'Spring',items:['three'],parent:'press'}
  assert.ok(storeFolders('mine',[],[folder,nested]))
  assert.deepEqual(foldersOf('mine'),[folder,nested])
  assert.deepEqual(folderPath(foldersOf('mine'),'child').map(f=>f.name),['Press','Spring'])
  assert.deepEqual(foldersOf('other'),[])
})

test('reject missing parents, cycles, duplicate ids, and excessive depth without writing',t=>{
  fixture(t)
  assert.ok(storeFolders('mine',[],[folder]))
  const saved=foldersOf('mine')
  const bad=[
    [folder,{id:'child',name:'Spring',items:[],parent:'missing'}],
    [{...folder,parent:'press'}],
    [{...folder,parent:'child'},{id:'child',name:'Spring',items:[],parent:'press'}],
    [folder,{...folder,name:'Duplicate'}],
    Array.from({length:9},(_,i)=>({id:'folder'+i,name:'Folder '+i,items:[],parent:i?'folder'+(i-1):undefined})),
  ]
  for(const list of bad){
    assert.throws(()=>storeFolders('mine',saved,list),/Invalid folders/)
    assert.deepEqual(foldersOf('mine'),saved)
  }
})

test('folder moves exclude self, descendants and depth overflow; parent removal promotes children',t=>{
  fixture(t)
  const child={id:'child',name:'Spring',items:['three'],parent:'press'}
  const grand={id:'grand',name:'Design',items:['four'],parent:'child'}
  const other={id:'other',name:'Other',items:[]}
  const list=[folder,child,grand,other]
  assert.equal(canPlaceFolder(list,'press','child'),false)
  assert.equal(canPlaceFolder(list,'press','press'),false)
  assert.equal(canPlaceFolder(list,'child','other'),true)
  assert.equal(canPlaceFolder(list,'child','missing'),false)
  const deep=Array.from({length:7},(_,i)=>({id:'level'+i,name:'Level '+i,items:[],parent:i?'level'+(i-1):undefined}))
  assert.equal(canPlaceFolder([...list,...deep],'press','level6'),false)
  const promoted=removeFolder(list,'press')
  assert.deepEqual(promoted,[{...child,parent:undefined},grand,other])
  assert.ok(storeFolders('mine',[],promoted))
  assert.deepEqual(folderPath(foldersOf('mine'),'grand').map(f=>f.name),['Spring','Design'])
})
