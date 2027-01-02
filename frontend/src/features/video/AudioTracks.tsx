import { memo, useEffect, useMemo, useRef, type ReactNode } from 'react'
import { AudioLines, Captions, Mic, Music2, Plus, Trash2, Volume2, VolumeX } from 'lucide-react'
import { audioKind, audibleLevel, slotLabel, trackSegment, type AudioKind, type Slot } from './audioMix'
import type { Soundtrack } from './motionAudio'
import { envelopePath, envelopePoints, signalEnvelope, sourceOverhang } from './timelineWave'

const icons = { soundtrack: Music2, voice: Mic, effects: AudioLines }
export const kinds = Object.keys(icons) as AudioKind[]
type Tracks = {
  fr: boolean
  active: Slot[]
  selected: Slot
  tracks: Partial<Record<Slot, Soundtrack>>
  edit: (key: Slot) => void
  add: () => void
  busy: boolean
  full: boolean
}
export function AudioIcon({slot}:{slot:Slot}) {
  const Icon = icons[audioKind(slot)]
  return <Icon aria-hidden/>
}

export function TrackNames({fr,active,selected,tracks,edit,add,busy,full,mute,show,editCaptions}: Tracks & {
  editCaptions?:()=>void
  show:boolean
  mute:(key:Slot)=>void
}) {
  const label=fr?'Ajouter un son':'Add audio'
  return <div className="pm-names">
    <button data-access="audio.add" type="button" className="pm-add-audio" aria-label={label}
      disabled={busy||full} onClick={add}><Plus aria-hidden/>{label}</button>
    {editCaptions&&<button className="pm-caption-name" type="button" aria-label={fr?'Modifier la piste de sous-titres':'Edit caption track'} onClick={editCaptions}><Captions aria-hidden/>{fr?'Sous-titres':'Captions'}</button>}
    <b className="pm-scenes-name">{fr?'Scènes':'Scenes'}</b>
    {active.map(key=>{
      const track=tracks[key], name=slotLabel(key,fr)
      const num=key.split('-')[1]
      const shortName=audioKind(key)==='effects'?(fr?'Effets':'SFX')+(num?' '+num:''):name
      const file=track?.file.name??(fr?'Source indisponible':'Source unavailable')
      const status=track?.muted?(fr?'Muet':'Muted'):track?Math.round(track.gain*100)+'%':''
      const identity=[name,file,status].filter(Boolean).join(' · ')
      const toggle=(track?.muted?(fr?'Réactiver':'Unmute'):(fr?'Couper':'Mute'))+' · '+name
      return <div key={key} data-slot={key} data-kind={audioKind(key)} className="pm-lane-name">
        <button type="button" title={identity} aria-label={(fr?'Modifier':'Edit')+' · '+name} aria-description={[file,status].filter(Boolean).join(' · ')}
          aria-pressed={show&&selected===key} data-access={'audio.'+audioKind(key)} onClick={()=>edit(key)}>
          <AudioIcon slot={key}/><span className="pm-lane-identity"><b>{shortName}</b></span>
        </button>
        {track&&<button type="button" aria-label={toggle} title={toggle} disabled={busy} data-access="audio.mute"
          aria-pressed={track.muted} onClick={()=>mute(key)}>
          {track.muted?<VolumeX/>:<Volume2/>}
        </button>}
      </div>
    })}
    {!active.length&&<b>Audio</b>}
  </div>
}

// Keep the waveform aligned with the editable clip, including trims and fades.
// Reading samples on every playhead tick would block playback on longer films.
export const Wave = memo(function Wave({track,duration}:{track:Soundtrack;duration:number}) {
  const {buffer,start,trimStart,trimEnd,fadeIn,fadeOut,gainCurve}=track
  const wave=useMemo(()=>{
    const cut=trackSegment(track,duration)
    if(!cut)return null
    const span=cut.end-cut.at
    const channels=Array.from({length:buffer.numberOfChannels},(_,c)=>buffer.getChannelData(c))
    const samples=signalEnvelope(channels,cut.source*buffer.sampleRate,span*buffer.sampleRate,800,
      fraction=>audibleLevel(cut,cut.at+fraction*span))
    const path=envelopePath(samples.peak), energy=envelopePoints(samples.rms,Math.max(.01,...samples.peak))
    return {path,energy,left:100*cut.at/duration+'%',width:100*span/duration+'%'}
  },[buffer,start,trimStart,trimEnd,fadeIn,fadeOut,gainCurve,duration])
  if(!wave)return null
  return <svg aria-hidden viewBox="0 0 800 36" preserveAspectRatio="none"
    style={{left:wave.left,width:wave.width,opacity:track.muted||!track.gain?0.22:0.95}}>
    <line x1="0" y1="18" x2="800" y2="18" stroke="currentColor" strokeWidth="1" strokeOpacity=".28" vectorEffect="non-scaling-stroke"/>
    <path d={wave.path} fill="currentColor" fillOpacity=".43"/>
    <polygon data-wave="rms" points={wave.energy} fill="currentColor" fillOpacity=".9"/>
  </svg>
})

export function TrackLanes({active,tracks,selected,duration,fr,add,busy,show,point,handles}: Tracks & {
  point:(slot:Slot,at?:number)=>void;handles:ReactNode
  duration:number;show:boolean
}) {
  const current=useRef<HTMLButtonElement>(null)
  useEffect(()=>{
    const lane=current.current, view=lane?.closest('.pm-scroll')
    if(!show||!lane||!view)return
    // Keep the user's horizontal zoom position when revealing a lower track.
    const box=view.getBoundingClientRect(), row=lane.getBoundingClientRect()
    const top=view.querySelector('.pm-line')?.getBoundingClientRect().bottom??box.top
    const bottom=box.top+view.clientHeight
    if(row.top<top)view.scrollTop+=row.top-top-3
    else if(row.bottom>bottom)view.scrollTop+=row.bottom-bottom+3
  },[show,selected,active.length])
  if(!active.length)return <button type="button" className="pm-empty-audio" disabled={busy} data-access="audio.add" onClick={add}>
    <AudioLines aria-hidden/>{busy?(fr?'Chargement…':'Loading…'):(fr?'Musique, voix off ou effets sonores':'Music, voiceover or sound effects')}
  </button>
  return <>{active.map(key=>{
    const track=tracks[key], name=slotLabel(key,fr)
    const file=track?.file.name??(fr?'Source indisponible':'Source unavailable')
    const occupied=track?trackSegment(track,duration):undefined
    const status=track?.muted?(fr?'Muet':'Muted'):track?Math.round(track.gain*100)+'%':''
    const beyond=track?sourceOverhang(track.start,track.buffer.duration,track.trimStart,track.trimEnd,duration):0
    const more=beyond<=.0001?'':beyond<.01?(fr?'<0,01':'<0.01'):new Intl.NumberFormat(fr?'fr':'en',{maximumFractionDigits:2}).format(beyond)
    const continuation=more?(fr?`Se poursuit hors du film · +${more} s`:`Continues beyond film · +${more} s`):''
    return <button key={key} type="button" className="pm-sound" data-overhang={more?'true':undefined} data-slot={key} data-kind={audioKind(key)}
      ref={selected===key?current:undefined} title={[name,file,status,continuation].filter(Boolean).join(' · ')}
      aria-label={[name,file].join(' · ')} aria-description={[status,continuation].filter(Boolean).join(' · ')||undefined}
      aria-pressed={show&&selected===key} data-access={'audio.'+audioKind(key)} onClick={e=>{
        const r=e.currentTarget.getBoundingClientRect()
        point(key,e.detail?duration*(e.clientX-r.x)/r.width:undefined)
      }}>
      {occupied?<span className="pm-audio-clip" style={{left:100*occupied.at/duration+'%',width:100*(occupied.end-occupied.at)/duration+'%'}}
        data-start={occupied.at} data-end={occupied.end}><span className="pm-audio-clip-name" aria-hidden>{file}</span></span>:<span className="pm-audio-missing">{track?(fr?'Hors du film':'Outside film'):(fr?'Source indisponible':'Source unavailable')}</span>}
      {track&&<Wave track={track} duration={duration}/>}
      {more&&<small className="pm-audio-overhang" aria-hidden title={continuation}>+{more} s ›</small>}
      {show&&key===selected&&handles}
    </button>
  })}</>
}

export function ProjectTracks({fr,active,selected,tracks,edit,add,busy,full,remove}:Tracks & {remove:(key:Slot)=>void}) {
  const current=useRef<HTMLButtonElement>(null)
  useEffect(()=>{
    const button=current.current, list=button?.parentElement?.parentElement
    if(!list||!button)return
    const row=button.getBoundingClientRect(), box=list.getBoundingClientRect()
    if(row.top<box.top)list.scrollTop+=row.top-box.top
    if(row.bottom>box.bottom)list.scrollTop+=row.bottom-box.bottom
  },[selected,active.length])
  return <div className="pm-project-audio">
    <div className="pm-audio-heading">
      <b>{fr?'Pistes audio':'Audio tracks'} · {active.length}</b>
      <button type="button" className="pm-add-track" data-access="audio.add" onClick={add} disabled={busy||full}
        title={fr?'Ajouter un son':'Add audio'} aria-label={fr?'Ajouter un son':'Add audio'}><Plus aria-hidden/></button>
    </div>
    {full&&<small>{fr?'Les 12 pistes sont utilisées.':'All 12 tracks are in use.'}</small>}
    <div className="pm-audio-list" role="group" aria-label={fr?'Piste à modifier':'Track to edit'}>
      {active.map(key=>{
        const track=tracks[key], name=slotLabel(key,fr)
        const del=(fr?'Retirer la piste':'Remove track')+' · '+name
        return <div className="pm-track-row" data-kind={audioKind(key)} key={key}>
          <button type="button" ref={key===selected?current:undefined} aria-label={(fr?'Modifier ':'Edit ')+name}
            title={track?.file.name} aria-pressed={selected===key} data-access={'audio.'+audioKind(key)} onClick={()=>edit(key)}>
            <AudioIcon slot={key}/><span><b>{name}</b><small>{track?.file.name??(fr?'Source indisponible':'Source unavailable')}</small></span>
            {track&&(track.muted?<VolumeX/>:<small>{Math.round(track.gain*100)}%</small>)}
          </button>
          <button type="button" title={del} aria-label={del} disabled={busy} data-access="audio.remove" onClick={()=>remove(key)}><Trash2/></button>
        </div>
      })}
    </div>
  </div>
}
