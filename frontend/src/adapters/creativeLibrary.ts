import {checkPendingTarget,recordPendingAllocation,type PendingTarget} from '../features/workspace/pendingRestore'
import { ownerScope } from './ownerScope.ts'
import type { Bundle, Installed, LibraryPort } from '../ports/creative'
import { accessible, allocate, copy, readOriginal, verify, type Directory } from './libraryFolder.ts'
import { hash } from '../ports/nativeFiles'

export function mediaDatabase(workspace: string) {
  if (!workspace) throw Error('Workspace required')
  const request = indexedDB.open('studio-media-' + workspace, 2)
  request.onupgradeneeded = () => {
    const db = request.result
    // Version one rows may have no original or digest. Keep them untouched.
    if (!db.objectStoreNames.contains('media')) db.createObjectStore('media', { keyPath: 'id' })
    db.createObjectStore('packs', { keyPath: 'manifest.id' })
    db.createObjectStore('blobs')
    db.createObjectStore('location')
  }
  return request
}
function request<T>(op: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    op.onsuccess = () => resolve(op.result)
    op.onerror = () => reject(op.error)
  })
}
async function transaction<T>(
  workspace: string,
  mode: IDBTransactionMode,
  run: (tx: IDBTransaction) => Promise<T>,
) {
  const db = await request(mediaDatabase(workspace))
  try {
    const tx = db.transaction(['packs', 'blobs', 'location','media'], mode)
    const completed = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onabort = () => reject(tx.error)
    })
    try {
      const result = await run(tx)
      await completed
      return result
    } catch (error) {
      try {
        tx.abort()
      } catch {}
      await completed.catch(() => {})
      throw error
    }
  } finally {
    db.close()
  }
}
type Root = { dir?: Directory; revision: number; imports?:boolean }
async function location(tx: IDBTransaction): Promise<Root> {
  return (await request(tx.objectStore('location').get('root'))) ?? { revision: 0 }
}
type ImportFile={source?:string;original?:Blob;vectorSource?:Blob;digest?:string}
const originalKey=(f:ImportFile)=>f.vectorSource?undefined:f.digest
async function entries(files:ImportFile[]){
  const blobs=new Map<string,Blob>()
  for(const file of files){
    if(file.source&&file.source!=='My uploads')continue
    if(file.original)blobs.set(originalKey(file)??await hash(new Uint8Array(await file.original.arrayBuffer())),file.original)
    if(file.vectorSource)blobs.set(file.digest??await hash(new Uint8Array(await file.vectorSource.arrayBuffer())),file.vectorSource)
  }
  return blobs
}
// Stage immutable files before starting a media transaction. The caller
// checks the same revision while committing the imported rows.
export async function stageImports(workspace:string,files:ImportFile[],guard:()=>void=()=>{}){
  const root=await transaction(workspace,'readonly',location)
  if(root.dir&&root.imports)await copy(root.dir,await entries(files),guard)
  return root.dir?.name
}
export async function openImports<T extends ImportFile>(dir:Directory,files:T[]){
  for(const file of files){
    if(file.source!=='My uploads')continue
    for(const field of ['original','vectorSource'] as const){
      const source=file[field]
      if(!source)continue
      const key=(field==='original'?originalKey(file):file.digest)??await hash(new Uint8Array(await source.arrayBuffer()))
      const blob=await readOriginal(dir,key)
      await verify(blob,key)
      file[field]=new Blob([blob],{type:source.type})
    }
  }
  return files
}
export function creativeLibrary(workspace: string, guard:()=>void=()=>{}): LibraryPort & {
  usage():Promise<{bytes:number;retained:number}>
  packSizes():Promise<Map<string,number>>
  external(): Promise<boolean>
  folder():Promise<{name:string;accessible:boolean;imports:boolean}|undefined>
  relocate(dir?:Directory,imports?:boolean): Promise<void>
} {
  function allowed(m: Installed['manifest']) {
    if (m.privateWorkspace) return m.privateWorkspace === workspace && ownerScope(workspace) === workspace
    return !/^elcomware\./i.test(m.id) && !m.starters?.some(s=>/^elcomware\./i.test(s.starterId))
  }
  const read = <T>(run: (tx: IDBTransaction) => Promise<T>) => transaction(workspace, 'readonly', run)
  // Filesystem writes cannot join an IndexedDB transaction. Publish only
  // verified, immutable content, then compare the workspace revision at commit.
  async function commit(snapshot: Root, run: (tx: IDBTransaction) => Promise<void>, dir = snapshot.dir) {
    await transaction(workspace, 'readwrite', async (tx) => {
      if ((await location(tx)).revision !== snapshot.revision) throw Error('Library changed')
      guard()
      await run(tx)
      guard()
      tx.objectStore('location').put({ dir, imports:snapshot.imports, revision: snapshot.revision + 1 }, 'root')
    })
  }
  return {
    list: async () => (await read((tx) => request<Installed[]>(tx.objectStore('packs').getAll()))).filter(p=>allowed(p.manifest)),
    // Count logical files once per active revision, even when thumbnails share an
    // original. Reading Blob.size requires neither file decoding nor drive access.
    packSizes: () => read(async tx => {
      const packs: Installed[] = await request(tx.objectStore('packs').getAll())
      const sizes = new Map<string,number>()
      const store = tx.objectStore('blobs')
      for (const {manifest:m} of packs) {
        if (!allowed(m)) continue
        const files = new Set<string>()
        for (const row of [...m.assets.flatMap(a=>[a,a.thumbnail,a.preview]),...(m.resources??[]),...(m.starters??[])])
          if (row) files.add(row.sha256)
        let size = 0
        for (const digest of files) {
          const file: Blob|undefined = await request(store.get(digest))
          if (!file) { size = -1; break }
          size += file.size
        }
        if (size >= 0) sizes.set(m.id+'@'+m.version,size)
      }
      return sizes
    }),
    usage:()=>read(async tx=>{
      const referenced=new Set<string>()
      const packs:Installed[]=await request(tx.objectStore('packs').getAll())
      for(const p of packs) for(const revision of [p,p.previous]){
        const m=revision?.manifest
        if(m)for(const row of [...m.assets.flatMap(a=>[a,a.thumbnail,a.preview]),...(m.resources??[]),...(m.starters??[])])if(row)referenced.add(row.sha256)
      }
      const store=tx.objectStore('blobs')
      let bytes=0,retained=0
      for(const key of await request(store.getAllKeys())){
        const blob:Blob=await request(store.get(key))
        bytes+=blob.size
        if(!referenced.has(String(key)))retained+=blob.size
      }
      return {bytes,retained}
    }),
    external: async () => !!(await read(location)).dir,
    folder:async()=>{
      const {dir,imports}=await read(location)
      return dir?{name:dir.name,accessible:await accessible(dir),imports:!!imports}:undefined
    },
    async relocate(parent,imports=false) {
      const snapshot = await read(location)
      let dir:Directory|undefined
      if (parent) {
        // Never publish unreferenced or private pack files, even after revocation.
        const keys = new Set<string>()
        for (const pack of await this.list()) for (const item of [pack,pack.previous]) {
          if(!item || item.manifest.privateWorkspace) continue
          const m=item.manifest
          for(const row of [...m.assets.flatMap(a=>[a,a.thumbnail,a.preview]),...(m.resources??[]),...(m.starters??[])]) if(row)keys.add(row.sha256)
        }
        const files=imports?await entries(await read(tx=>request(tx.objectStore('media').getAll()))):new Map<string,Blob>()
        for (const key of keys) {
          const blob=await read(tx=>request<Blob>(tx.objectStore('blobs').get(key)))
          if(!blob)throw Error('Missing original')
          files.set(key,blob)
        }
        guard()
        const size=[...files.values()].reduce((n,file)=>n+file.size,0)
        dir=await allocate(parent,size)
        await copy(dir,files,guard)
      }
      // Explicit recovery can switch back to the retained device copy even
      // if the drive is gone. Never switch roots in response to an I/O error.
      await commit({ ...snapshot, dir, imports }, async () => {})
    },
    async install(packs, expected) {
      if(expected && (packs.length !== 1 || packs[0].manifest.id !== expected.id || packs[0].manifest.version <= expected.version))
        throw Error('Invalid update')
      const snapshot = await read(location)
      for (const { manifest } of packs)
        if (!allowed(manifest))
          throw Error('Private workspace only')
      for (const pack of packs) {guard();if (snapshot.dir && !pack.manifest.privateWorkspace) await copy(snapshot.dir, pack.blobs, guard)}
      await commit(snapshot, async (tx) => {
        const catalog = tx.objectStore('packs'),
          store = tx.objectStore('blobs')
        for (const { manifest, assets, blobs } of packs) {
          if(!allowed(manifest)) throw Error('Private workspace only')
          const previous: Installed = await request(catalog.get(manifest.id))
          if(expected && JSON.stringify(previous?.manifest) !== JSON.stringify(expected))
            throw Error('Stale revision')
          if (
            previous &&
            (!allowed(previous.manifest) || previous.manifest.version > manifest.version ||
              (previous.manifest.version === manifest.version &&
                JSON.stringify(previous.manifest) !== JSON.stringify(manifest)))
          )
            throw Error('Conflicting pack revision')
          for (const [key, blob] of blobs) store.put(blob, key)
          const prior =
            previous && previous.manifest.version < manifest.version
              ? { manifest: previous.manifest, assets: previous.assets }
              : previous?.previous
          catalog.put({ manifest, assets, previous: prior })
        }
      })
    },
    async rollback(pack) {
      if (!pack.previous) throw Error('No previous revision')
      const snapshot = await read(location)
      await this.open(pack.previous)
      await commit(snapshot, async (tx) => {
        const catalog = tx.objectStore('packs')
        const current: Installed = await request(catalog.get(pack.manifest.id))
        if (current?.manifest.version !== pack.manifest.version || !current.previous)
          throw Error('Stale revision')
        catalog.put(current.previous)
      })
    },
    async remove(id, version) {
      await commit(await read(location), async (tx) => {
        const catalog = tx.objectStore('packs')
        const current = await request(catalog.get(id))
        if (current?.manifest.version !== version || !allowed(current.manifest)) throw Error('Stale revision')
        catalog.delete(id) // Never collect originals on uninstall or upgrade.
      })
    },
    async open(pack) {
      if(!allowed(pack.manifest)) throw Error('Private workspace only')
      const current:Installed = await read(tx=>request(tx.objectStore('packs').get(pack.manifest.id)))
      if(!current || !allowed(current.manifest) ||
        ![current,current.previous].some(item=>item && JSON.stringify(item.manifest)===JSON.stringify(pack.manifest)))
        throw Error('Unknown or changed pack')
      const { dir } = await read(location)
      const blobs = new Map<string, Blob>()
      for (const r of [
        ...pack.manifest.assets.flatMap((a) => [a, a.thumbnail, a.preview]),
        ...(pack.manifest.resources ?? []),
        ...(pack.manifest.starters ?? []),
      ]) {
        if (!r || blobs.has(r.sha256)) continue
        const blob = dir && !pack.manifest.privateWorkspace
          ? await readOriginal(dir,r.sha256)
          : await read((tx) => request(tx.objectStore('blobs').get(r.sha256)))
        await verify(blob, r.sha256)
        blobs.set(r.sha256, new Blob([blob], { type: r.mime }))
      }
      if(!allowed(pack.manifest)) throw Error('Private workspace only')
      return { ...pack, blobs }
    },
  }
}

// Distinct keyspace: a project cannot turn a pack or provider digest into
// permission to retrieve its original. No filesystem path comes from a file.
export async function imageOriginal(workspace:string,digest:string,original?:Blob):Promise<Blob>{
  const key='project-image:'+digest
  if(original)await verify(original,digest)
  const blob=await transaction(workspace,original?'readwrite':'readonly',async tx=>{
    const store=tx.objectStore('location')
    if(original)await request(store.put(original,key))
    return original??await request<Blob>(store.get(key))
  })
  await verify(blob,digest)
  return blob
}


// Staging uses the target capability, not a workspace ID from the archive.
// Duplicate image references reuse only the identical, digest-verified blob.
export async function stageProjectImage(target:PendingTarget,digest:string,original:Blob){
  const workspace=checkPendingTarget(target),key='project-image:'+digest
  await verify(original,digest)
  checkPendingTarget(target)
  const created=await transaction(workspace,'readwrite',async tx=>{
    checkPendingTarget(target)
    const store=tx.objectStore('location')
    const prior=await request<Blob|undefined>(store.get(key))
    if(prior)return false
    checkPendingTarget(target)
    await request(store.add(original,key))
    return true
  })
  if(created)recordPendingAllocation(target,()=>transaction(workspace,'readwrite',async tx=>{
    await request(tx.objectStore('location').delete(key))
  }))
  checkPendingTarget(target)
  await imageOriginal(workspace,digest)
  checkPendingTarget(target)
}
