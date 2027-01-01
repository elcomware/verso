import {formatInfo,type Project,type Page} from './model.ts'
import {validLayers,type Layer} from '../layers/layers.ts'

// Only static, explicitly positioned photo/text designs have a directly
// representable, uniform editable fit. Never silently flatten or strip an
// unsupported layout, effect, inherited writing slot or motion model.
const common=['id','kind','name','x','y','w','h','angle','opacity','ink','hidden','locked',
  'libraryItem','libraryPack','folderId','folderName','ancestors','hiddenBy']
const keys:Record<'text'|'image',Set<string>>={
  text:new Set([...common,'en','fr','size','face','bold','italic','underline','strike','script','scale','highlight',
    'tracking','leading','align','runs','padding','textBackground','textOutlineWidth','textOutlineInk']),
  image:new Set([...common,'photo','photoFit','tone','mask','flipX','flipY','trim','feather','cropX','cropY','zoom','lockRatio']),
}
function eligible(page:Page) {
  return page.style===12&&!page.picture&&!page.background&&!page.artwork&&!page.edition&&!page.frame&&
    !page.timing&&!page.copyOverrides&&!page.containers?.length&&page.logo==='none'&&!!page.layers?.length&&
    page.layers.every(l=>{
      if(l.kind!=='text'&&l.kind!=='image')return false
      return Object.keys(l).every(key=>keys[l.kind as 'text'|'image'].has(key)) &&
        l.x!==undefined&&l.y!==undefined&&l.w!==undefined&&l.x+l.w<=1+1e-9&&!l.angle&&
        (l.kind==='text'?l.size!==undefined:l.h!==undefined&&l.y+l.h<=1+1e-9)
    })
}
export function fitEditableCopy(source:Project,destination:Project):Project|undefined {
  if(source.format===destination.format||source.videoProject||source.creativeMode||source.mockup||
    !['poster','carousel'].includes(source.contentType??'poster')||
    !source.pages.every(eligible)||source.pages.length!==destination.pages.length)return
  const [sw,sh]=formatInfo(source.format),[dw,dh]=formatInfo(destination.format)
  const factor=Math.min(dw/sw,dh/sh)
  const sx=sw*factor/dw,sy=sh*factor/dh
  const offsetX=(1-sx)/2,offsetY=(1-sy)/2
  // The canvas uses a canonical width of 1080; the same physical font
  // scale must account for compose()'s short-artboard type factor.
  const fontFactor=Math.min(1,1.08*sh/sw)/Math.min(1,1.08*dh/dw)*sx
  const pages=source.pages.map(page=>{
    const layers=page.layers!.map(l=>{
      const next:Layer={...l,x:offsetX+l.x!*sx,y:offsetY+l.y!*sy,w:l.w!*sx}
      if(l.h!==undefined)next.h=l.h*sy
      if(l.kind==='text'){
        next.size=l.size!*fontFactor
        if(l.tracking!==undefined)next.tracking=l.tracking*sx
      }
      return next
    })
    return {...page,layers}
  })
  // Tiny destination formats could exceed the saved model's font or frame
  // bounds; retaining the adaptive resize is safer than silently clamping.
  if(!pages.every(validLayers))return
  return {...destination,pages}
}
