import {studioFetch} from '../../adapters/platform'

function versionNumbers(version:unknown) {
  if(typeof version!=='string'||!/^v?\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(version))return
  return version.replace(/^v/,'').split('.').map(Number)
}

export async function checkRelease(installed:string,signal:AbortSignal) {
  const response=await studioFetch('/api/updates',{signal,cache:'no-store'})
  if(!response.ok)throw Error()
  const release=await response.json()
  if(release?.configured===false)return {state:'unconfigured'} as const
  const latest=versionNumbers(release?.version)
  if(!latest||release?.configured!==true)throw Error()
  const current=versionNumbers(installed)
  const state=current?(latest.map((n,i)=>n-current[i]).find(n=>n!==0)??0)>0?'available':'current':'unknown'
  return {state,version:release.version as string} as const
}
