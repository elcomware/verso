import { stagePlaybackBudget } from '../stage3d/preview.ts'

// Dialog previews follow elapsed time, not the number of frames the device
// has drawn. Schedule another frame only after the last one has completed.
export function livePreview(playing:boolean,w:number,h:number,
  draw:(elapsed:number,scale:number)=>Promise<void|false>,failed:()=>void){
  const budget=stagePlaybackBudget(3)
  const longSide=Math.max(w,h)
  const monitor=Math.min(1,900/longSide)
  const start=performance.now()
  let request=0,active=true,previous=-1
  async function tick(){
    if(!active)return
    const now=performance.now(), elapsed=(now-start)/1000
    const index=Math.floor(elapsed*30)
    if(index===previous){request=requestAnimationFrame(tick);return}
    previous=index
    const scale=budget.scale(longSide,monitor,playing)
    try{
      const result=await draw(elapsed,scale)
      if(!active||!playing||result===false)return
      budget.sample(now,performance.now(),30,Math.round(longSide*scale))
      request=requestAnimationFrame(tick)
    }catch{if(active)failed()}
  }
  void tick()
  return ()=>{active=false;cancelAnimationFrame(request)}
}
