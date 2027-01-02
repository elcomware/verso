import {studioFetch} from '../../adapters/platform'
import {compareStableRelease} from './releaseComparison'

export async function checkRelease(installed:string,signal:AbortSignal) {
  const response=await studioFetch('/api/updates',{signal,cache:'no-store'})
  if(!response.ok)throw Error()
  const release=await response.json()
  if(release?.configured===false)return {state:'unconfigured'} as const
  if(release?.configured!==true||release?.signed!==true)throw Error()
  const state=compareStableRelease(installed,release.version)
  return {state,version:release.version as string} as const
}
