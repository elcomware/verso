import type { Look } from './parts.ts'

export const words={
  hair:['Hairstyle','Coiffure'],hairColor:['Hair colour','Couleur des cheveux'],eyes:['Eyes','Yeux'],
  brows:['Eyebrows','Sourcils'],nose:['Nose','Nez'],mouth:['Mouth','Bouche'],
  top:['Top','Haut'],bottom:['Bottoms','Bas'],shoes:['Shoes','Chaussures'],
  skin:['Skin tone','Teint'],outfit:['Clothing colour','Couleur du vêtement'],
} satisfies Record<Exclude<keyof Look,'profile'|'facialHair'|'finish'|'accessory'|'name'|'earrings'|'edition'>|'skin'|'outfit',string[]>
export const names:Record<string,string[]>={
  bun:['Bun','Chignon'],crop:['Crop','Court'],curls:['Curls','Boucles'],bob:['Bob','Carré'],shaved:['Shaved','Rasé'],
  ink:['Black','Noir'],chestnut:['Chestnut','Châtain'],honey:['Honey','Miel'],silver:['Silver','Argent'],
  round:['Round','Ronds'],almond:['Almond','En amande'],wide:['Wide','Grands'],
  soft:['Soft','Doux'],arched:['Arched','Arquées'],straight:['Straight','Droits'],
  button:['Button','Petit'],long:['Long','Long'],broad:['Broad','Large'],
  smile:['Smile','Sourire'],teeth:['Show teeth','Dents visibles'],calm:['Neutral','Neutre'],
  shirt:['Shirt','Chemise'],hoodie:['Hoodie','Sweat'],dress:['Dress','Robe'],
  jeans:['Jeans','Jean'],slacks:['Trousers','Pantalon'],shorts:['Shorts','Short'],
  trainers:['Trainers','Baskets'],flats:['Flats','Ballerines'],boots:['Boots','Bottes'],
  deep:['Deep','Foncé'],warm:['Warm','Doré'],light:['Light','Clair'],
  teal:['Teal','Sarcelle'],gold:['Gold','Doré'],coral:['Coral','Corail'],navy:['Navy','Marine'],
}
export const presenterNames:Record<string,string[]>={
  crop:['Original','D’origine'],shirt:['Original','D’origine'],hoodie:['Knit collar','Col en maille'],
  teal:['Forest','Forêt'],trainers:['Original','D’origine'],
}
