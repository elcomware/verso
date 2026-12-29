import type { Finding } from './reference.ts'

export type Token = { value:string; key:string; from:number; to:number }
export type Offer = (token:Token, suggestion:string|undefined, rule:string, reason:string, category?:Finding['category'])=>void
export const normalize = (s:string)=>s.normalize('NFC').replace(/[’ʼ]/g,"'").toLowerCase()
export const nameCase = (w:Token)=>w.value!==w.value.toLowerCase()

// Workspace vocabulary can include several words. Match complete sequences
// in original UTF-16 coordinates, then mask them before clause detection.
// A shared prefix trie avoids building a dynamic expression from user input.
type Branch={next:Map<string,Branch>; terminal:boolean}
export function protectPhrases(text:string,terms:Set<string>){
  const root:Branch={next:new Map(),terminal:false}
  for(const phrase of terms){
    if(!/\s/.test(phrase)||phrase.length>text.length)continue
    let node=root
    for(const key of phrase.trim().split(/\s+/)){
      if(!node.next.has(key))node.next.set(key,{next:new Map(),terminal:false})
      node=node.next.get(key)!
    }
    node.terminal=true
  }
  if(!root.next.size)return text
  const units=Array.from(text.matchAll(/[\p{L}\p{M}\p{N}]+(?:[’'ʼ-][\p{L}\p{M}\p{N}]+)*/gu),
    m=>({key:normalize(m[0]),from:m.index,to:m.index+m[0].length}))
  let output='',end=0
  for(let i=0;i<units.length;i++){
    const first=units[i]
    let node=root.next.get(first.key)
    if(!node)continue
    let last=0
    for(let j=i+1;j<units.length;j++){
      const tok=units[j]
      if(!/^[ \t\u00a0\u202f]+$/.test(text.slice(units[j-1].to,tok.from)))break
      node=node.next.get(tok.key)
      if(!node)break
      if(node.terminal)last=tok.to
    }
    if(last<=end)continue
    const from=Math.max(end,first.from)
    output+=text.slice(end,from)+'_'.repeat(last-from)
    end=last
  }
  return output+text.slice(end)
}
