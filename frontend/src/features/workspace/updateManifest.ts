import {studioFetch} from '../../adapters/platform'
import {compareStableRelease,comparePreviewRelease} from './releaseComparison'

export type ReleaseChannel='stable'|'preview'
export async function checkRelease(installed:string,signal:AbortSignal,channel:ReleaseChannel='stable') {
  const response=await studioFetch(channel==='preview'?'/api/updates/preview':'/api/updates',{signal,cache:'no-store'})
  if(!response.ok)throw Error()
  const release=await response.json()
  if(release?.configured===false)return {state:'unconfigured'} as const
  if(release?.configured!==true||release?.signed!==true||
    (channel==='preview'?release.channel!=='preview':release.channel!==undefined&&release.channel!=='stable'))throw Error()
  if(release.notes!==undefined&&(typeof release.notes!=='string'||new TextEncoder().encode(release.notes).length>3000))throw Error()
  const state=(channel==='preview'?comparePreviewRelease:compareStableRelease)(installed,release.version)
  return {state,version:release.version as string,notes:release.notes as string|undefined} as const
}
