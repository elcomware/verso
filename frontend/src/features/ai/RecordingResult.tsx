import {useEffect,useState} from 'react'
import {decodeTrack} from '../video/motionAudio'
import {envelopePath,envelopePoints,signalEnvelope} from '../video/timelineWave'
import type {Creation} from '../media/recordingLibrary'

const count=160
export function RecordingResult({item,fr}:{item:Creation;fr:boolean}){
  const [url,setUrl]=useState(''),[time,setTime]=useState(0)
  const [signal,setSignal]=useState<{path:string;energy:string;duration:number}|null>()
  useEffect(()=>{
    let live=true
    const source=URL.createObjectURL(item.file)
    setUrl(source);setTime(0);setSignal(undefined)
    void decodeTrack(item.file).then(buffer=>{
      if(!live)return
      const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i))
      const envelope=signalEnvelope(channels,0,buffer.length,count,()=>1)
      setSignal({path:envelopePath(envelope.peak),energy:envelopePoints(envelope.rms,Math.max(.01,...envelope.peak)),duration:buffer.duration})
    }).catch(()=>{if(live)setSignal(null)})
    return()=>{live=false;URL.revokeObjectURL(source)}
  },[item.file])
  const progress=signal?Math.max(0,Math.min(count,time/signal.duration*count)):0
  return url?<div className="gen-recording-result">
    {signal?<svg className="gen-result-wave" data-recording-waveform="decoded" viewBox={`0 0 ${count} 36`} preserveAspectRatio="none"
      role="img" aria-label={fr?'Forme d’onde audio décodée':'Decoded audio waveform'}>
      <line x1="0" y1="18" x2={count} y2="18" stroke="currentColor" strokeOpacity=".2" strokeWidth=".2"/>
      <path d={signal.path} fill="currentColor" fillOpacity=".25"/>
      <polygon points={signal.energy} fill="currentColor" fillOpacity=".8"/>
      <line x1={progress} x2={progress} y1="0" y2="36" stroke="var(--gen-active)" strokeWidth=".45"/>
    </svg>:signal===null?<small>{fr?'Forme d’onde indisponible ; lecture toujours possible.':'Waveform unavailable; playback is still available.'}</small>:<small role="status">{fr?'Analyse audio…':'Analysing audio…'}</small>}
    <audio src={url} controls preload="metadata" onTimeUpdate={e=>setTime(e.currentTarget.currentTime)} onSeeked={e=>setTime(e.currentTarget.currentTime)}/>
  </div>:null
}
