import type { Piece } from '../features/planner/socialSchedule.ts'
import { correctionMarks } from '../features/spelling/correction.ts'

// Feed captions and screen readers always get the actual text. A manual
// clipboard copy can additionally carry one supported emphasis per range.
export type Emphasis = Exclude<Piece['mark'], 'text'>
export type CaptionDraft = { text:string; styles?:Piece[] }
export type CaptionEdit = CaptionDraft & { start:number; end:number }
type Mark = Piece['mark']
export const matchingStyles=(text:string, styles?:Piece[]) =>
  styles?.length && styles.length<=1024 && styles.map(p=>p.text).join('')===text ? styles : undefined

function marks({text,styles}:CaptionDraft) {
  const values:Mark[]=new Array(text.length).fill('text')
  let offset=0
  for(const p of matchingStyles(text,styles)??[]){
    values.fill(p.mark,offset,offset+p.text.length)
    offset+=p.text.length
  }
  return values
}
function compact(text:string,values:Mark[]) {
  if(!values.some(v=>v!=='text'))return undefined
  const parts:Piece[]=[]
  for(let i=0;i<values.length;){
    const first=i,mark=values[i++]
    while(i<values.length&&values[i]===mark)i++
    parts.push({mark,text:text.slice(first,i)})
  }
  return parts
}

export function emphasise(d:CaptionEdit,mark:Emphasis):CaptionEdit {
  const {text,start,end}=d
  if(start===end)return d
  const values=marks(d)
  const toggle=values.slice(start,end).every(m=>m===mark)
  values.fill(toggle?'text':mark,start,end)
  return {...d,styles:compact(text,values)}
}

export function reviseCaption(d:CaptionDraft,text:string):CaptionDraft {
  if(!d.styles?.length||!text)return {text}
  const prev=d.text
  let a=0,b=0
  while(a<prev.length&&prev[a]===text[a])a++
  while(b<Math.min(prev.length,text.length)-a&&prev.at(-b-1)===text.at(-b-1))b++
  // Never split a changed emoji between two runs even if UTF-16 halves match.
  if(a>0 && /[\uDC00-\uDFFF]/.test(text.charAt(a)))a--
  if(b>0 && /[\uDC00-\uDFFF]/.test(text.charAt(text.length-b)))b--
  const values=marks(d)
  const correction=correctionMarks(prev,text,values)
  if(correction)return {text,styles:compact(text,correction)}
  const inserted=new Array<Mark>(text.length-a-b).fill(values[a-1]??'text')
  return {text,styles:compact(text,[...values.slice(0,a),...inserted,...values.slice(prev.length-b)])}
}
const marker=/^(\s*)(?:(•|-) |(\d{1,6})\. )/
const lineStart=(text:string,point:number)=>point>0?text.lastIndexOf('\n',point-1)+1:0

// Apply one transform to the selected lines. A trailing selection boundary at
// the next line belongs to that line, so its text must remain untouched.
export function listEdit(d:CaptionEdit,numbered:boolean):CaptionEdit {
  const {text,start,end}=d
  const a=lineStart(text,start)
  const final=text.indexOf('\n',end>start?end-1:end)
  const b=final===-1?text.length:final
  const lines=text.slice(a,b).split('\n')
  const unlist=lines.every(line=>{
    const m=marker.exec(line)
    return (!line.trim() && lines.length>1) || !!m && !!m[3]===numbered
  }) && lines.some(line=>marker.test(line))
  const original=marks(d)
  const changed=original.slice(0,a)
  let index=0,offset=a,shift=0
  const replacement=lines.map((line,i)=>{
    const match=marker.exec(line)
    const indent=match?.[1]??line.match(/^\s*/)?.[0]??''
    const cut=match?.[0].length??indent.length
    const prefix=indent+(unlist||(!line.trim()&&lines.length>1)?'':numbered?(++index)+'. ':'• ')
    if(!i)shift=prefix.length-cut
    if(i)changed.push('text')
    changed.push(...new Array<Mark>(prefix.length).fill('text'),...original.slice(offset+cut,offset+line.length))
    offset+=line.length+1
    return prefix+line.slice(cut)
  }).join('\n')
  const next=text.slice(0,a)+replacement+text.slice(b)
  const cursor=Math.min(a+replacement.length, Math.max(a,start+shift))
  return {text:next,styles:compact(next,changed.concat(original.slice(b))),
    start:start===end?cursor:a,end:start===end?cursor:a+replacement.length}
}

export function continueList(d:CaptionEdit):CaptionEdit|undefined {
  const {text,start,end}=d
  if(start!==end)return
  const a=lineStart(text,start)
  const before=text.slice(a,start)
  const m=marker.exec(before)
  if(!m)return
  const blank=!before.slice(m[0].length).trim() && (text[start]==='\n'||start===text.length)
  const prefix=blank?'':'\n'+m[1]+(m[2] || (Number(m[3])+1)+'.')+' '
  const at=blank?a:start, cursor=at+prefix.length
  const next=text.slice(0,at)+prefix+text.slice(end)
  return {...reviseCaption(d,next),start:cursor,end:cursor}
}
export function prefixEdit(d:CaptionEdit,symbol:'#'|'@'):CaptionEdit {
  const {text,start,end}=d
  const selected=text.slice(start,end)
  const value=selected.startsWith(symbol)?selected.slice(1):symbol+selected
  const gap=start&&!/\s/.test(text[start-1])?' ':''
  const next=text.slice(0,start)+gap+value+text.slice(end)
  const p=start+gap.length
  return {...reviseCaption(d,next),start:start===end?p+value.length:p,end:p+value.length}
}
