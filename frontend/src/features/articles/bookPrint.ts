import { bookCoverSVG, coverSize } from './bookCover'
import type { Article } from './articlePlan'

// A wrap is one sheet with exact trim dimensions, independent of the
// interior page count. Keep the vector HTML option for print shops.
export async function coverPDF(book:Article) {
  const design=book.layout
  if(!design?.cover)throw Error('Choose a cover first')
  const {width,height}=coverSize(design.paper||'A4',design.cover.spineMM)
  const ratio=Math.min(4096/width,300/25.4)
  const w=Math.round(width*ratio),h=Math.round(height*ratio)
  const source=bookCoverSVG(design.cover,book.title,design.author,design.paper)
    .replace('<svg ', '<svg width="'+w+'" height="'+h+'" ')
  const image=new Image()
  const url=URL.createObjectURL(new Blob([source],{type:'image/svg+xml;charset=utf-8'}))
  const cv=document.createElement('canvas')
  let photo:Blob
  try {
    image.src=url
    await image.decode()
    cv.width=w;cv.height=h
    const paint=cv.getContext('2d',{alpha:false})
    if(!paint)throw Error()
    paint.drawImage(image,0,0,w,h)
    photo=await new Promise<Blob>((ok,fail)=>cv.toBlob(bytes=>bytes?ok(bytes):fail(Error()),'image/jpeg',.98))
  } finally {
    cv.width=0;cv.height=0;image.removeAttribute('src')
    URL.revokeObjectURL(url)
  }
  const {PDFDocument}=await import('pdf-lib')
  const doc=await PDFDocument.create()
  doc.setTitle(design.cover.title.trim()||book.title)
  if(design.author)doc.setAuthor(design.author)
  const page=doc.addPage([width*72/25.4,height*72/25.4])
  page.drawImage(await doc.embedJpg(await photo.arrayBuffer()),{x:0,y:0,...page.getSize()})
  return new Blob([new Uint8Array(await doc.save())],{type:'application/pdf'})
}

// Chromium, WebKit and Firefox paginate the same self-contained HTML that
// ships in the portable book, retaining its text, links and print rules.
export async function printInterior(source:string) {
  const frame=document.createElement('iframe')
  frame.style.cssText='position:fixed;left:-4000px;top:0;width:1000px;height:1000px;border:none;pointer-events:none'
  frame.tabIndex=-1
  frame.setAttribute('aria-hidden','true')
  frame.setAttribute('sandbox','allow-same-origin allow-modals')
  const loaded=new Promise<void>((ok,fail)=>{
    frame.onload=()=>ok()
    frame.onerror=()=>fail(Error())
  })
  frame.srcdoc=source
  document.body.appendChild(frame)
  const timer=setTimeout(()=>frame.remove(),120000)
  function dispose(){clearTimeout(timer);frame.remove()}
  try{
    await loaded
    const win=frame.contentWindow
    if(!win||typeof win.print!=='function')throw Error()
    await win.document.fonts.ready
    await Promise.all(Array.from(win.document.images,img=>img.decode()))
    win.addEventListener('afterprint',()=>setTimeout(dispose,50),{once:true})
    win.print()
  }catch(e){dispose();throw e}
}
