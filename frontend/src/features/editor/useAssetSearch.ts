import { useEffect, useState } from 'react'
import { type Asset, included, backgroundIndex, storage } from '../media/mediaStore'

type Entry = Pick<Asset, 'id' | 'name' | 'kind' | 'category' | 'tags' | 'source'>
export function useAssetSearch(workspace: string, active: boolean) {
  const [index, set] = useState<{ workspace: string; items: Entry[] }>()
  useEffect(() => {
    if (!active || !workspace || index?.workspace === workspace) return
    let live = true
    async function load() {
      const uploads = await storage(workspace).catch(() => [])
      // Keep only searchable fields. Do not retain original blobs or preview data.
      if (live) set({workspace, items: [...uploads, ...included, ...backgroundIndex()]
        .map(({id, name, kind, tags, category, source}) => ({id, name, kind, tags, category, source}))})
    }
    void load().catch(() => { if (live) set({workspace, items: []}) })
    return () => { live = false }
  }, [workspace, active, index?.workspace])
  return active && index?.workspace === workspace ? index.items : []
}
