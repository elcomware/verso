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
export type Look={name:string;earrings?:'gold'}&{[K in keyof typeof parts]:(typeof parts)[K][number]}
const traits={
  skin:['deep','warm','light'],
  outfit:['teal','coral','gold','navy'],
  model:['maya','leo'],
} as const
export type Character={look:Look}&{[K in keyof typeof traits]:(typeof traits)[K][number]}
export const maxCharacters=48

function matches(input:object,options:Record<string,readonly string[]>){
  const keys=Object.keys(options)
  if(Object.keys(input).length!==keys.length+1)return false
  return keys.every(k=>Object.hasOwn(input,k)&&options[k].includes((input as Record<string,string>)[k]))
}

export function validLook(input:unknown):input is Look {
  if(!input||typeof input!=='object'||Array.isArray(input)||!Object.hasOwn(input,'name'))return false
  if(Object.hasOwn(input,'earrings')){
    const {earrings,...rest}=input as Look
    return earrings==='gold'&&validLook(rest)
  }
  const {name}=input as Look
  return typeof name==='string'&&name.length>0&&name.length<=84&&name.trim()===name&&
    !/[\p{Cc}\p{Cs}]/u.test(name)&&Array.from(name).length<=42&&matches(input,parts)
}

export function validCharacter(input:unknown):input is Character {
  return !!input&&typeof input==='object'&&!Array.isArray(input)&&Object.hasOwn(input,'look')&&
    validLook((input as Character).look)&&matches(input,traits)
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
