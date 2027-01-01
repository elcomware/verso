import type { Project, Locale } from '../projects/model'
import { compose } from '../rendering/scene'
import { measureCopy } from '../rendering/artGuard'
import { paint } from '../rendering/render'

export { readableLayout } from './layoutQuality'

// Geometry ignores tint, gradients, photographs and overlays. Reuse one small
// background proof for both languages and discard it with the current batch.
export async function proofContrast(project:Project, surface:HTMLCanvasElement, cancelled:()=>boolean, locales:readonly Locale[]=['en','fr']) {
  if(!locales.length)return false
  for(const page of project.pages){
    if(cancelled())return false
    const scene=compose(page,project.format,locales[0])
    await paint(surface,page,project.format,locales[0],.25,0,'',true,undefined,scene)
    if(cancelled())return false
    const samples=surface.getContext('2d')!.getImageData(0,0,surface.width,surface.height).data
    for(const layout of [scene,...locales.slice(1).map(lang=>compose(page,project.format,lang))]){
      const metrics=measureCopy(surface,layout,samples)
      if(!metrics.length||metrics.some(sample=>sample.ratio<sample.goal))return false
    }
  }
  return true
}

// Retain only the visual choices from the last batch. Project IDs, timestamps,
// copy and the image bytes themselves must never enter the comparison.
export function coverSignature(project:Project) {
  const page=project.pages[0]
  return JSON.stringify([page.fill,page.layers?.map(l=>[
    l.kind,l.elementId,l.face,l.ink,l.x,l.y,l.w,l.h,l.angle,l.opacity,l.photo?.length,
  ])])
}
