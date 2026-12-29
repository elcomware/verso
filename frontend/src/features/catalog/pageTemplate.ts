import { formatInfo, layoutFormat, type Format } from '../projects/formats.ts'
import type { Page, Project, ProjectContentType } from '../projects/model.ts'

export function pageTemplateKind(project:Project, motion:boolean, video:boolean): ProjectContentType {
  if(video&&(motion||project.videoProject||project.contentType==='video'||project.pages.some(p=>p.timing?.source)))return 'video'
  if(project.contentType&&project.contentType!=='video')return project.contentType
  return project.pages.length>1?'carousel':'poster'
}

// Cast and diagram settings are scene content. Keep the receiving slot's
// frame rate, transition and duration so downstream clips and audio stay put.
// A recorded clip needs explicit removal before replacing its source.
export function pageTemplateTiming(current:Page,template:Page){
  const t=template.timing
  if(!t?.stage&&!t?.wheel)return current.timing
  if(current.timing?.source)return null
  const timing={...t,fps:current.timing?.fps??t.fps}
  if(current.timing?.dissolve!==undefined)timing.dissolve=current.timing.dissolve
  else delete timing.dissolve
  return timing
}

// Fit the authored composition as a whole, including centred text and
// portrait/landscape scenes. The renderer uses 1080 logical units across.
export function fitPageTemplate(page:Page, source:Format, format:Format, seconds:number):Page {
  const [sw,sh]=formatInfo(source), [w,h]=formatInfo(format)
  const ratio=w*sh/(h*sw)
  const sx=Math.min(1,1/ratio),sy=Math.min(1,ratio)
  const typeScale=(size:Format,title:boolean)=>{
    const [width,height]=formatInfo(size)
    return title&&layoutFormat(size)==='cover' ? .36 : Math.min(1,1.08*height/width)
  }
  // Video scene audio, captions and downstream cuts are absolute. Adapt
  // the incoming motion to the existing duration, never the other way round.
  const time=seconds/page.duration
  if(!page.layers||sx===1&&sy===1&&time===1)return page
  return {...page,layers:page.layers.map(l=>{
    const next={...l}
    if(sx!==1||sy!==1){
      if(l.x!==undefined)next.x=(1-sx)/2+l.x*sx
      if(l.y!==undefined)next.y=(1-sy)/2+l.y*sy
      if(l.w!==undefined)next.w=Math.max(.01,l.w*sx)
      if(l.h!==undefined)next.h=Math.max(.001,l.h*sy)
      if(l.size!==undefined){
        const title=l.field==='title'
        next.size=Math.max(8,Math.min(400,l.size*sx*typeScale(source,title)/typeScale(format,title)))
      }
      if(l.tracking!==undefined)next.tracking=l.tracking*sx
    }
    if(l.entrance&&time!==1){
      if(l.entranceDelay!==undefined)next.entranceDelay=Math.min(60000,Math.round(l.entranceDelay*time))
      if(l.entranceDuration!==undefined)next.entranceDuration=Math.min(10000,Math.max(50,Math.round(l.entranceDuration*time)))
    }
    if(l.motion&&time!==1){
      const motion={...l.motion}
      for(const key of ['startTime','drawDuration','fillDuration','fillDelay','pauseAfter','exitStart','exitDuration'] as const){
        const value=l.motion[key]
        if(value!==undefined)motion[key]=Math.max(key==='drawDuration'||key==='exitDuration'?50:0,Math.round(value*time))
      }
      next.motion=motion
    }
    return next
  })}
}
