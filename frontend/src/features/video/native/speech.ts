import type {Stage} from '../stage3d/validateStage.ts'
import type {Pose} from '../premium/motion.ts'
import {bound,smooth} from '../stage3d/geometry.ts'

// The decoder blends neighbouring mouth poses on the scene clock. Random
// seeking, dragging a clip and rendering offline all sample the same gesture.
export function delivery(stage:Stage,t:number,duration:number,p:Pose){
  const from=stage.talkFrom??0,end=stage.talkUntil??duration
  const active=stage.speaker==='pip'||stage.speaker==='both'
  const track=stage.speechArticulation
  const mood=stage.pipMood
  const warmth=mood==='concerned'?0:mood==='happy'?.94:mood==='calm'?.13:.37
  const asymmetry=.16*Math.sin(t*2.22)+.07*Math.sin(t*4.2+.1)
  const emphasis=active?smooth(p.beat*1.4):0
  const smile=bound(warmth+.13*emphasis+.08*Math.sin(t*2.31))
  const base={emphasis,smile,asymmetry}
  if(!active||t<from||t>=end||!track){
    return {...base,jaw:p.jaw,round:p.round,wide:p.jaw*(1-p.round)*.5,teeth:.52*p.jaw,seal:0}
  }
  const step=(track.length-1)/Math.max(end-from,.001)
  // Lips prepare for a sound while the jaw is still finishing the last.
  let mass=0,closed=0,round=0,wide=0,hiss=0,open=0
  for(let k=-2;k<=2;k++){
    const q=(t-from+.028+k*.03125)*step
    const left=Math.floor(q),frac=q-left
    for(let j=0;j<=1;j++){
      const w=(3-Math.abs(k))*(j?frac:1-frac)
      mass+=w
      switch(track[left+j]??'0'){
        case '0':case '1':closed+=w;break
        case '2':hiss+=w;break
        case '3':round+=w;break
        case '4':wide+=w;break
        case '5':open+=w;break
      }
    }
  }
  const seal=smooth((closed/mass-.12)/.58)
  const s=hiss/mass,e=wide/mass,o=round/mass
  const jaw=bound(p.jaw*(.84+.26*open/mass-.43*s-.26*e)+.12*s)
  return {...base,seal,jaw,round:bound(.59*o+.35*p.round)*(1-seal),
    wide:bound(.85*e+.42*s+.15*jaw)*(1-seal),teeth:bound(.39*jaw+.48*e+.79*s)*(1-seal)}
}
