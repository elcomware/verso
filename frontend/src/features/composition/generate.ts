import { contrast, type Brand } from '../brand/brand'
import { readableLayout } from './quality'
import { compose } from '../rendering/scene'
import type { Project } from '../projects/model'
import { mapPalette, maps } from './maps'
import { editorialPost } from '../packs/posts/editorialPost'
import { portraitPoster } from './portraitPoster'
import { posterPalette, posters } from './posters'
import { ribbonPalette, ribbons } from './ribbons'

import { recipe, brandRecipe, type Request } from './recipePlan'
export { recipe, brandRecipe, type Request } from './recipePlan'

// Keep the editor and all previews on the same materialised project.
// Check both languages before accepting a variant. Bound retries so a
// missing font or a future oversized brief cannot hang the gallery.
export function propose(req:Request,edition:number,slot:number,people=false,photo?:{src:string; alternate:boolean},variation=0,brand?:Brand|null) {
  const build = req.kind==='carousel'?ribbons:req.kind==='poster'?(people?portraitPoster:posters):maps
  for(let attempt=0;attempt<5;attempt++) {
    const base=recipe(req,edition,slot,attempt+variation)
    const r=brandRecipe(req.kind==='carousel'?ribbonPalette(base):req.kind==='poster'?
      (people||photo?base:{...base,...posterPalette(base)}):mapPalette(base),brand)
    const project:Project=photo&&r.kind==='poster'?
      editorialPost(r.item,'portrait',r.locale,contrast(r.paper,'#ffffff')>contrast(r.paper,'#000000'),
        photo.src,photo.alternate,{...r,frame:(['plate','column','round','inset'] as const)[r.layout],face:r.heading})
      :build(r)
    if(brand)for(const page of project.pages)page.brand={...page.brand??{font:'Inter',logo:''},name:brand.name,
      ink:brand.ink,accent:brand.accent,paper:brand.paper}
    if(r.kind==='poster')project.contentType='poster'
    if(project.pages.every(page=>page.layers && page.layers.length<=64 &&
      readableLayout(compose(page,project.format,'en')) && readableLayout(compose(page,project.format,'fr')))) {
      return {project,r}
    }
  }
  return undefined
}
