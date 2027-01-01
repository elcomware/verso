// Sliders use integer percentages around a neutral zero. The source raster
// stays unchanged and can be edited again after export or a project reload.
export const toneKeys=['exposure','contrast','warmth','highlights','shadows'] as const
export type ToneKey=typeof toneKeys[number]
export type PhotoTone=Record<ToneKey,number>
export const neutralTone:PhotoTone={exposure:0,contrast:0,warmth:0,highlights:0,shadows:0}

export function validPhotoTone(value:PhotoTone) {
  return !!value&&typeof value==='object'&&!Array.isArray(value)&&
    Object.keys(value).length===toneKeys.length&&toneKeys.every(key=>
      Number.isInteger(value[key])&&Math.abs(value[key])<=100)
}

// These are ordinary, editable tone recipes. No baked raster, new renderer,
// hidden preset ID or second colour pipeline is persisted in the project.
export const photoTonePresets:readonly {key:string;name:[string,string];tone?:PhotoTone}[]=[
  {key:'original',name:['Original','Original']},
  {key:'warm',name:['Warm light','Lumière chaude'],tone:{exposure:6,contrast:-4,warmth:30,highlights:-6,shadows:8}},
  {key:'cool',name:['Cool light','Lumière froide'],tone:{exposure:0,contrast:5,warmth:-28,highlights:2,shadows:0}},
  {key:'soft',name:['Soft contrast','Contraste doux'],tone:{exposure:6,contrast:-20,warmth:0,highlights:-15,shadows:20}},
  {key:'punch',name:['Strong contrast','Contraste marqué'],tone:{exposure:0,contrast:24,warmth:0,highlights:-8,shadows:-10}},
]
export function activePhotoTone(tone?:PhotoTone) {
  const values=tone??neutralTone
  return photoTonePresets.find(preset=>toneKeys.every(key=>(preset.tone??neutralTone)[key]===values[key]))
}
