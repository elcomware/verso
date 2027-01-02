// Extended device-local kit roles. The portable compact Brand keeps only
// primary artwork. Historical variations retain their exact array positions.
export const logoRoles=['primary','reversed','monogram','monochrome'] as const
export type LogoRole=typeof logoRoles[number]
export type LogoSurface='light'|'dark'
export type LogoMode='auto'|LogoRole
type LogoProfile<B extends {logo:string}={logo:string}> = {
  brand:B; variations:string[]; monochrome?:string; primarySurface?:LogoSurface
}
const png=(v:unknown):v is string=>typeof v==='string'&&v.length<=600000&&
  (!v||/^data:image\/png;base64,[a-zA-Z0-9+/]+=*$/.test(v))
export function validLogoRoles(k:LogoProfile) {
  return Array.isArray(k.variations)&&k.variations.length===2&&k.variations.every(png)&&
    (k.monochrome===undefined||png(k.monochrome))&&
    (k.primarySurface===undefined||k.primarySurface==='light'||k.primarySurface==='dark')
}
export function logoArtwork(k:LogoProfile,role:LogoRole) {
  return role==='primary'?k.brand.logo:role==='reversed'?k.variations[0]:role==='monogram'?k.variations[1]:k.monochrome??''
}
export function putLogoArtwork<B extends {logo:string}>(k:LogoProfile<B>,role:LogoRole,src:string):Partial<LogoProfile<B>> {
  if(!png(src))throw Error('Invalid logo artwork')
  if(role==='primary')return {brand:{...k.brand,logo:src}}
  if(role==='monochrome')return {monochrome:src}
  return {variations:k.variations.map((v,i)=>i===(role==='reversed'?0:1)?src:v)}
}
// Legacy logo cards presented primary on dark and reversed on light. Keep
// that authored convention for existing profiles until the user sets it.
export function roleSurface(k:LogoProfile,role:'primary'|'reversed'):LogoSurface {
  const primary=k.primarySurface??'dark'
  return role==='primary'?primary:primary==='dark'?'light':'dark'
}
// Classify the actual backdrop, not the names of editable palette roles.
// Threshold is where black/white foreground contrast is approximately equal.
export function surfaceOf(hex:string|undefined):LogoSurface|undefined {
  if(!hex||!/^#[0-9a-f]{6}$/i.test(hex))return
  const channels=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
    .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
  return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722>=.179?'light':'dark'
}
export function roleBackdrop(colors:{ink:string;paper:string},surface:LogoSurface){
  const first=surface==='light'?colors.paper:colors.ink
  const second=surface==='light'?colors.ink:colors.paper
  return surfaceOf(first)===surface?first:surfaceOf(second)===surface?second:surface==='light'?'#FAF9F6':'#202226'
}
export function logoOnSurface(k:LogoProfile,surface:LogoSurface,mode:LogoMode='auto') {
  const role=mode==='auto'?(surface===roleSurface(k,'primary')?'primary':'reversed'):mode
  return {role,src:logoArtwork(k,role)}
}
type Swatch={name:string;hex:string;role?:'ink'|'accent'|'paper'}
export function promoteAccent<T extends Swatch>(colors:T[],index:number):T[]|undefined {
  const chosen=colors[index],prior=colors.findIndex(c=>c.role==='accent')
  if(!chosen||chosen.role||prior<0)return
  return colors.map((c,i)=>{
    if(i===index)return {...c,role:'accent'}
    if(i===prior){const {role,...plain}=c;return plain as T}
    return c
  })
}
