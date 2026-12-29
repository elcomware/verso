import { contrast, mix } from '../brand/brand'
import type { Layer } from '../layers/layers'
import type { Locale } from '../projects/model'

type Portrait = {
  head: number
  body: number
  hair: number
  skin: string
  cloth: string
  detail: string
  locale: Locale
}
type Box = {x:number; y:number; w:number; h:number}

// One folder, ten independent monochrome paths. Switching the outfit
// does not change the facial expression or alter the registration box.
export function portrait(options:Portrait, box:Box):Layer[] {
  const {skin,cloth,detail,locale}=options
  const face = options.head&3, haircut = options.hair&3, dress = options.body&3
  const dark = '#191621', light = '#fff6e8'
  const hair = mix('#0e0c15',skin,.125)
  const shadow = mix(skin,contrast(skin,dark)<2.8?'#150f21':'#7e2516',.28)
  const stitching = contrast(cloth,light)>3 ? light : dark
  const collar = contrast(detail,cloth)>1.6 ? detail : mix(detail,stitching,.68)
  function part(elementId:number,ink:string,en:string,fr:string):Layer {
    const french = locale==='fr'
    return {
      ...box, id:'portrait-'+elementId,kind:'element',elementId,ink,name:french?fr:en,
      folderId:'portrait',folderName:french?'Personnage':'Portrait',
    }
  }
  return [
    part(167+haircut,hair,'Back of hair','Chevelure'),
    part(151+face,skin,'Face and neck','Visage et cou'),
    part(155+face,shadow,'Shadows','Ombres'),
    part(159+face,light,'Highlights','Lumière'),
    part(163+face,contrast(skin,dark)<2.8?'#090813':'#18141c','Expression','Expression'),
    part(171+haircut,hair,'Hairline','Mèches'),
    part(175+haircut,mix(hair,skin,.34),'Hair texture','Reflets'),
    part(179+dress,cloth,'Outfit','Vêtement'),
    part(183+dress,collar,'Collar','Col'),
    part(187+dress,dress===2?mix(collar,cloth,.75):mix(cloth,stitching,.57),'Tailoring','Coutures'),
  ]
}
