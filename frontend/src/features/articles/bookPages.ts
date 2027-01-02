import { articleSpans, htmlBody, type Block } from './articleText.ts'
import type { Article } from './articlePlan.ts'
import {coverSize} from './bookCover.ts'
import { bookStructure, fullPagePhoto, defaultContents, defaultLayout, partNames, validBookLayout, validPrint, printMargins, type BookLayout } from './bookDesign.ts'

const esc = (text:string) => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const readable = (b:Block) => (b.rich || b.runs?.length ? b.text : articleSpans(b.text).map(s=>s.text).join('')).trim()
const plain = (b:Block) => esc(readable(b))

// The editable spread and the exported index must resolve the same title and folio.
export function contentsCaption(b:Block,i:number,lines:ReturnType<typeof bookStructure>,options=defaultContents) {
  const {sheet,part,folio}=lines[i]
  if(b.kind==='pagebreak'||(part==='front'&&!options.front))return ''
  const first=i===0||lines[i-1].sheet!==sheet
  const heading=b.kind==='h2'
  const pageTitle=first&&b.print?.pageTitle?.trim()
  const include=options.include==='chapters'?heading:
    (options.include==='sections'&&b.kind==='h3')||(part==='body'?heading||!!pageTitle:first)
  if(!include)return ''
  return pageTitle||((heading||b.kind==='h3')?readable(b):[...b.text.trim()].slice(0,80).join(''))||'Page '+folio
}

// Organizer groups are private by default. If the editor explicitly includes
// them, link the first real page of each named group without changing page
// numbering, the body, or inserting redundant continuation entries.
export function matterGroupStarts(blocks:Block[],lines:ReturnType<typeof bookStructure>,options=defaultContents) {
  const entries=new Map<number,string>(),seen=new Set<string>()
  if(!options.matterGroups)return entries
  blocks.forEach((block,i)=>{
    const part=lines[i].part,first=i===0||lines[i-1].sheet!==lines[i].sheet
    if(!first||block.kind==='pagebreak'||part==='body'||(part==='front'&&!options.front))return
    const name=block.print?.matterGroup?.trim()
    if(!name)return
    const key=part+':'+name.toLowerCase()
    if(!seen.has(key)){seen.add(key);entries.set(i,name)}
  })
  return entries
}
export function contentsTitles(b:Block,i:number,lines:ReturnType<typeof bookStructure>,options=defaultContents,groups:Map<number,string>=new Map()){
  const group=groups.get(i),caption=contentsCaption(b,i,lines,options)
  return group&&group.toLowerCase()!==caption.trim().toLowerCase()?[group,...(caption?[caption]:[])]:caption?[caption]:[]
}

export function bookStyles(layout:BookLayout) {
  if (!validBookLayout(layout)) throw Error('Invalid layout')
  const paper=layout.paper||'A4'
  const small=paper==='A5'
  const margins=printMargins(layout)
  const {trim,height}=coverSize(paper,0)
  const face=layout.style==='modern'?'system-ui, sans-serif':'Georgia, serif'
  return `
  @page {size:${paper}; margin:${margins.normal};
  }
  ${margins.mirror}
  @page photo {size:${paper};margin:0}
  .book-photo-page {position:relative;overflow:hidden;aspect-ratio:${trim}/${height};width:100%;margin:0;break-inside:avoid}
  .book-photo-page figure {position:absolute;inset:0;margin:0!important;width:100%!important;height:100%;float:none!important}
  .book-photo-page figure img {width:100%!important;height:100%!important;max-width:none;max-height:none;object-fit:cover;border-radius:0}
  .book-photo-page figcaption {position:absolute;bottom:0;left:0;right:0;padding:2% 10% 2% 4%;color:#fff;background:#101719b3}
  .book-photo-page .photo-folio {position:absolute;bottom:2%;right:4%;font:650 .8em/1 sans-serif;color:white;background:#101719b3;padding:.15em .45em;border-radius:2px}
  @media print {.book-photo-page {page:photo;break-before:page;break-after:page;width:${trim}mm;height:${height-.5}mm;aspect-ratio:auto}}
  :root {--accent:${layout.accent}}
  body {font-family:${face};font-size:17px;line-height:1.55;color:#1a2426}
  article {max-width:${small?'148mm':paper==='Letter'?'215.9mm':'210mm'};border-top:9px solid var(--accent);padding:clamp(16px,6vw,15mm)}
  header {border:0;margin:0;padding-bottom:1.8em}
  header h1 {font-family:${layout.style==='classic'?'Georgia, serif':'system-ui, sans-serif'};font-size:clamp(2rem,6vw,3.1rem);letter-spacing:-.045em}
  .byline,.part,.number {font:700 .75em/1.35 system-ui;letter-spacing:.09em;text-transform:uppercase}
  .byline {display:block;margin-top:1.4em}
  .part {display:inline-block;background:#e7eeee;color:#243938;padding:.45em .9em;border-left:5px solid var(--accent);break-after:avoid}
  nav {margin:0 0 2em;padding:1em 0;border:solid #c3cecb;border-width:1px 0}
  nav h2 {margin:0 0 .6em;font-size:1.15em}
  nav ol {list-style:none;padding:0;margin:0}
  nav li {display:grid;align-items:baseline;grid-template-columns:3em minmax(0,1fr);gap:.5em;margin:.22em 0}
  nav li span {font:700 .75em system-ui;text-align:center;border-left:5px solid var(--accent);background:#f0f4f4;padding:.3em}
  nav a {text-decoration:none;color:inherit;font:600 .89em/1.25 system-ui}
  nav.toc li {display:flex;align-items:baseline;gap:.6em}
  nav.toc li :is(a,strong) {font:inherit;overflow-wrap:anywhere}
  nav.toc li i {flex:1}
  nav.toc[data-leader=dots] i {border-bottom:1px dotted}
  nav.toc[data-leader=rule] i {border-bottom:1px solid}
  nav.toc[data-font=sans] {font-family:system-ui,sans-serif}
  nav a:hover,nav a:focus {text-decoration:underline}
  section {border-top:4px solid var(--accent);padding-top:.8em;margin:1.5em 0 0;break-after:avoid}
  section h2 {margin:.3em 0 .65em;font-size:1.82em}
  .columns {column-count:var(--cols);column-gap:1.6em;column-rule:1px solid #d9e1de;clear:both}
  .unit {margin:0 0 1em;overflow-wrap:anywhere}
  .unit :is(p,h3,blockquote,ol,ul) {margin-top:0;margin-bottom:0}
  .unit :is(h3,h2) {break-after:avoid}
  .unit :is(aside,table) {margin:0}
  .unit table {font: .92em/1.45 system-ui}
  .unit th {background:#f0f4f5;border-top:3px solid var(--accent)}
  .unit tbody tr:nth-child(even) {background:#f5f8f7}
  .swatch {display:inline-block;width:1.3em;height:1.3em;vertical-align:middle;margin-right:.45em;border:1px solid #14272233}
  .sign {font-size:1.4em;color:var(--accent);line-height:1}
  .unit h3 {font-size:1.16em}
  .number {display:block;margin-bottom:.5em;padding-bottom:.35em;border-bottom:1px solid var(--accent);break-after:avoid}
  .inset {margin:0 0 1.2em;padding:.85em;border:1px solid #d0dad9;border-top:4px solid var(--accent);background:#f8fafa;break-inside:avoid}
  .marker {display:inline-grid;place-items:center;border-radius:50%;min-width:1.7em;height:1.7em;padding:0 .3em;background:#243936;color:white;font:700 .92em system-ui;float:left;margin-right:.6em}
  .marked {display:flow-root;break-inside:avoid}
  .marked aside {clear:none}
  .marked:has(aside) .marker {margin:1em .65em .2em 1em}
  .rule {clear:both;margin:1.2em 0;border-top:2px solid var(--accent)}
  .double {border-top:4px double var(--accent)}
  .dashed {border-top-style:dashed}
  .dotted {border-top-style:dotted}
  .ornament {display:flex;align-items:center;justify-content:center;gap:1em;border:none}
  .ornament::before,.ornament::after {content:"";height:1px;flex:1;background:var(--accent)}
  .folio {display:flex;align-items:center;gap:1em;justify-content:flex-end;color:#465956;
    font:600 .86em/1.25 system-ui;font-variant-numeric:tabular-nums;break-after:avoid;margin-bottom:.6em}
  .folio::before {content:'';flex:1;border-top:1px solid #c3cecb}
  .folio span {font-size:.9em;font-weight:500}
  .sheet {clear:both;break-before:page;margin-top:1.8em;border-top:1px dashed #92a5a4;padding-top:1.8em}
  @media screen and (max-width:42rem){.columns {column-count:min(2,var(--cols))}}
  @media screen and (max-width:30rem){.columns {column-count:1} article {margin:0} body {font-size:16px}}
  @media print {nav[aria-labelledby=contents]+.folio {break-before:page} article{padding:0;max-width:none;border:0} .sheet{padding:0;margin:0;border:0} body{font-size:${small?'9.5':'11'}pt}
    section{margin-top:0} header{border-top:6px solid var(--accent);padding-top:1em}
    .columns {column-gap:${small?'4':'6'}mm}
  }`
}

// Only generated fragment IDs and validated enums/colours can enter attributes.
// All rich text, media, equations and tables use the standard offline renderer.
export type SheetRange={first:number;last:number}
export function designedPages(a:Article,fr:boolean,range?:SheetRange, embedRecordings=true,includeTranscripts=true) {
  const layout=a.layout||defaultLayout
  if(!validBookLayout(layout)||a.blocks.some(b=>b.print!==undefined&&(!validPrint(b.print)||(b.print.photoPage&&b.kind!=='image'))))throw Error('Invalid book')
  const lines=bookStructure(a.blocks,fr,layout)
  const toc:string[]=[],bookmarks:string[]=[],body:string[]=[]
  const options=layout.contents||defaultContents
  const groupStarts=matterGroupStarts(a.blocks,lines,options)
  let count=0, newPage=false, afterPhoto=false
  const flush=()=>{if(count)body.push('</div>');count=0}
  for(const [i,b] of a.blocks.entries()) {
    const p=b.print
    const {accent,anchor,part,starts,division,marker,label,folio,sheet}=lines[i]
    // Filter after computing folios, chapter anchors and numbering for the whole book.
    if(range&&(sheet<range.first||sheet>range.last))continue
    const heading=b.kind==='h2'
    const chip=(index:string,caption:string)=>'<li style="--accent:'+accent+'"><span>'+index+'</span><a href="#'+anchor+'">'+caption+'</a></li>'
    const first=i===0||lines[i-1].sheet!==sheet
    const pageTitle=first&&p?.pageTitle?.trim()?esc(p.pageTitle.trim()):''
    for(const title of contentsTitles(b,i,lines,options,groupStarts)){
      const caption=esc(title)
      if (!layout.contents) toc.push(chip(folio,caption))
      else {
        const label=options.links?'<a href="#'+anchor+'">'+caption+'</a>':'<strong>'+caption+'</strong>'
        const prefix=options.list==='numbered'?'<span>'+String(toc.length+1).padStart(2,'0')+'</span>':''
        toc.push('<li>'+prefix+label+'<i></i>'+(options.numbers?'<b>'+folio+'</b>':'')+'</li>')
      }
    }
    if(b.kind==='pagebreak'){flush();newPage=!!body.length&&!afterPhoto;continue}
    if(p?.bookmark?.trim())bookmarks.push(chip(folio,esc(p.bookmark.trim())))
    if(fullPagePhoto(b)){
      flush()
      body.push('<div id="'+anchor+'" class="book-photo-page">'+htmlBody([b],embedRecordings?'book':'book-static',includeTranscripts)+'<span class="photo-folio">'+folio+'</span></div>')
      newPage=false;afterPhoto=true;continue
    }
    if(newPage||(starts&&body.length>0&&!afterPhoto)) {
      flush()
      body.push('<div class="sheet"></div>')
      newPage=false
    }
    afterPhoto=false
    if(first){
      flush()
      const running=pageTitle&&pageTitle!==plain(b)?'<span>'+pageTitle+'</span>':''
      body.push('<div class="folio" data-matter="'+part+'">'+running+'<b>'+folio+'</b></div>')
    }
    const css='style="--accent:'+accent+'"'
    if(starts||division){
      flush()
      const heading=[starts&&partNames[part][fr?1:0],division].filter(Boolean).join(' · ')
      body.push('<div class="part" '+css+'>'+esc(heading)+'</div>')
    }
    const columns=p?.columns||layout.columns
    const rule=p?.rule||'solid'
    let content=b.kind==='divider'?'<div role="separator" class="rule '+rule+'">'+(rule==='ornament'?'◆':'')+'</div>':htmlBody([b],embedRecordings?'book':'book-static',includeTranscripts)
    if(b.kind==='table')content=content
      .replace(/<td>(#[a-fA-F0-9]{6})<\/td>/g,'<td><span class="swatch" style="background:$1"></span>$1</td>')
      .replace(/<td>([●■◆✓])<\/td>/g,'<td><span class="sign">$1</span></td>')
    const prefix=(label?'<span class="number">'+label+'</span>':'')+(marker?'<span class="marker">'+marker+'</span>':'')
    if(heading){
      flush()
      body.push('<section id="'+anchor+'" '+css+'>'+prefix+content+'</section>')
    } else {
      if(columns!==count){
        flush()
        count=columns
        body.push('<div class="columns" style="--cols:'+columns+'">')
      }
      const classes='unit'+(p?.role==='inset'?' inset':'')+(marker?' marked':'')
      body.push('<div id="'+anchor+'" class="'+classes+'" '+css+'>'+prefix+content+'</div>')
    }
  }
  flush()
  const attributes=layout.contents?' class="toc" data-leader="'+options.leader+'" data-font="'+options.font+'"':''
  const nav=(name:string,title:string,links:string[])=>links.length?'<nav aria-labelledby="'+name+'"'+(name==='contents'?attributes:'')+'><h2 id="'+name+'">'+title+'</h2><ol>'+links.join('')+'</ol></nav>':''
  return (layout.toc?nav('contents',esc(options.title.trim())||(fr?'Sommaire':'Contents'),toc):'')+body.join('\n')+nav('bookmarks',fr?'Signets':'Bookmarks',bookmarks)
}
