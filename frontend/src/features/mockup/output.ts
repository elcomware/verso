import { strToU8,zipSync } from 'fflate'
import type {Output,Part} from './prepare'

const safe=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const round=(n:number)=>Number(n.toFixed(4))
const pct=(a:number,b:number)=>round(a/b*100)+'%'
const px=(a:number)=>round(a)+'px'

function position(item:Part,out:Output,free:boolean,responsive:boolean){
  const {x,y,w,h,angle,size,bold,align,ink}=item
  const rotation='transform:rotate('+round(angle)+'deg);'
  if(!free){
    const color=/^#[a-f\d]{6}$/i.test(ink)?ink:'#202428'
    const alignment=['center','right'].includes(align)?align:'left'
    return rotation+'width:min(100%,'+px(w)+');font-size:clamp(16px,'+round(size/out.width*100)+'vw,'+
      px(Math.max(16,size))+');font-weight:'+(bold?700:400)+';color:'+color+';text-align:'+alignment
  }
  const {width,height}=out
  const vertical='top:'+pct(y,height)+';height:'+pct(h,height)+';'
  const left='left:'+pct(x,width)+';',right='right:'+pct(width-x-w,width)+';'
  const base=rotation+vertical
  const fixed='width:min(100%,'+px(w)+');'
  if(responsive){
    if(item.pin==='left')return base+left+fixed
    if(item.pin==='right')return base+right+fixed
    if(item.pin==='stretch')return base+'left:'+px(x)+';right:'+px(width-x-w)
  }
  return base+left+'width:'+pct(w,width)
}

export function renderOutput(out:Output,responsive:boolean,jsx=false,urls:Record<string,string>={}){
  const attr=jsx?'className':'class'
  const word=(s:string)=>jsx?'{'+JSON.stringify(s).replaceAll('<','\\u003c')+'}':safe(s)
  const val=(s:string)=>jsx?word(s):'"'+safe(s)+'"'
  const src=(path:string)=>jsx?'{new URL("./'+path+'",import.meta.url).href}':val(urls[path]??path)
  const image=(path:string,alt:string,style:string)=>'<img '+attr+'="'+style+'" src='+src(path)+' alt='+val(alt)+' />'
  let css=`
.vso{margin:auto;font:400 16px/1.35 system-ui,sans-serif;width:100%;isolation:isolate;overflow-wrap:anywhere}
.vso *{box-sizing:border-box}
.vso>.screen{position:relative;display:none;overflow:hidden;margin:auto;gap:var(--gap);align-content:start}
.vso>.screen:target,.vso:not(:has(>.screen:target))>.start{display:var(--mode)}
.vso .free{--mode:block;aspect-ratio:${out.width}/${out.height}}
.vso .stack,.vso .flow,.vso .grid{min-height:100vh;padding:min(5vw,56px);align-items:start}
.vso .stack,.vso .grid{--mode:grid;grid-template-columns:minmax(0,1fr)}
.vso .grid{grid-template-columns:repeat(auto-fit,minmax(min(260px,100%),1fr))}
.vso .flow{--mode:flex;flex-wrap:wrap}
.vso .background,.vso .mark{pointer-events:none;position:absolute;inset:0;width:100%;height:100%;object-fit:cover;z-index:-1}
.vso .mark{z-index:2;object-fit:contain;object-position:bottom}
.vso .node{display:block;min-width:0;white-space:pre-wrap;margin:0;text-decoration:none}
.vso .free .node{position:absolute}
.vso .asset{display:block;width:100%;height:auto}
.vso .free .asset{height:100%}
.vso .node:focus-visible{outline:3px solid #1075df;outline-offset:-3px;z-index:3}
.vso .node>.asset,.vso .node>.copy{pointer-events:none}
.vso .copy{display:block}
.vso .lift:is(:hover,:focus-visible)>:is(.asset,.copy){translate:0 -3px}
.vso .dim:is(:hover,:focus-visible){opacity:.8}
@media(prefers-reduced-motion:reduce){.vso .lift:is(:hover,:focus-visible)>:is(.asset,.copy){translate:none}}
`
const pages=out.pages.map((page,i)=>{
    const layout=responsive?page.layout:'free'
    const id='screen-'+(i+1)
    css+='.vso #'+id+'{--gap:'+px(page.gap)+'}\n'
    const nodes=page.parts.map((item,k)=>{
      const name='part-'+i+'-'+k
      css+='.vso .'+name+'{'+position(item,out,layout==='free',responsive)+'}\n'
      const linked=item.to!==undefined && item.to>=0
      const meta=linked?' href="'+(urls[page.background]?'about:srcdoc':'')+'#screen-'+(item.to!+1)+'" aria-label='+val(item.label||'Link'):
        item.role==='decorative'?' aria-hidden="true"':''
      const tag=linked?'a':item.role==='heading'?'h2':item.role==='paragraph'?'p':item.role==='section'?'section':'div'
      const body=layout!=='free'&&item.text?'<span '+attr+'="copy">'+word(item.text)+'</span>':
        image(item.image!,linked||item.role==='decorative'?'':item.label,'asset')
      return '<'+tag+' '+attr+'="node '+name+' '+(item.hover??'')+'"'+meta+'>'+body+'</'+tag+'>'
    }).join('\n')
    return '<article id="'+id+'" '+attr+'="screen '+layout+(out.start===i?' start':'')+'" aria-label='+val(page.label)+
      ' '+(jsx?'tabIndex':'tabindex')+'="-1">'+image(page.background,'','background')+'\n'+nodes+image(out.mark,'','mark')+'</article>'
  }).join('\n')
  const tree='<main lang="'+out.lang+'" '+attr+'="vso">\n'+pages+'\n</main>'
  if(jsx)return 'import React from "react"\nexport default function Prototype(){return <>\n<style>'+word(css)+'</style>\n'+tree+'\n</>}\n'
  return '<!doctype html><html lang="'+out.lang+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; img-src \'self\' data: file:; base-uri \'none\'; form-action \'none\'">'+
    '<title>'+safe(out.pages[out.start].label)+'</title><style>body{margin:0}'+css+'</style></head><body>'+tree+'</body></html>'
}

export async function packageOutput(out:Output,responsive:boolean,react:boolean){
  if(out.errors.length)throw Error(out.errors.join('\n'))
  const files:Record<string,Uint8Array>={}
  for(const [path,blob] of Object.entries(out.files)) files[path]=new Uint8Array(await blob.arrayBuffer())
  files[react?'Prototype.jsx':'index.html']=strToU8(renderOutput(out,responsive,react))
  files['README.txt']=strToU8([react?'Import Prototype.jsx in your React application with its assets directory.':'Open index.html alongside assets/.',
    'Use Tab and Enter to follow links. Use browser Back to return. No forms, accounts or hosting.',
    'Free-position elements use pre-rendered artwork. Flowing text uses system fonts. No font files are distributed.',...out.warnings].join('\n'))
  return new Blob([zipSync(files,{level:0}) as Uint8Array<ArrayBuffer>],{type:'application/zip'})
}
