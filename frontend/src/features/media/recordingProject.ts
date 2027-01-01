import {describeClip} from '../video/clipIdentity'
import { blankPage, createProject, id, type Format, type Locale, type Page } from '../projects/model'
import type { Brand } from '../brand/brand'
import { defaults, tenths } from '../animation/timing'
import { localVideo, releaseVideo } from '../video/clipPreview'
import { clipKey, saveClip } from '../video/motion'
import { importTrack } from '../video/motionAudio'
import { labelFor, type Creation } from './recordingLibrary'

export function outputFormat(c:Creation):Format {
  if(c.engine.id==='local.texture'||c.engine.id==='local.motion'){
    const shape=JSON.parse(c.prompt).shape
    if(shape==='1:1')return 'square'
    if(shape==='9:16')return 'story'
    if(shape==='16:9')return 'landscape'
  }
  return 'portrait'
}
export function credited(page:Page,credit:string){
  if(!credit)return page
  const add=(copy:Page['en'])=>({...copy,caption:[copy.caption,credit].filter(Boolean).join('\n\n')})
  return {...page,en:add(page.en),fr:add(page.fr)}
}
export async function newMovie(c:Creation,locale:Locale,brand?:Brand){
  const doc={...createProject(brand),locale,name:labelFor(c,locale==='fr').slice(0,64),format:outputFormat(c)}
  const page=credited(blankPage(brand),c.credit)
  if(c.engine.kind==='video'){
    const el=await localVideo(c.file,locale)
    try{
      if(el.duration<1||el.duration>86400)throw Error(locale==='fr'?'Durée de vidéo incompatible.':'Unsupported clip length.')
      const scale=Math.min(1,1280/Math.max(el.videoWidth,el.videoHeight))
      const cv=document.createElement('canvas')
      cv.width=Math.round(el.videoWidth*scale)
      cv.height=Math.round(el.videoHeight*scale)
      cv.getContext('2d')!.drawImage(el,0,0,cv.width,cv.height)
      page.picture=cv.toDataURL('image/jpeg',.86)
      page.shade=0
      page.duration=Math.min(15,tenths(el.duration))
      const asset=id()
      page.timing={...defaults,effect:'None',source:await describeClip(c.file,asset,el.duration)}
      await saveClip(clipKey(doc.id,asset),c.file,true)
    }finally{releaseVideo(el)}
  }else{
    const track=await importTrack(doc.id,c.file,c.engine.kind==='voice'?'voice':'soundtrack')
    page.duration=Math.max(1,Math.min(15,Math.ceil(track.buffer.duration)))
  }
  return {...doc,pages:[page]}
}
