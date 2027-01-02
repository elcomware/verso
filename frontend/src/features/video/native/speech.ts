import {speechStrength,type Stage} from '../stage3d/validateStage.ts'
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
  const strength=speechStrength(stage)
  const mouth=(jaw:number,round:number,wide:number,teeth:number,seal:number)=>({
    ...base,jaw:jaw*strength,round:round*strength,wide:wide*strength,teeth:teeth*strength,seal:seal*strength})
  if(!active||t<from||t>=end||!track){
    return mouth(p.jaw,p.round,p.jaw*(1-p.round)*.5,.52*p.jaw,0)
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
  // Coarticulation can average a single closure between vowels almost
  // completely away. Give each explicit contact a 40 ms hold with a
  // slight lead and a smooth approach/release, independent of frame rate.
  // Silence still uses the wider average, so a quiet bin can't force a pop.
  const centre=t-from+.012
  const first=Math.max(0,Math.ceil((centre-.12)*step))
  const last=Math.min(track.length-1,Math.floor((centre+.12)*step))
  let seal=smooth((closed/mass-.12)/.58)
  for(let i=first;step>0&&i<=last;i++){
    if(track[i]==='1'){
      const distance=Math.abs(i/step-centre)
      seal=Math.max(seal,1-smooth((distance-.020)/.100))
    }
  }
  const s=hiss/mass,e=wide/mass,o=round/mass
  // The heavier jaw responds to the phrase, while the lips can touch
  // briefly without the chin jumping all the way back to rest.
  const jaw=bound(p.jaw*(.84+.26*open/mass-.43*s-.26*e)+.12*s)*(1-.61*closed/mass)
  return mouth(jaw,bound(.59*o+.35*p.round)*(1-seal),
    bound(.85*e+.42*s+.15*jaw)*(1-seal),bound(.39*jaw+.48*e+.79*s)*(1-seal),seal)
}
