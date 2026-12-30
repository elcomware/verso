import { wheelFilm, wheelSceneCount } from '../video/wheel/film'
import { characterStudio, characterStudioName } from './characterStudio'
import { firstLine } from '../video/films/firstLine'
import { beam } from '../video/films/beam'
import type { Locale } from '../projects/model'
import type { CollectionName } from './access'
import { carousels, carouselKeys, type CarouselKey } from './collections'
import { flow, approach, type Step } from './flow'
import { doodleStarter, moonFilm } from './explainers'
import enCaptions from '../../../../assets/builtin/videos/moon/en.srt?raw'

// Both the new-project gallery and the in-editor picker use the same
// authored scenes. A page replacement never imports whole-project audio.
export type Key=CarouselKey|'characters'|'wheel'|'firstline'|'beam'|'moon'|'doodle'|'infographic'|'diagram'|'video'
export type Kind='all'|'carousel'|'poster'|'infographic'|'diagram'|'video'|'article'|'book'
export type Template={key:Key;kind:Kind;name:[string,string];pages:number;pack?:CollectionName;preview?:boolean}
export const libraryTemplates:Template[]=[
  ...carouselKeys.map((key):Template=>{
    const {name,pack,pages,preview}=carousels[key]
    return {key,kind:'carousel',name:[name,name],pages,pack,preview}
  }),
  {key:'infographic',kind:'infographic',name:['Step by step','Étape par étape'],pages:1},
  {key:'diagram',kind:'diagram',name:['Process map','Schéma du processus'],pages:1,pack:'Process Studio'},
  {key:'doodle',kind:'video',name:['Doodle animation','Animation dessinée'],pages:1},
  {key:'characters',kind:'video',name:characterStudioName,pages:9},
  {key:'wheel',kind:'video',name:['One Wheel, Six Questions','Une roue, six questions'],pages:wheelSceneCount},
  {key:'firstline',kind:'video',name:['From the First Line','Dès la première ligne'],pages:78},
  {key:'beam',kind:'video',name:['The Last Beam','Le dernier rayon'],pages:28},
  {key:'moon',kind:'video',name:['The Moon That Almost Missed Class','La Lune a failli rater la classe'],pages:12},
  {key:'video',kind:'video',name:['Draw a process','Dessiner le processus'],pages:1,pack:'Process Studio'},
]
const extra:Step[]=[
  {label:['Review','Évaluer'],note:['Check the results with the team.','Vérifiez les résultats avec l’équipe.'],symbol:87},
  {label:['Refine','Affiner'],note:['Use feedback to improve the next version.','Améliorez la prochaine version grâce aux retours.'],symbol:112}
]

export function templateSample(key:Exclude<Key,CarouselKey>,locale:Locale,count=3) {
  if(key==='characters')return characterStudio(locale)
  if(key==='wheel')return wheelFilm(locale)
  if(key==='firstline')return firstLine(locale)
  if(key==='beam')return beam(locale)
  if(key==='moon')return moonFilm(locale,enCaptions)
  if(key==='doodle')return doodleStarter(locale)
  return flow(key,locale,[...approach,...extra].slice(0,count))
}
