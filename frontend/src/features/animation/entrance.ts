import type { Layer } from '../layers/layers.ts'

// Only the disposable frame gets a progress value. The symbol keeps
// playback state out of saved projects, clipboard JSON and still exports.
export const entrancePhase=Symbol('layer entrance')
export type PlayingLayer=Layer & {[entrancePhase]?:number}
export function entering(layer:Layer,time:number,duration:number):PlayingLayer {
  if(!layer.entrance||layer.hidden)return layer
  const start=(layer.window?.start??0)*duration
  const stop=(layer.window?.end??1)*duration
  const ms=Math.max(0,(stop-start)*1000)
  const delay=Math.min(layer.entranceDelay??0,Math.max(0,ms-50))
  const span=Math.min(layer.entranceDuration??500,ms-delay)
  const phase=span>0?Math.min(1,Math.max(0,((time-start)*1000-delay)/span)):1
  return phase>=1?layer:{...layer,[entrancePhase]:1-(1-phase)**3}
}
export function animateEntrance(c:CanvasRenderingContext2D,l:PlayingLayer,w:number,h:number) {
  const t=l[entrancePhase]
  if(t===undefined)return
  c.globalAlpha*=t
  if(l.entrance==='rise')c.translate(0,Math.min(120,h*.6)*(1-t))
  if(l.entrance==='slide')c.translate(-Math.min(160,w*.6)*(1-t),0)
  if(l.entrance==='pop')c.scale(.65+.35*t,.65+.35*t)
}
