import type {Layer} from '../layers/layers.ts'
import type {Page,Project} from '../projects/model.ts'
import type {ObjectMotion} from '../animation/objectMotion.ts'
import {motionIssues} from '../animation/fitMotion.ts'
import { getMotionAccess } from '../animation/motionAccess.ts'

// Exact first supported generated storyboard recipe. This is intentionally
// narrow: native editable text and existing geometry, no imported media,
// voice synthesis, flattened frames, remote models or generated asset claims.
export const whiteboardAccess=['video.doodle','motion.enabled','motion.effect.draw_trace','motion.writing.word_by_word','motion.fill.instant_pop','motion.hand','motion.tool.marker','motion.side.right','motion.tone.medium','motion.sleeve.standard'] as const
export const canPrepareWhiteboard=(enabled:(key:string)=>boolean)=>whiteboardAccess.every(enabled)
export function drawingMotion(layer:Layer,page:Page):ObjectMotion|undefined{
  const ms=Math.round(page.duration*1000),hasBody=!!page.layers?.some(l=>l.id==='detail'&&l.kind==='text')
  const heading=Math.floor(ms*35/100)
  if(layer.kind==='box'&&layer.id==='rule')return {interactionType:'draw_trace',startTime:0,drawDuration:200,fillMode:'instant_pop'}
  if(layer.kind!=='text'||!['headline','detail'].includes(layer.id))return
  const start=layer.id==='headline'?300:300+heading+360
  const duration=layer.id==='headline'?(hasBody?heading:ms-1100):ms-start-800
  return {interactionType:'draw_trace',startTime:start,drawDuration:duration,writeMode:'word_by_word',presenterEnabled:true,handAssetId:'marker'}
}
export function prepareWhiteboard(project:Project):Project{
  if(project.contentType!=='video'||!project.videoProject)throw Error('A video storyboard is required.')
  const result:Project={...project,creativeMode:'whiteboard',pages:project.pages.map(page=>({
    ...page,timing:{...page.timing!,effect:'None'},layers:page.layers?.map(layer=>{
      const motion=drawingMotion(layer,page)
      return motion?{...layer,motion}:layer
    })
  }))}
  if(motionIssues(result).length||result.pages.some(pg=>!pg.layers?.some(l=>l.id==='headline'&&l.motion)||
    pg.layers.some(l=>getMotionAccess(l).some(rule=>!(whiteboardAccess as readonly string[]).includes(rule)))))
    throw Error(project.locale==='fr'?'Le tracé dépasse la durée ou les capacités prises en charge.':'The drawing exceeds the supported scene timing or capabilities.')
  return result
}
