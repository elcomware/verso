import {localNamespace} from '../../adapters/platform'

export type ComparisonPolicy={enabled:boolean;network:'conserve'|'any'}
export const comparisonPolicyChange='studio:drive-comparison-policy'
const key=()=>localNamespace()+'.drive-comparison-policy.v1'
// Existing individually watched projects retain their explicit selection.
// No setting, including "enabled", creates a new watch or authorises upload.
export function comparisonPolicy():ComparisonPolicy{
  try{
    const saved=localStorage.getItem(key())
    if(!saved)return {enabled:true,network:'conserve'}
    const p=JSON.parse(saved)
    if(typeof p.enabled==='boolean'&&(p.network==='conserve'||p.network==='any'))return p
  }catch{}
  return {enabled:false,network:'conserve'}
}
export function setComparisonPolicy(workspace:string,value:ComparisonPolicy){
  if(workspace!==localNamespace()||typeof value.enabled!=='boolean'||!['conserve','any'].includes(value.network))throw Error('Invalid comparison settings')
  localStorage.setItem(key(),JSON.stringify(value))
  window.dispatchEvent(new Event(comparisonPolicyChange))
}
export function automaticComparisonAllowed(){
  const p=comparisonPolicy()
  if(!p.enabled||!navigator.onLine||document.hidden)return false
  const connection=(navigator as Navigator&{connection?:{saveData?:boolean;type?:string;effectiveType?:string}}).connection
  return p.network==='any'||!(connection?.saveData||connection?.type==='cellular'||['slow-2g','2g'].includes(connection?.effectiveType??''))
}
