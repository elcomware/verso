import type { KeyboardEvent } from 'react'
export function rangeKey(e: KeyboardEvent<HTMLTextAreaElement>, apply:(name:'bold'|'italic'|'underline')=>void) {
  if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey || e.nativeEvent.isComposing) return
  const key = e.key.toLowerCase()
  const name = key==='b'?'bold':key==='i'?'italic':key==='u'?'underline':null
  if(!name) return
  e.preventDefault()
  e.stopPropagation()
  apply(name)
}
export function initials(text:string, count:number) {
  const start=Math.max(0,text.search(/\S/))
  const raw=text.slice(start)
  const letters=typeof Intl.Segmenter==='function'?Array.from(new Intl.Segmenter().segment(raw),c=>c.segment):Array.from(raw)
  return [start,start+letters.slice(0,count).join('').length] as const
}
