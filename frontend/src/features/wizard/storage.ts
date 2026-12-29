import { start,validState,type Campaign } from '../../verso-agent/index.ts'
import type { Language } from '../../verso-agent/index.ts'

export type Photo={url:string;credit?:string;alt:string}
export const storageKey=(workspace:string)=>workspace+'.verso.content.v1'
export function read(workspace:string,lang:Language){
  const blank=start(lang)
  try{
    const text=localStorage.getItem(storageKey(workspace))
    if(text===null)return {state:blank,text,failed:false}
    const c:unknown=JSON.parse(text)
    if(validState(c))return {state:c,text,failed:false}
  }catch{}
  return {state:blank,text:null,failed:true}
}
export function storeDraft(workspace:string,state:Campaign,expected:string|null){
  try{
    if(!validState(state))return {error:'invalid'} as const
    const key=storageKey(workspace),text=JSON.stringify(state)
    const current=localStorage.getItem(key)
    if(current!==text){
      if(current!==expected)return {error:'conflict'} as const
      localStorage.setItem(key,text)
    }
    return {text} as const
  }catch{return {error:'unavailable'} as const}
}

// Keep bitmaps out of the text autosave path. One compressed image per
// workspace, updated only when selected or removed.
export async function imageStore(workspace:string,write?:(Omit<Photo,'alt'>&{id:string})|null){
  return new Promise<(Omit<Photo,'alt'>&{id:string})|undefined>((resolve,reject)=>{
    const request=indexedDB.open('verso-wizard-media',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('covers')
    request.onerror=request.onblocked=()=>reject(Error('storage'))
    request.onsuccess=()=>{
      const db=request.result
      const tx=db.transaction('covers',write===undefined?'readonly':'readwrite')
      const table=tx.objectStore('covers')
      const op=write===undefined?table.get(workspace):write?table.put(write,workspace):table.delete(workspace)
      tx.oncomplete=()=>{
        db.close()
        if(write!==undefined||!op.result)return resolve(undefined)
        const {url,credit,id}=op.result
        if(typeof id!=='string'||typeof url!=='string'||url.length>614400||!url.startsWith('data:image/jpeg;base64,/9j/')||
            (credit!==undefined&&(typeof credit!=='string'||credit.length>1000)))return reject(Error('invalid'))
        resolve({url,credit,id})
      }
      tx.onabort=tx.onerror=()=>{db.close();reject(Error('storage'))}
    }
  })
}

// Compress once to fit the stricter document image budget. Preserve the
// original file and credit in the media library.
export async function fitPhoto(src:string,credit?:string){
  const image=new Image()
  image.src=src
  await image.decode()
  if(credit&&credit.length>1000)throw Error()
  const canvas=document.createElement('canvas')
  try{
    const edge=Math.max(image.naturalWidth,image.naturalHeight)
    for(const limit of [1600,1280,960,720]){
      const scale=Math.min(1,limit/edge)
      canvas.width=Math.max(1,Math.round(image.naturalWidth*scale))
      canvas.height=Math.max(1,Math.round(image.naturalHeight*scale))
      const ctx=canvas.getContext('2d')!
      ctx.fillStyle='#fff'
      ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.drawImage(image,0,0,canvas.width,canvas.height)
      const url=canvas.toDataURL('image/jpeg',.87)
      if(url.startsWith('data:image/jpeg;base64,/9j/')&&url.length<=614400)return {url,credit}
    }
    throw Error()
  }finally{canvas.width=0}
}
