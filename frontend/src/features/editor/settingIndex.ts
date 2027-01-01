import {canFinish,supports} from '../layers/properties.ts'
import type {Layer} from '../layers/layers'

export type Tab='Content'|'Type'|'Photo'|'Layout'|'Appearance'|'Motion'
export type PropertyJump={layer:string;tab:Tab;section?:string;query?:string;focus?:boolean}

export const fields={
  Content:['name','elementId','photo'],
  Position:['x','y','angle','opacity','mirrorX','mirrorY','lockRatio'],
  Dimensions:['w','h'],Limits:['limits'],
  Spacing:['padding'],
  Visibility:['hidden','blendMode'],
  Shape:['cornerRadius','lineStart','lineEnd'],
  Border:['strokeWidth','strokeInk','strokeStyle','strokeEdges','outlineOnly','frameWidth','frameStyle','frameEdges','frameRadius','frameInk'],
  Finish:['gradientInk','gradientAngle','texture','textureInk','textureOpacity'],
  Typography:['size','face','tracking','leading','align','bold','italic','underline'],
  'Text outline':['textOutlineWidth','textOutlineInk'],
  Letters:['highlight','strike','script','scale'],
  Fill:['ink','elementPalette','textBackground','elementPaper','framePaper'],
  Adjustments:['tone'],
  Crop:['photoFit','mask','feather','flipX','flipY'],Framing:['zoom','cropX','cropY'],Edges:['trim'],
  Shadow:['shadow','shadowX','shadowY','shadowBlur','shadowOpacity','shadowInk'],
  Animation:['motion','window','entrance','entranceDelay','entranceDuration'],
} as const satisfies Record<string,readonly (keyof Layer)[]>
export type Key=typeof fields[keyof typeof fields][number]
export const labels:Record<Key,[string,string]>={
  tone:['Photo adjustments','Réglages de l’image'],
  limits:['Resize limits','Limites de taille'],name:['Layer name','Nom du calque'],elementId:['Vector','Vecteur'],photo:['Photo','Photo'],
  lockRatio:['Lock proportions','Garder les proportions'],mirrorX:['Flip horizontally','Miroir horizontal'],mirrorY:['Flip vertically','Miroir vertical'],
  padding:['Padding','Marge interne'],blendMode:['Blend mode','Fusion'],
  lineStart:['Line start','Début du trait'],lineEnd:['Line end','Fin du trait'],
  strokeStyle:['Border style','Style du contour'],strokeEdges:['Edges','Bords'],
  frameWidth:['Frame width','Épaisseur du cadre'],frameInk:['Frame colour','Couleur du cadre'],
  frameRadius:['Frame corners','Coins du cadre'],frameStyle:['Frame style','Style du cadre'],
  frameEdges:['Frame edges','Bords du cadre'],framePaper:['Background','Fond'],
  gradientInk:['Gradient colour','Couleur du dégradé'],gradientAngle:['Gradient angle','Angle du dégradé'],
  texture:['Texture','Motif'],textureInk:['Texture colour','Couleur du motif'],textureOpacity:['Texture opacity','Opacité du motif'],
  shadow:['Shadow','Ombre'],shadowX:['Shadow X','Ombre X'],shadowY:['Shadow Y','Ombre Y'],
  shadowBlur:['Shadow blur','Flou'],shadowInk:['Shadow colour','Couleur de l’ombre'],shadowOpacity:['Shadow opacity','Opacité de l’ombre'],
  motion:['Object animation','Animation de l’objet'],entrance:['Entrance','Entrée'],entranceDelay:['Entrance delay','Délai'],entranceDuration:['Entrance length','Durée'],
  textOutlineWidth:['Glyph outline width','Épaisseur du contour du texte'],textOutlineInk:['Glyph outline colour','Couleur du contour du texte'],
  highlight:['Highlight','Surlignage'],strike:['Strikethrough','Barrer'],script:['Script','Exposant'],scale:['Relative size','Taille relative'],
  cornerRadius:['Corner radius','Rayon des coins'],strokeWidth:['Border thickness','Épaisseur du contour'],
  strokeInk:['Border colour','Couleur du contour'],outlineOnly:['Outline only','Contour seul'],
  x:['X','X'],y:['Y','Y'],w:['Width','Largeur'],h:['Height','Hauteur'],angle:['Rotation','Rotation'],
  opacity:['Opacity','Opacité'],size:['Font size','Corps'],face:['Typeface','Police'],tracking:['Tracking','Approche'],
  leading:['Line height','Interligne'],align:['Alignment','Alignement'],bold:['Bold','Gras'],italic:['Italic','Italique'],
  underline:['Underline','Souligné'],ink:['Layer colour','Couleur du calque'],textBackground:['Text background','Fond du texte'],
  elementPalette:['Illustration colours','Couleurs de l’illustration'],
  elementPaper:['Element background','Fond de l’élément'],
  hidden:['Hidden','Masqué'],zoom:['Zoom','Zoom'],cropX:['Horizontal','Horizontal'],cropY:['Vertical','Vertical'],
  photoFit:['Fit image','Ajuster'],mask:['Mask','Masque'],feather:['Feather','Fondu'],flipX:['Flip horizontally','Miroir horizontal'],
  flipY:['Flip vertically','Miroir vertical'],trim:['Trim','Recadrage'],window:['Visibility window','Durée de visibilité'],
}
export const categories:Record<string,Tab> = {Content:'Content',Position:'Layout',Dimensions:'Layout',Limits:'Layout',Spacing:'Layout','Stack order':'Layout',
  Shape:'Layout',Border:'Appearance',Finish:'Appearance',Shadow:'Appearance',Visibility:'Appearance',
  Typography:'Type','Text box':'Type','Text outline':'Appearance',Letters:'Type',Fill:'Appearance',Crop:'Photo',Source:'Photo',Adjustments:'Photo','Colour filters':'Photo',Framing:'Photo',Focus:'Photo',Edges:'Photo',Animation:'Motion'}
export const synonyms:Record<string,string>={
  Animation:'tip x tip y jitter frequency vibration fréquence pointe hand adjustments réglages de la main duration durée timing show from until start pacing easing direction anchor scale visibility window début fin minutage rythme direction ancrage échelle fade rise slide pop motion animate stroke path camera draw drawing hand left right hand size skin tone marker pen stylus chalk presenter doodle dessiner main gauche droite taille carnation feutre stylo stylet craie write cue effect exit pause animer tracé main caméra effet sortie',
  'Stack order':'layer order send to backward back bring forward front stacking z index ordre calques avancer reculer plan premier arrière',
  Border:'forme stroke dash dotted border contour bordure épaisseur arrondi outline',
  Typography:'font family weight line spacing tracking',
  'Text outline':'glyph outline letter stroke contour des lettres',
  'Text box':'auto width fixed width largeur automatique largeur fixe',
  Letters:'character letter highlight script surlignage uppercase lowercase case exposant indice',
  Position:'align rotation flip alignement horizontal vertical repère',
  Limits:'minimum maximum min max width height taille largeur hauteur',
  Dimensions:'size taille height width reflow',
  Finish:'gradient texture pattern grid lines dots motifs dégradé',
  Visibility:'mix transparency transparence hide visible opacity',
  Source:'photo image replace crop source remplacer recadrer',
  Adjustments:'exposure contrast warmth highlights shadows exposition contraste chaleur hautes lumières ombres',
  'Colour filters':'photo filter treatment preset warm cool soft strong original filtre photo couleur traitement préréglage',
  Shadow:'glow centred shadow halo lueur ombre centrée',
  Crop:'aspect ratio source mask image photo rapport proportions',
  Framing:'zoom horizontal vertical crop cadrage recadrage',
  Focus:'photo focus target centre cible image',Edges:'trim crop edges bord recadrage',
}

// Shared by the Inspector and the ribbon. Check capabilities before offering a jump.
const sectionTitles:Record<string,[string,string]>={
  Content:['Layer content','Contenu du calque'], Position:['Position','Position'],
  Dimensions:['Dimensions','Dimensions'], Limits:['Resize limits','Limites de taille'],
  Spacing:['Padding','Marges internes'], 'Stack order':['Layer order','Ordre des calques'],
  Shape:['Shape','Forme'], Border:['Border','Contour'], Finish:['Gradient & texture','Dégradé et motif'],
  Typography:['Typography','Typographie'],'Text box':['Text box','Zone de texte'],'Text outline':['Outline','Contour du texte'],Letters:['Letter styling','Style des caractères'],Framing:['Framing','Cadrage précis'],
  Source:['Source','Source'],Adjustments:['Adjustments','Réglages'],'Colour filters':['Colour filters','Filtres de couleur'],
  Focus:['Focal point','Point focal'],Edges:['Crop by edge','Recadrer par bord'],
  Fill:['Fill','Remplissage'], Crop:['Photo shape & fit','Forme et cadrage'],
  Shadow:['Shadow','Ombre'], Visibility:['Blending & visibility','Fusion et visibilité'],
  Animation:['Motion settings','Animation'],
}
export const normalise=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/colour/g,'color')
export function sectionTerms(title:string,kind?:Layer['kind']) {
  const keys:readonly Key[]=fields[title as keyof typeof fields]??[]
  const names=keys.filter(key=>{
    if(title==='Shape')return kind==='line'?key!=='cornerRadius':key==='cornerRadius'
    if(title==='Content')return key==='name'||(key==='photo'&&kind==='image')||(key==='elementId'&&kind==='element')
    if(title==='Fill')return (key==='ink'&&kind!=='image'&&kind!=='brand')||
      (key==='textBackground'&&kind==='text')||((key==='elementPaper'||key==='elementPalette')&&kind==='element')||
      (key==='framePaper'&&(kind==='image'||kind==='brand'))
    if(title==='Border')return (kind==='ellipse'||kind==='box')!==key.startsWith('frame')
    return true
  })
  let alias=synonyms[title]
  if(title==='Shape')alias=kind==='line'?'line thickness arrow ends stroke dash trait épaisseur flèche':'rounded corners square circle carré cercle arrondi'
  if(title==='Content')alias=kind==='text'?'text texte edit modifier':kind==='image'?'source replace photo image remplacer':kind==='element'?'source replace element élément remplacer':''
  return [title,...(sectionTitles[title]??[]),...names.flatMap(key=>labels[key]),alias].join(' ')
}
export function settingResults(layer:Layer,video:boolean,fr:boolean,query:string) {
  if(!query.trim())return []
  const ok=(title:string)=>{
    switch(title) {
      case 'Spacing':case 'Typography':case 'Text box':case 'Text outline':case 'Letters':return layer.kind==='text'
      case 'Animation':return video
      case 'Shape':return supports(layer,'stroke')
      case 'Source':case 'Adjustments':case 'Colour filters':case 'Focus':case 'Edges':case 'Framing':case 'Crop':return supports(layer,'crop')
      case 'Fill':return supports(layer,'paper')||!layer.outlineOnly
      case 'Border':return supports(layer,'shape')||supports(layer,'frame')
      case 'Finish':return canFinish(layer)&&!layer.outlineOnly
      default:return true
    }
  }
  const words=normalise(query).trim().split(/\s+/)
  return Object.keys(categories).filter(ok).flatMap(section=>{
    const terms=normalise(sectionTerms(section,layer.kind))
    if(!words.every(word=>terms.includes(word)))return []
    const name=section==='Shape'&&layer.kind==='line'?(fr?'Trait':'Line'):sectionTitles[section][fr?1:0]
    return [{name,section,tab:categories[section]}]
  })
}
