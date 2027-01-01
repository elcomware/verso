import assert from 'node:assert/strict'
import { restoreToFolder } from '../../src/features/workspace/restoreTrash.ts'
import { readTrash, updateTrash } from '../../src/features/projects/projectTrash.ts'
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
      removeItem: key=>data.delete(key),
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


test('restore chooses a real nested folder or root without altering others',t=>{
  fixture(t)
  const nested={id:'spring',name:'Spring',items:['three'],parent:'press'}
  assert.ok(storeFolders('mine',[],[folder,nested]))
  assert.ok(updateTrash('mine','two',false))
  assert.ok(updateTrash('mine','other-project',false))
  assert.ok(updateTrash('other','two',false))
  assert.deepEqual(restoreToFolder('mine','two',{expected:foldersOf('mine'),folder:'spring'}),
    {status:'restored',ids:['other-project']})
  assert.deepEqual(foldersOf('mine'),[{...folder,items:['document:one']},{...nested,items:['three','two']}])
  assert.deepEqual(readTrash('other'),['two'])
  assert.ok(updateTrash('mine','two',false))
  assert.equal(restoreToFolder('mine','two',{expected:foldersOf('mine'),folder:''}).status,'restored')
  assert.deepEqual(foldersOf('mine'),[{...folder,items:['document:one']},nested])
  assert.deepEqual(readTrash('mine'),['other-project'])
})

test('restore rejects missing or stale folder choices and missing Trash markers',t=>{
  fixture(t)
  const target={id:'spring',name:'Spring',items:[]}
  assert.ok(storeFolders('mine',[],[folder,target]))
  assert.ok(updateTrash('mine','two',false))
  const expected=foldersOf('mine')
  assert.equal(restoreToFolder('mine','two',{expected,folder:'unknown'}).status,'changed')
  assert.ok(storeFolders('mine',expected,[folder,{...target,name:'Updated'}]))
  assert.equal(restoreToFolder('mine','two',{expected,folder:'spring'}).status,'changed')
  assert.equal(restoreToFolder('mine','another',{expected:foldersOf('mine'),folder:'spring'}).status,'changed')
  assert.deepEqual(readTrash('mine'),['two'])
  assert.deepEqual(foldersOf('mine'),[folder,{...target,name:'Updated'}])
})

test('failed Trash write rolls back folder membership without losing project marker',t=>{
  const data=fixture(t)
  const target={id:'spring',name:'Spring',items:[]}
  assert.ok(storeFolders('mine',[],[folder,target]))
  assert.ok(updateTrash('mine','two',false))
  const expected=foldersOf('mine')
  t.mock.method(localStorage,'setItem',(key,value)=>{
    if(key==='mine.trash')throw Error('storage full')
    data.set(key,value)
  })
  assert.equal(restoreToFolder('mine','two',{expected,folder:'spring'}).status,'storage')
  assert.deepEqual(readTrash('mine'),['two'])
  assert.deepEqual(foldersOf('mine'),expected)
})

test('a concurrent folder edit is never overwritten by failed-restore rollback',t=>{
  const data=fixture(t)
  const target={id:'spring',name:'Spring',items:[]}
  assert.ok(storeFolders('mine',[],[folder,target]))
  assert.ok(updateTrash('mine','two',false))
  const expected=foldersOf('mine')
  const changed=[{...folder,items:['document:one']},{...target,name:'Other window',items:['two','new']}]
  t.mock.method(localStorage,'setItem',(key,value)=>{
    if(key==='mine.trash'){ data.set('mine.folders',JSON.stringify(changed));throw Error('storage full') }
    data.set(key,value)
  })
  assert.equal(restoreToFolder('mine','two',{expected,folder:'spring'}).status,'rollback')
  assert.deepEqual(readTrash('mine'),['two'])
  assert.deepEqual(foldersOf('mine'),changed)
})
