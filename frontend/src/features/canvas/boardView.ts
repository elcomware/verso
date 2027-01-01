import type { Page } from '../projects/model.ts'

// Only the wide, fitted poster/carousel workspace reserves this label space.
// Mobile keeps the previous artboard fit, including its important touch area.
export function boardFit(view:{width:number;height:number},ratio:number,caption:boolean,compactLaptop=false) {
  return Math.max(80,Math.min(view.width-32,(view.height-(caption?(compactLaptop?18:54):22))*ratio))
}
export function boardInfo(index:number,title:string,w:number,h:number) {
  return {name:(index+1)+' · '+(title.trim()||'Page'),size:w+' × '+h+' px'}
}

// The source is the actual page backdrop, not a selected image layer covering
// it. Solid fill resolves exactly like the shared pattern renderer.
export function backgroundInfo(p:Pick<Page,'style'|'light'|'picture'|'background'|'fill'|'brand'>) {
  if(p.picture||p.background)return {kind:'photo'} as const
  if(p.style!==12)return {kind:'pattern'} as const
  return {kind:'solid',colour:p.fill??(p.light?(p.brand?.paper??'#ffffff'):(p.brand?.ink??'#101820'))} as const
}
