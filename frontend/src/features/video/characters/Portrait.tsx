import { memo, useEffect, useRef } from 'react'
import { drawPerson } from '../guide/castArt'
import { humanPose } from '../stage3d/human'
import { livePreview } from '../guide/livePreview'
import { wear } from './wardrobe'
import type { Character } from './parts'

type Props={person:Character;tile?:boolean;blank?:boolean;three?:boolean;motion?:boolean;close?:boolean}
export const Portrait=memo(function Portrait({person,tile,blank,three,motion,close}:Props){
  const ref=useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    const c=ref.current!
    const ctx=c.getContext('2d')!
    const stage=wear({setting:'studio',camera:close?'pip':'pair',palette:'day',noriModel:'hidden',pip:motion?'wave':'idle',pipMood:'calm'},'pip',person)
    if(person.look.edition){
      stage.camera=close||tile?'pip':'wide'
      stage.move='still';stage.speaker='none';stage.pip=motion?'point':'idle'
    }
    let active=true
    const [w,h]=tile?[206,168]:[560,730]
    function flat(time:number){
      const pose=humanPose(stage,'pip',time,6)
      ctx.save()
      ctx.clearRect(0,0,c.width,c.height)
      ctx.lineJoin='round'
      ctx.lineCap='round'
      const zoom=tile||close
      const scale=zoom?Math.min(c.width/142,c.height/119):Math.min(c.width/175,c.height/330)
      ctx.translate(c.width/2,zoom ? c.height*(tile?.53:.44)+pose.head.p[1]*100*scale:c.height*.923)
      ctx.scale(scale,scale)
      drawPerson(ctx,stage,'pip',pose,blank)
      ctx.restore()
    }
    const stop=livePreview(!!motion,w,h,async(elapsed,scale)=>{
      if(!active)return false
      const time=motion?elapsed%6:.15
      const width=Math.round(w*scale),height=Math.round(h*scale)
      if(c.width!==width||c.height!==height){c.width=width;c.height=height}
      if(person.look.edition){
        const {renderPremium}=await import('../premium/render')
        if(!active)return false
        await renderPremium(ctx,c.width,c.height,stage,time,6,true)
      }else if(three&&!tile&&!blank){
        const {renderStage}=await import('../stage3d')
        if(!active)return false
        renderStage(ctx,c.width,c.height,stage,time,6)
      }else flat(time)
    },()=>{if(active)flat(.15)})
    return ()=>{active=false;stop()}
  },[person,tile,blank,three,motion,close])
  return <canvas ref={ref} aria-hidden="true"/>
})
