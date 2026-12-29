// Portable appearance data is shared by both animation styles and the
// character shelf. Keep this module independent of renderers and the UI.
export const parts={
  hair:['bun','crop','curls','bob','shaved'],
  hairColor:['ink','chestnut','honey','silver'],
  eyes:['round','almond','wide'],
  brows:['soft','arched','straight'],
  nose:['button','long','broad'],
  mouth:['smile','teeth','calm'],
  top:['shirt','hoodie','dress'],
  bottom:['jeans','slacks','shorts'],
  shoes:['trainers','flats','boots'],
} as const
// The full-body renderer and Classic currently have different wardrobe ranges.
export const presenterParts={
  ...parts,
  hair:['crop','curls'],top:['shirt','hoodie'],bottom:['slacks','jeans'],shoes:['trainers','boots'],
} as const
export const presenterModels={ada:'maya',eli:'leo'} as const
export const finishes=['ink','portrait'] as const
export const profiles=['soft','defined'] as const
export const facialHair=['smooth','stubble'] as const
export const accessories=['none','glasses','hoops'] as const
export type Finish=typeof finishes[number]
export type Look={name:string;earrings?:'gold';edition?:keyof typeof presenterModels
  profile?:typeof profiles[number];facialHair?:typeof facialHair[number]
  finish?:Finish;accessory?:typeof accessories[number]}&{[K in keyof typeof parts]:(typeof parts)[K][number]}
const traits={
  skin:['deep','warm','light'],
  outfit:['teal','coral','gold','navy'],
  model:['maya','leo'],
} as const
export type Character={look:Look}&{[K in keyof typeof traits]:(typeof traits)[K][number]}
export const maxCharacters=48
// Presets carry their legacy identifier for the old prop scenes. Custom
// bodies are portable even when there is no corresponding preset.
export const solo=(look?:Look)=>!!(look?.edition||look?.finish)
export const finishOf=(look:Look):Finish=>look.finish??(look.edition==='ada'?'ink':'portrait')
// Resolve missing fields on earlier projects without rewriting their data.
// Once customised, the face travels independently of the body underneath.
export const profileOf=(c:Character)=>c.look.profile??(c.model==='maya'?'soft':'defined')
export const beardOf=(c:Character)=>c.look.facialHair??(c.model==='maya'?'smooth':'stubble')
export function restyle(person:Character,finish:Finish):Character{
  const {earrings,edition,...look}=person.look
  return {...person,look:{...look,finish,profile:profileOf(person),facialHair:beardOf(person),
    hair:look.hair==='crop'||look.hair==='shaved'?'crop':'curls',
    top:look.top==='hoodie'?'hoodie':'shirt',bottom:look.bottom==='jeans'?'jeans':'slacks',
    shoes:look.shoes==='boots'?'boots':'trainers',
    accessory:look.accessory??(earrings||edition==='ada'?'hoops':edition==='eli'?'glasses':'none')}}
}

function matches(input:object,options:Record<string,readonly string[]>){
  const keys=Object.keys(options)
  if(Object.keys(input).length!==keys.length+1)return false
  return keys.every(k=>Object.hasOwn(input,k)&&options[k].includes((input as Record<string,string>)[k]))
}

export function validLook(input:unknown):input is Look {
  if(!input||typeof input!=='object'||Array.isArray(input)||!Object.hasOwn(input,'name'))return false
  if(Object.hasOwn(input,'finish')){
    const {finish,accessory,profile,facialHair:beard,...rest}=input as Look
    return !!finish&&finishes.includes(finish)&&
      (!Object.hasOwn(input,'accessory')||!!accessory&&accessories.includes(accessory))&&
      (!Object.hasOwn(input,'profile')||!!profile&&profiles.includes(profile))&&
      (!Object.hasOwn(input,'facialHair')||!!beard&&facialHair.includes(beard))&&
      matches(rest,presenterParts)&&validLook(rest)
  }
  if(Object.hasOwn(input,'edition')){
    const {edition,...rest}=input as Look
    return (edition==='ada'||edition==='eli')&&matches(rest,presenterParts)&&validLook(rest)
  }
  if(Object.hasOwn(input,'earrings')){
    const {earrings,...rest}=input as Look
    return earrings==='gold'&&validLook(rest)
  }
  const {name}=input as Look
  return typeof name==='string'&&name.length>0&&name.length<=84&&name.trim()===name&&
    !/[\p{Cc}\p{Cs}]/u.test(name)&&Array.from(name).length<=42&&matches(input,parts)
}

export function validCharacter(input:unknown):input is Character {
  if(!input||typeof input!=='object'||Array.isArray(input)||!Object.hasOwn(input,'look'))return false
  const {look,model}=input as Character
  return validLook(look)&&matches(input,traits)&&(!look.edition||model===presenterModels[look.edition])
}

export function validCharacters(input:unknown):input is Character[] {
  if(!Array.isArray(input)||input.length>maxCharacters)return false
  const names=new Set<string>()
  for(const character of input){
    if(!validCharacter(character))return false
    const key=character.look.name.toLowerCase()
    if(names.has(key))return false
    names.add(key)
  }
  return true
}
