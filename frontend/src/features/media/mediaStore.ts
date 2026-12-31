import { mediaDatabase, stageImports, openImports } from '../../adapters/creativeLibrary'
import { ImageProblem, sameImage } from './mediaFiles'
import { stock } from '../catalog/Art'
import type { Pack } from '../brand/brand'

import type { CreativeAsset, PackManifest } from '../../ports/creative'
export type ProviderRights = {
  source: string
  sourceUrl: string
  author: string
  license: string
  licenseUrl: string
  commercialUse: 'verify'
  redistribution: 'verify'
}
export type Asset = {
  provider?: ProviderRights
  // Inert, never rendered. Only sanitized SVG geometry is used for display.
  vectorSource?: Blob
  generatedFrom?: string
  packRef?: {pack:PackManifest;asset:CreativeAsset}
  id: string
  name: string
  source: 'Included on device' | 'My uploads' | 'Online stock' | 'Installed pack' | 'Generated'
  category: string
  src: string
  kind: 'Photo' | 'Background'
  collection: string
  tags: string
  credit?: string
  creditNote?: string
  origin?: string
  rights?: string
  digest?: string
  format?: string
  original?: Blob
}
// Keep the source permission when a built-in item is surfaced by another
// collection, the creative library or the offline search suggestions.
export function mediaRule(a: Pick<Asset, 'source' | 'kind' | 'id'>) {
  if (a.source !== 'Included on device') return undefined
  return a.kind === 'Photo' ? 'photo.studio-' + a.id : 'photo.backdrop-' + a.id.slice(3)
}

export function photoAccess(key:string) {
  return key.startsWith('photo.studio-') || key.startsWith('photo.backdrop-')
    ? [key,'action.media.on_device'] : [key]
}
export type PhotoGroup = { id: string; name: string; items: string[] }
export type Preferences = { saved: string[]; collections: PhotoGroup[] }

const shots = [
  ['facade', 'Light & shadow', 'Architecture', 'concrete blue light ochre'],
  ['valley', 'First light', 'Landscape', 'orange morning sunset mountains travel'],
  ['haven', 'Quiet retreat', 'Hospitality', 'hotel travel courtyard pool tropical palm'],
  ['chair', 'Modern form', 'Furniture', 'chair red orange product'],
  ['clay', 'In the making', 'Craft', 'pottery maker people art natural brown'],
  ['catch', 'At the table', 'Dining', 'food fish restaurant'],
  ['essence', 'Body care', 'Wellness', 'skin care skincare beige brown'],
  ['speaker', 'New voices', 'People', 'man portrait education forum'],
  ['hero', 'Coastal forms', 'Fashion', 'dress red orange ocean summer'],
  ['arch', 'Island view', 'Architecture', 'arch sea blue travel'],
  ['veil', 'Silk in motion', 'Fashion', 'orange silk fabric dress'],
  ['audio', 'Sound in focus', 'Product', 'headphones silver music blue'],
  ['petal', 'In bloom', 'Floral', 'flowers botanical orange'],
  ['jazz', 'After dark', 'Music', 'performance portrait black white'],
  ['run', 'Track day', 'Sport', 'running green race'],
]
export const included: Asset[] = shots.map(([id, name, category, tags]) => ({
  id,
  name,
  category,
  src: stock[id],
  tags,
  source: 'Included on device',
  collection: 'Verso essentials',
  kind: 'Photo',
}))

// Render the artwork locally once. Saving the JPEG in a project keeps it independent of this library.
const paper = [
  ['Graphite', '#171B23', '#424855', '#10131A', 'black grey dark architecture'],
  ['Folded linen', '#EADFCF', '#FBF8F2', '#F1E8DA', 'beige white cream wedding'],
  ['Terracotta', '#58281E', '#9D4E34', '#CF6842', 'terracotta orange red clay'],
  ['Tidal green', '#142E34', '#417078', '#0D2832', 'sea ocean green teal dark'],
  ['Cobalt', '#111D4C', '#355ED2', '#132153', 'blue corporate'],
  ['Apricot', '#F4C9AA', '#FFF4E4', '#E88452', 'peach coral beige'],
  ['Bordeaux', '#350C1F', '#9B384C', '#58122F', 'wine red editorial'],
  ['Sage', '#35423E', '#8C9A79', '#3D544E', 'green grey nature'],
  ['Ink', '#111828', '#343A56', '#202337', 'dark blue night'],
  ['Parchment', '#E8DFCC', '#FEF7DD', '#CB9761', 'warm yellow cream'],
  ['Mulberry', '#4A283E', '#AA5D79', '#50224D', 'pink purple rose'],
  ['Glacier', '#497C89', '#D2EAF2', '#7599AF', 'blue light sky'],
]
function gradient(index: number) {
  const canvas = document.createElement('canvas')
  const n = (canvas.width = canvas.height = 1280)
  const c = canvas.getContext('2d')!
  const [, low, mid, high] = paper[index]
  const g = c.createLinearGradient(0, 0, n, n)
  const recipe = index % 4
  g.addColorStop(0, low)
  if (recipe === 0) {
    g.addColorStop(0.46, mid)
    g.addColorStop(0.461, low)
    g.addColorStop(0.62, high)
    g.addColorStop(1, low)
  } else if (recipe === 1) {
    g.addColorStop(0.39, low)
    g.addColorStop(0.395, mid)
    g.addColorStop(0.65, high)
    g.addColorStop(0.66, mid)
    g.addColorStop(1, low)
  } else if (recipe === 2) {
    g.addColorStop(0.23, low)
    g.addColorStop(0.72, high)
    g.addColorStop(1, high)
  } else {
    g.addColorStop(0.62, mid)
    g.addColorStop(1, high)
  }
  c.fillStyle = g
  c.fillRect(0, 0, n, n)
  if (recipe === 2) {
    const g2 = c.createLinearGradient(0, 0, n * 0.47, n * 0.8)
    g2.addColorStop(0, mid)
    g2.addColorStop(1, low)
    c.shadowColor = '#140906c2'
    c.shadowBlur = 170
    c.shadowOffsetX = 137
    c.shadowOffsetY = 81
    c.beginPath()
    c.arc(-0.1 * n, 0.08 * n, n * 0.8, 0, 2 * Math.PI)
    c.fillStyle = g2
    c.fill()
  }
  return canvas.toDataURL('image/jpeg', 0.93)
}
let backgrounds: Asset[] | undefined
export function offlineBackgrounds(): Asset[] {
  return (backgrounds ??= backgroundIndex().map((a,i) => ({ ...a, src: gradient(i) })))
}
export function backgroundIndex(): Omit<Asset, "src">[] {
  return paper.map(([name, , , , tags], i) => ({
    name,
    id: 'bg-' + i,
    source: 'Included on device',
    category: 'Abstract',
    collection: 'Verso backdrops',
    tags,
    kind: 'Background',
  }))
}
export function installed(packs: Pack[]): Asset[] {
  return packs.flatMap((pack) =>
    pack.backgrounds.map(({ name, src }, i) => ({
      id: 'pack-' + pack.id + '-' + (pack.version || 1) + '-' + i,
      name,
      src,
      category: pack.name,
      collection: pack.name,
      source: 'Installed pack' as const,
      kind: 'Background' as const,
      tags: pack.name,
    })),
  )
}
export function preferences(workspace: string): Preferences {
  if (workspace)
    try {
      const prefs = JSON.parse(localStorage.getItem(workspace + '.studio-media-v1') || 'null')
      if (
        prefs &&
        Array.isArray(prefs.saved) &&
        Array.isArray(prefs.collections) &&
        prefs.collections.every(
          (v: PhotoGroup) => v && typeof v.name === 'string' && Array.isArray(v.items),
        )
      )
        return prefs
    } catch {}
  return { saved: [], collections: [] }
}
export type Details = Pick<Asset, 'tags' | 'origin' | 'rights' | 'credit' | 'creditNote'>
export type Relink = { id: string; values: Pick<Asset, 'src'|'digest'|'format'|'original'|'vectorSource'> }
type Update =
  | { kind: 'add'; items: Asset[] }
  | { kind: 'remove'; id: string }
  | { kind: 'replace'; id: string; expected:Asset; item:Asset }
  | { kind: 'details'; id: string; values: Details }
  | { kind: 'relink'; files: Relink[] }

// Read and apply each change in a single transaction. A second tab may
// have imported the file or removed the selected record in the meantime.
export async function storage(workspace: string, update?: Update,guard?:()=>void,deviceCopy=false): Promise<Asset[]> {
  // Check the minimum required space, never the size of skipped duplicates.
  // Some WebViews omit estimates. The transaction still handles actual
  // storage failures, including other writes racing this estimate.
  const target=update?await stageImports(workspace,
    update.kind==='add'?update.items:
    update.kind==='replace'?[update.item]:
    update.kind==='relink'?update.files.map(f=>f.values):[],guard):undefined
  let available = Infinity
  if (update?.kind === 'add' || update?.kind === 'replace' || update?.kind === 'relink') {
    try {
      const estimate = await navigator.storage?.estimate?.()
      if (estimate?.usage !== undefined && estimate.quota !== undefined)
        available = Math.max(0, estimate.quota - estimate.usage)
    } catch {}
  }
  return new Promise((resolve, reject) => {
    if (!workspace) return reject(new ImageProblem('workspace'))
    const req = mediaDatabase(workspace)
    req.onerror = () => reject(req.error ?? new ImageProblem('open'))
    req.onsuccess = () => {
      const db = req.result
      let tx: IDBTransaction
      try {
        tx = db.transaction(['media','location'], update ? 'readwrite' : 'readonly')
      } catch (e) {
        db.close()
        reject(e)
        return
      }
      const location=tx.objectStore('location')
      const root=location.get('root')
      const store = tx.objectStore('media')
      const read = store.getAll()
      let rows: Asset[] = []
      let problem = new ImageProblem('storage')
      function fits(original?: Blob) {
        available -= original?.size ?? 0
        if (available >= 0) return true
        tx.abort()
        return false
      }
      read.onsuccess = () => {
        try {
          apply()
        } catch (e) {
          // A WebView may refuse the write synchronously, even after a
          // successful estimate. Roll back preceding rows in the same batch.
          if (e instanceof Error && e.name === 'QuotaExceededError') problem = new ImageProblem('quota')
          tx.abort()
        }
      }
      function apply() {
        rows = read.result.reverse()
        if (!update) return
        guard?.()
        if(root.result?.dir?.name!==target){problem=new ImageProblem('changed');tx.abort();return}
        location.put({...root.result,revision:(root.result?.revision??0)+1},'root')
        if (update.kind === 'add') {
          for (const item of update.items) {
            if (rows.some((a) => sameImage(item, a))) continue
            if (!fits(item.original) || !fits(item.vectorSource)) return
            store.add(item)
            rows.unshift(item)
          }
          return
        }
        if (update.kind === 'relink') {
          for(const {id,values} of update.files) {
            const i=rows.findIndex(row=>row.id===id)
            const previous=rows[i]
            if(!previous || previous.source!=='My uploads' ||
              (previous.digest && previous.digest!==values.digest) ||
              (previous.format && previous.format!==values.format)) {
              problem=new ImageProblem('mismatch')
              tx.abort()
              return
            }
            if(!fits(values.original)||!fits(values.vectorSource))return
            rows[i]={...previous,...values}
            store.put(rows[i])
          }
          return
        }
        const i = rows.findIndex((a) => a.id === update.id)
        if (i < 0) {
          problem = new ImageProblem('removed')
          tx.abort()
          return
        }
        if (update.kind === 'remove') {
          store.delete(update.id)
          rows.splice(i, 1)
          return
        }
        const previous = rows[i]
        if (update.kind === 'replace') {
          // A replacement is not a relink. Keep the library identity (and thus
          // collection membership), but never transfer the old publication rights.
          const {expected,item}=update
          if(previous.source!=='My uploads'||item.source!=='My uploads'||
             previous.src!==expected.src||previous.digest!==expected.digest||
             previous.rights!==expected.rights||previous.creditNote!==expected.creditNote||
             previous.tags!==expected.tags||previous.origin!==expected.origin||
             previous.credit!==expected.credit){
            problem=new ImageProblem('changed')
            tx.abort()
            return
          }
          if(rows.some(row=>row.id!==previous.id&&sameImage(row,item))){
            problem=new ImageProblem('duplicate')
            tx.abort()
            return
          }
          if(!fits(item.original)||!fits(item.vectorSource))return
          rows[i]={...item,id:previous.id}
          store.put(rows[i])
          return
        }
        rows[i] = { ...previous, ...update.values }
        store.put(rows[i])
      }
      tx.oncomplete = () => {
        db.close()
        if(!deviceCopy&&!update&&root.result?.imports&&root.result.dir)
          resolve(openImports(root.result.dir,rows))
        else resolve(rows)
      }
      tx.onabort = () => {
        db.close()
        // Preserve the cause for low-storage recovery. The UI never shows
        // partially written rows, even when a multi-file import runs out.
        if (available < 0) reject(new DOMException('Photo storage full.', 'QuotaExceededError'))
        else reject(tx.error?.name === 'QuotaExceededError' ? tx.error : problem)
      }
    }
  })
}

// Legacy editor callbacks accept a single URL. Keep just the last pick available
// until the consuming tool has copied its attribution into the document.
let latest: { workspace: string; url: string; credit: string } | undefined
export function recordChoice(workspace: string, url: string, credit?: string) {
  latest = credit ? { workspace, url, credit } : undefined
}
export function pickedCredit(workspace: string | undefined, url: string) {
  return latest && workspace && latest.workspace === workspace && latest.url === url ? latest.credit : ''
}
