import {speechStrength,type Stage} from './validateStage.ts'
import {bound,smooth} from './geometry.ts'
type Actor='pip'|'nori'
export type Articulation={jaw:number;round:number;wide:number;teeth:number;seal:number}

// Shared acoustic pose decoder for the illustrated presenter and physical 3D
// rigs. Inputs are measured mouth-shape estimates, not recognised phonemes.
// The scene clock, adjacent samples and explicit contacts drive the same
// deterministic pose on playback, seek and export for the selected speaker.
export function recordedArticulation(stage:Stage,id:Actor,t:number,duration:number,jawInput:number,roundInput:number):Articulation|undefined {
 const from=stage.talkFrom??0,end=stage.talkUntil??duration
 const track=stage.speechArticulation
 if(!track||end<=from||t<from||t>=end||(stage.speaker!==id&&stage.speaker!=='both'))return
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
  const jaw=bound(jawInput*(.84+.26*open/mass-.43*s-.26*e)+.12*s)*(1-.61*closed/mass)
  return {jaw,round:bound(.59*o+.35*roundInput)*(1-seal),
    wide:bound(.85*e+.42*s+.15*jaw)*(1-seal),teeth:bound(.39*jaw+.48*e+.79*s)*(1-seal),seal}
}
export function sceneRounding(stage:Stage,t:number,duration:number){
 const from=stage.talkFrom??0,end=stage.talkUntil??duration,track=stage.speechShape
 if(!track||end<=from||t<from||t>=end)return 0
 const x=bound((t-from)/(end-from))*(track.length-1),i=Math.floor(x)
 return (parseInt(track[i],16)*(1-x+i)+parseInt(track[Math.ceil(x)],16)*(x-i))/15
}
export function physicalArticulation(stage:Stage,id:Actor,t:number,duration:number,jaw:number) {
 const a=recordedArticulation(stage,id,t,duration,jaw,sceneRounding(stage,t,duration))
 if(!a)return
 const strength=speechStrength(stage)
 return {jaw:a.jaw*strength,round:a.round*strength,wide:a.wide*strength,teeth:a.teeth*strength,seal:a.seal*strength}
}
