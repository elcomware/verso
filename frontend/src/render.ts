import { type Format,type Page,type Locale,formats,accents } from './model'
type Ctx=CanvasRenderingContext2D
const images=new Map<string,Promise<HTMLImageElement>>()
function load(src:string){
 let img=images.get(src)
 if(!img){const el=new Image();el.src=src;img=el.decode().then(()=>el);if(images.size>25)images.clear();images.set(src,img)}
 return img
}
export const fonts=Promise.all([document.fonts.load('700 40px Montserrat'),document.fonts.load('700 40px Inter'),document.fonts.load('400 40px Inter')])
function path(c:Ctx,points:number[][],color:string|CanvasGradient,weight=0){
 c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y))
 if(weight){c.strokeStyle=color;c.lineWidth=weight;c.stroke()}else{c.closePath();c.fillStyle=color;c.fill()}
}
function gradient(c:Ctx,x:number,y:number,u:number,v:number,...colors:string[]){
 const g=c.createLinearGradient(x,y,u,v);colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col));return g
}
export function pattern(c:Ctx,p:Page,w:number,h:number,t=0){
 const light=p.light, a=accents[p.accent],base=light?'#F9FAFB':'#0E131D',shade=light?'#DDE2EB':'#222D40',rim=light?'#C5CCD6':'#38455B'
 const metal=gradient(c,w*.53,h,w,h*.47, '#795520',a,'#F8E4B3',a,'#966426')
 c.fillStyle=gradient(c,0,0,w,h,shade,base,base,shade);c.fillRect(0,0,w,h)
 c.save()
 c.translate(w*.82,h*.76);let z=(p.zoom/100)*(1+.05*t);c.scale(z,z);c.translate(-w*.82,-h*.76)
 const line=(v:number[][],col:string|CanvasGradient,width=0)=>path(c,v.map(([x,y])=>[x*w,y*h]),col,width)
 switch(p.style){
 case 0:{
  for(let i=0;i<35;i++){
   const b=i*.012
   line([[.24+b,1.12],[.94+b,.42],[.68+b,-.1]],rim,1.5)
  }
  line([[.31,1.1],[.88,.53],[.65,.07],[1.3,-.1],[1.3,1.1]],gradient(c,w*.58,h*.91,w,h*.32,base,shade,rim,shade,base))
  line([[.33,1.1],[.9,.53],[.63,-.01]],a,3)
  line([[.37,1.12],[.968,.526],[.625,-.16],[.685,-.16],[1.03,.526],[.43,1.12]],metal)
  line([[.5,1.1],[1.1,.5],[.8,-.1]],light?'#ADB6C4':'#8B95A5',2.5)
  for(let i=0;i<20;i++)line([[.53+i*.009,1.1],[1.13+i*.009,.5]],rim,1)
  break}
 case 1:
  for(let i=0;i<68;i++){
   const d=i*h*.007;c.beginPath();c.moveTo(-20,h*.86+d*.45);c.bezierCurveTo(.42*w,.53*h+d,.71*w,1.02*h+d*.48,w*1.15,.04*h+d);c.strokeStyle=i%19===0?a:rim;c.lineWidth=i%19===0?3:1.6;c.stroke()
  }break
 case 2:
  c.globalAlpha=.45
  for(let i=0;i<30;i++){line([[i/12,0],[i/12,1]],rim,1);line([[0,i/16],[1,i/16]],rim,1)}
  c.globalAlpha=1
  for(let i=0;i<6;i++){
   const x=.44+i*.098,y=.88-i*.082;line([[x,1.1],[x,y],[1.12,y]],rim,2.4)
   c.beginPath();c.arc(x*w,y*h,8,0,Math.PI*2);c.fillStyle=a;c.fill()
  }break
 case 3:
  for(let i=0;i<40;i++){c.beginPath();c.ellipse(w*1.08,h*.86,w*(.25+i*.013),w*(.19+i*.014),-.52,0,Math.PI*2);c.strokeStyle=i%16===0?a:rim;c.lineWidth=i%16===0?5:1.5;c.stroke()}break
 case 4:
  for(let i=0;i<6;i++){const d=i*.095;line([[.2+d,1.03],[.74+d,.48],[1+d,.48],[.46+d,1.03]],gradient(c,w*(.5+d),h*.54,w*(.7+d),h*.86,base,rim,shade,base));line([[.2+d,1.03],[.74+d,.48],[1+d,.48]],i===2?metal:rim,i===2?20:2)}break
 case 5:
  for(let i=0;i<12;i++){const y=.81+i*.015;line([[0,y],[.44,y],[1.1,y-.27]],i===3?a:rim,i===3?8:2)}
  line([[.062,.158],[.062,.056],[.24,.056]],a,4);break
 }
 c.restore()
}
function lines(c:Ctx,txt:string,max:number){
 const out:string[]=[]
 for(const row of txt.split('\n')){
  let current=''
  for(const word of row.split(/\s+/)){
   if(current&&c.measureText(current+' '+word).width>max){out.push(current);current=''}
   for(const ch of (current?' ':'')+word){
    if(current&&c.measureText(current+ch).width>max){out.push(current);current=''}
    current+=ch
   }
  }
  out.push(current)
 }
 return out
}
export async function paint(canvas:HTMLCanvasElement,p:Page,format:Format,locale:Locale,scale=1,t=0){
 const [width,height]=formats[format]
 const [logo,pic]=await Promise.all([load('/assets/'+(p.logo==='mark'?'ew':p.light?'ink':'light')+'.png'),p.picture?load(p.picture):null,fonts])
 const w=1080,h=height*w/width, x=p.x/100*w
 canvas.width=Math.round(width*scale);canvas.height=Math.round(height*scale)
 const c=canvas.getContext('2d')!;c.scale(canvas.width/w,canvas.height/h)
 pattern(c,p,w,h,t)
 if(pic){
  const ratio=Math.max(w/pic.width,h/pic.height)*(1+t*.04),pw=pic.width*ratio,ph=pic.height*ratio
  c.drawImage(pic,(w-pw)/2,(h-ph)/2,pw,ph);c.fillStyle=p.light?'#f8fafc':'#0f131b';c.globalAlpha=p.shade/100;c.fillRect(0,0,w,h);c.globalAlpha=1
 }
 const k=Math.min(1,h/1000),a=accents[p.accent],fg=p.light?'#111722':'#F9FBFF',copy=p[locale]
 const logoY=h*.075
 if(p.logo==='full'){let lw=Math.max(158,295*k);c.drawImage(logo,208,135,1573,250,86,logoY,lw,lw*250/1573)}
 if(p.logo==='mark'){const lw=Math.max(48,112*k);c.drawImage(logo,33,143,445,226,86,logoY,lw,lw*226/445)}
 const center=p.align==='center',max=center?w*.83:Math.max(48,w-x-64),cx=center?w*.5:x
 c.textAlign=p.align;c.textBaseline='top'
 let y=h*p.y/100+10*t
 const drawText=(s:string,size:number,font:string,col:string,spacing:number)=>{
  if(!s)return
  c.fillStyle=col;c.font=font.replace('@',String(size))
  for(const row of lines(c,s,!center && !p.picture && font.startsWith('400') && h>830 ? Math.min(max,635) : max)){c.fillText(row,cx,y);y+=size*spacing}
 }
 if(copy.label){
  const size=Math.max(15,23*k);c.letterSpacing='2px'
  drawText(copy.label.toUpperCase(),size,'700 @px Inter',p.light?'#78551B':a,1.3)
  c.letterSpacing='0px';y+=26*k
 }
 drawText(copy.title,p.size*k,'700 @px Montserrat',fg,1.09)
 if(copy.body){y+=32*k;drawText(copy.body,Math.max(15,36*k),'400 @px Inter',p.light?'#38455C':'#D5DDE8',1.37)}
 const footerY=h*.893
 if(copy.footer){
  c.textAlign='left';c.fillStyle=a;c.fillRect(86,footerY+13*k,50,5*k)
  c.fillStyle=fg;c.font='700 '+Math.max(14,25*k)+'px Inter';c.fillText(copy.footer,154,footerY,750)
 }
 return y>(copy.footer?footerY-12:h*.985)||p.logo!=='none'&&h*p.y/100<logoY+Math.max(28,58*k)+12
}
export function renderBlob(cv:HTMLCanvasElement,type='image/png',quality=.93):Promise<Blob>{
 return new Promise((resolve,reject)=>cv.toBlob(v=>v&&v.type===type?resolve(v):reject(Error('This format is unavailable on this device.')),type,quality))
}
export async function photo(file:File){
 if(!/^image\/(jpeg|webp|png)$/.test(file.type)||file.size>20*1024*1024)throw Error('Use a JPEG, PNG or WebP up to 20 MB.')
 const src=URL.createObjectURL(file)
 try{const image=new Image();image.src=src;await image.decode()
 const cv=document.createElement('canvas');const f=Math.min(1,2400/Math.max(image.width,image.height));cv.width=image.width*f;cv.height=image.height*f;cv.getContext('2d')!.drawImage(image,0,0,cv.width,cv.height);return cv.toDataURL('image/jpeg',.89)
 }finally{URL.revokeObjectURL(src)}
}
