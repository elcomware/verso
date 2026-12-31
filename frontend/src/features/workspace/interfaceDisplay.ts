import { profileKeys } from '../../adapters/profileKeys'

const key=profileKeys.namespace+'interface'
export const scales=[90,100,110,125] as const
const read=(raw:string|null)=>{
  try {
    const value=JSON.parse(raw||'{}')
    return {scale:scales.includes(value.scale)?Number(value.scale):100,motion:value.motion===true,contrast:value.contrast===true}
  }catch{return {scale:100,motion:false,contrast:false}}
}
export type DisplayOptions=ReturnType<typeof read>
let current=read(null)
export function displayOptions(){return current}
export function subscribeDisplay(notify:()=>void){
  window.addEventListener('verso:interface',notify)
  return ()=>window.removeEventListener('verso:interface',notify)
}
function apply(next:DisplayOptions) {
  current=next
  const root=document.documentElement
  root.style.setProperty('--verso-control-scale',String(next.scale/100))
  root.toggleAttribute('data-control-scale',next.scale!==100)
  root.toggleAttribute('data-reduce-motion',next.motion)
  root.toggleAttribute('data-increase-contrast',next.contrast)
  window.dispatchEvent(new Event('verso:interface'))
}
export function chooseDisplay(next:DisplayOptions) {
  apply(next)
  try {localStorage.setItem(key,JSON.stringify(next));return true}
  catch {return false}
}
export function installInterface(){
  try {apply(read(localStorage.getItem(key)))}catch{apply(read(null))}
  window.addEventListener('storage',e=>{
    if(e.key===key||e.key===null)apply(read(e.newValue))
  })
}
