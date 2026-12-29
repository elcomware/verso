// The video monitor can lower the stage resolution independently of captions,
// text and overlays. This budget belongs to one monitor, never the project.
const levels = [216, 270, 315, 405, 540, 720, 900]
export function stageMonitorScale(w:number, h:number, width:number, density:number) {
  const pixels = Math.ceil((width > 0 ? width : Math.min(w,640)) * Math.max(1,density))
  // Keep the live stage above the 200px static-thumbnail raster path.
  return Math.min(1, 900/h, Math.max(216/h, pixels/w))
}

// Text-heavy flat previews keep at least 405 lines on larger monitors.
export function stagePlaybackBudget(minTier=0) {
  let tier=4, late=0, spare=0, last=0
  return {
    scale(height:number, monitor:number, playing:boolean) {
      if (!playing) {
        last=late=spare=0
        return monitor
      }
      return Math.min(monitor,levels[tier]/height)
    },
    // Measure actual work and missed presentation slots. GPU draw calls can
    // return well before the browser presents the result. Ignore long pauses.
    sample(start:number,end:number,fps:number,renderHeight:number) {
      const ms=1000/fps, gap=last ? start-last : 0
      last=start
      const overloaded=end-start>ms*.93 || (gap>ms*1.6 && gap<1000)
      late=overloaded ? late+1 : Math.max(0,late-1)
      spare=!overloaded && end-start<ms*.55 && gap<ms*1.28 ? spare+1 : 0
      if(late>=3) {
        // Skip levels which would still be above the size of a small player.
        while(tier>minTier && levels[tier]>=renderHeight) tier--
        late=spare=0
      } else if(spare>=48 && tier<levels.length-1 && renderHeight>=levels[tier]){
        tier++
        late=spare=0
      }
    },
  }
}
