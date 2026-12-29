import { contrast, mix, type Brand } from '../brand/brand'
import { readableLayout } from './quality'
import { compose } from '../rendering/scene'
import type { Project } from '../projects/model'
import { mapPalette, maps } from './maps'
import { editorialPost } from '../packs/posts/editorialPost'
import { portraitPoster } from './portraitPoster'
import { posterPalette, posters } from './posters'
import { ribbonPalette, ribbons } from './ribbons'
import type { Recipe, Style } from './recipe'

export type Request = Pick<Recipe,'kind'|'item'|'locale'|'style'>
type Dyes = Pick<Recipe,'paper'|'ink'|'accent'|'secondary'|'tint'>
type Pair = [Recipe['heading'], Recipe['body']]

// Each base is a paper/ink pair and two pigments. The reverse printing
// uses a different lightness range so the same palette also works on dark.
const inks:Record<Style,string[]> = {
  vintage: ['f8e9c9 2c3024 b14322 286458','f8e5d7 31212c a22930 2e586e',
    'f2eacf 17384a 1e5d69 b95617','eee6d6 292440 74463c 994f13'],
  editorial: ['fbf8ef 162d35 005d63 b33228','f9eee5 2b1d24 9e243e 2e5274',
    'f3eee1 243025 3e6750 95400c','f4f3ee 182249 2648af 9f3d22'],
  modern: ['f0f5f5 0e2036 255cc3 087561','eff6e9 122e28 13734f 4248c8',
    'f4f0ff 1c1843 5c34c5 a33260','f8eee7 291b19 b7391d 204e69'],
  bold: ['fff3ab 1d192c 4b26b7 ae1d40','e0ffac 101f2e 153ca9 9a2847',
    'ffe6f1 201631 ba1757 1d4ac0','ddf3ff 101828 1d43d0 af3314'],
}
const fonts: Record<Style,Pair[]> = {
  editorial:[['PlayfairDisplay','Inter'],['Fraunces','DM'],['Display','Manrope'],['LiberationSerif','Inter']],
  vintage:[['Fraunces','DM'],['CormorantGaramond','Manrope'],['PlayfairDisplay','Inter'],['Narrow','DM']],
  modern:[['SpaceGrotesk','Inter'],['Manrope','DM'],['DM','Inter'],['Montserrat','Manrope']],
  bold:[['Narrow','DM'],['Montserrat','Inter'],['SpaceGrotesk','DM'],['Narrow','Manrope']],
}

function legible(colour:string, ink:string, surface:string) {
  for(let n=0;n<=20;n++) {
    const test = mix(colour,ink,n/20)
    if(contrast(test,surface)>=4.7) return test
  }
  return ink
}

function palette(style:Style,index:number,roll:(n:number)=>number):Dyes {
  const [light,dark,one,two] = inks[style][index%4].split(' ').map(c=>'#'+c)
  const reverse = index>=4
  const sheet = reverse?dark:light, ink = reverse?light:dark
  const paper = mix(sheet,reverse?'#020710':'#ffffff',roll(6)*.08)
  const colour=(a:string,b:string) => legible(mix(a,b,roll(9)*.042),ink,paper)
  const accent = colour(one,two), secondary = colour(two,one)
  const tint = mix(paper,roll(2)?accent:secondary,.07+.02*roll(6))
  return {paper,ink,accent,secondary,tint}
}

// An indexed stream lets us regenerate a proposal without allocating the
// product of all domains. Each set covers four distinct layouts and bases.
function stream(seed:number) {
  let v = seed | 0
  return (n:number) => {
    v = (Math.imul(1664525,v) + 1013904223) >>> 0
    return Math.floor((v / 4294967296) * n)
  }
}
export function recipe(req:Request,edition:number,slot:number,attempt=0):Recipe {
  const {style,item,kind}=req
  let hash=5381
  for (const ch of [item.name,kind,style,edition].join('/')) hash=Math.imul(hash,33)^ch.charCodeAt(0)
  const offset=stream(hash)(4)
  const seed=(hash ^ Math.imul(slot+1,0x85ebca6b) ^ Math.imul(attempt,0xc2b2ae35))>>>0
  const roll=stream(seed)
  const base=(slot+offset)%4 + ((slot+edition)%2)*4
  const [heading,body]=fonts[style][(slot + edition + attempt)%4]
  return {...req,...palette(style,base,roll),seed,layout:(slot+edition)%4,heading,body,
    pattern:roll(8),ornament:roll(8),rhythm:roll(6)}
}

// Personalise before layout and contrast checks, keeping editable pigments
// identical in the result, selector and preview.
export function brandRecipe(r:Recipe,brand?:Brand|null):Recipe {
  if(!brand)return r
  const {ink,paper,accent}=brand
  const lightAccent=legible(accent,paper,ink)
  const darkAccent=legible(accent,ink,paper)
  if(r.kind==='carousel'){
    const pop=contrast(accent,ink)>4.5?accent:lightAccent
    if(r.layout===0)return {...r,paper:mix(paper,pop,.68),ink,accent:pop,secondary:paper,tint:mix(paper,ink,.08)}
    if(r.layout===1)return {...r,paper:ink,ink:paper,accent:pop,secondary:mix(paper,pop,.34),tint:mix(ink,paper,.08)}
    return {...r,paper,ink,accent:pop,secondary:mix(paper,accent,.39),tint:mix(paper,ink,.08)}
  }
  return {...r,paper,ink,accent:darkAccent,secondary:mix(darkAccent,ink,.5),tint:mix(paper,accent,.14)}
}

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
