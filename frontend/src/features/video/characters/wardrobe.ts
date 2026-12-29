import { solo,type Character, type Look, validCharacter, maxCharacters } from './parts.ts'
import { cast, setCast, setPresenterStyle, type Slot } from '../stage3d/characterDirection.ts'
import type { Stage } from '../stage3d/validateStage.ts'

const template:Character={
  model:'maya',skin:'deep',outfit:'teal',
  look:{name:'Maya',earrings:'gold',hair:'bun',hairColor:'ink',eyes:'almond',brows:'soft',nose:'button',mouth:'smile',top:'shirt',bottom:'jeans',shoes:'trainers'},
}
function starter(name:string,model:Character['model'],skin:Character['skin'],outfit:Character['outfit'],parts:Partial<Look>):Character{
  const look={...template.look,...parts,name}
  if(model==='leo')delete look.earrings
  return {model,skin,outfit,look}
}
export const starters=[
  template,
  starter('Leo','leo','warm','gold',{hair:'crop',hairColor:'chestnut',eyes:'round',brows:'straight',mouth:'teeth',nose:'long',top:'hoodie',bottom:'slacks'}),
  starter('Nadia','maya','warm','coral',{hair:'bob',hairColor:'chestnut',eyes:'wide',brows:'arched',top:'dress',mouth:'teeth',shoes:'flats'}),
  starter('Kofi','leo','deep','navy',{hair:'curls',eyes:'round',nose:'broad',mouth:'teeth',bottom:'shorts'}),
  starter('Elise','maya','light','navy',{hair:'curls',hairColor:'silver',eyes:'almond',brows:'arched',nose:'long',mouth:'calm',bottom:'slacks',shoes:'boots'}),
  starter('Sam','leo','warm','teal',{hair:'shaved',eyes:'almond',brows:'straight',nose:'broad',top:'hoodie',bottom:'jeans',shoes:'boots'}),
]
export const presenters:Character[]=[
  {model:'maya',skin:'warm',outfit:'teal',look:{name:'Ada',edition:'ada',hair:'crop',hairColor:'ink',
    eyes:'almond',brows:'arched',nose:'button',mouth:'smile',top:'shirt',bottom:'slacks',shoes:'trainers'}},
  {model:'leo',skin:'light',outfit:'teal',look:{name:'Eli',edition:'eli',hair:'crop',hairColor:'chestnut',
    eyes:'round',brows:'straight',nose:'long',mouth:'smile',top:'shirt',bottom:'slacks',shoes:'trainers'}},
]
export const keyOf=(c:Character)=>c.look.name.toLowerCase()

export function characterAt(stage:Stage,id:Slot):Character|undefined{
  const model=cast(stage,id)
  if(model!=='maya'&&model!=='leo')return
  const original=starters[model==='maya'?0:1]
  return {model,skin:stage[`${id}Skin`]??original.skin,outfit:stage[`${id}Outfit`]??original.outfit,
    look:stage[`${id}Look`]??original.look}
}

// Copy the look into the shot so future wardrobe edits never restyle an
// earlier performance. Keep its action, camera, blocking and spoken syllables.
export function wear(stage:Stage,id:Slot,c:Character):Stage{
  if(solo(c.look)){
    // A change of wardrobe must not reset an existing solo shot's framing,
    // acting or speech. Switching from Classic creates a first performance.
    const next=solo(stage.pipLook)
      ?c.look.finish&&stage.castStyle!=='body'?setPresenterStyle(stage,'body'):{...stage}
      :setCast(stage,'nori','hidden')
    if(!solo(stage.pipLook)){
      next.setting=stage.setting==='illustrated'?'illustrated':'studio'
      next.castStyle='body'
      next.pip='walk';next.camera='wide';next.move='still';next.speaker='pip'
    }
    return {...next,pipModel:c.model,pipLook:{...c.look},pipSkin:c.skin,pipOutfit:c.outfit}
  }
  if(solo(stage.pipLook))id='pip'
  const wasHidden=cast(stage,id)==='hidden'
  const next=setCast(stage,id,c.model)
  next[`${id}Skin`]=c.skin
  next[`${id}Outfit`]=c.outfit
  next[`${id}Look`]={...c.look}
  if(wasHidden&&next.camera===(id==='pip'?'nori':'pip'))next.camera='pair'
  return next
}
export function shelf(...sources:(Character[]|undefined)[]):Character[]{
  const entries=new Map<string,Character>()
  for(const list of sources)for(const item of list??[]){
    if(validCharacter(item)&&!entries.has(keyOf(item)))entries.set(keyOf(item),item)
  }
  return [...entries.values()]
}
export function remember(list:Character[]|undefined,person:Character){
  const updated=shelf([person],list)
  return updated.length>maxCharacters?undefined:updated
}
