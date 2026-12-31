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
