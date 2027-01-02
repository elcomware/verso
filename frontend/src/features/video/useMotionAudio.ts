import {validTrackEq,createEqNodes,type EqBand} from './parametricEq'
import { useState, useRef, useEffect, useCallback } from 'react'
import limiterModule from './masterLimiter.worklet.ts?worker&url'
import { createPeakMonitor, type PeakMonitor } from './previewMonitor'
import type {SpeechAudition} from './stage3d/voiceCurve'
import {recordingMonitorInputs,type RecordingMonitor} from './recordingSetup'
import { usePolicy } from '../../app/Policy'
import {localNamespace} from '../../adapters/platform'
import {measureMix,headroomGain} from './masterHeadroom'
import { cutAudio, joinAudio, moveAudio, splitAudio, trimAudio, processRecording, type RecordingTreatment } from './audioCuts'
import type { Page } from '../projects/model'
import { channelGain, balance, panAutomation, validPanCurve, type PanPoint, audioKind, slotLabel, slots, level, readMix, trackSegment, musicDuckEnvelope, duckGain, duckAutomation, gainAutomation, validGainCurve, type GainPoint, type Mix, type Slot, type Segment } from './audioMix'
import {
  clipSegments,
  clipSources,
  decodeClips,
  discardTrack,
  importTrack,
  loadTrack,
  saveMix,
  storedSlots,
  type Soundtrack,
  type AudioEdit,
  writeAudioEdit,
} from './motionAudio'

export function useMotionAudio(
  project: string,
  notify: (text: string) => void,
  pages: Page[],
  reload: number,
  sync?: import('../../app/types').EditorProps['audioSync'],
  masterGain = 1,
  musicDuckDb=0,
  masterLimiter=false,
  masterEq?:readonly EqBand[],
  masterLimiterMode?:'true-peak',
) {
  const rights = usePolicy()
  const currentRights=useRef(rights)
  currentRights.current=rights
  const history = useRef<{ changes: AudioEdit; slot: Slot }[]>([])
  const future = useRef<{ changes: AudioEdit; slot: Slot }[]>([])
  const writing = useRef(false)
  const [processing,setProcessing]=useState<RecordingTreatment>()
  const cancelTreatment=useRef(false)
  const [tracks, setTracks] = useState<Partial<Record<Slot, Soundtrack>>>({})
  const [slot, selectSlot] = useState<Slot>('soundtrack')
  const selectedProject=useRef(project)
  const sound = tracks[slot]
  const [busy, wait] = useState(true)
  const [problems, problem] = useState<Partial<Record<Slot, string>>>({})
  const context = useRef<AudioContext | null>(null)
  const readyLimiter=useRef<AudioContext|null>(null)
  const limiterNode=useRef<AudioWorkletNode|null>(null)
  const masterEqNodes=useRef<BiquadFilterNode[]>([])
  const [limiterStatus,setLimiterStatus]=useState<'off'|'loading'|'ready'|'unavailable'>('off')
  // A monitor-only bus. Never change persisted track gains or export mixes.
  const monitorBus = useRef<GainNode | null>(null)
  const clipOutput = useRef<GainNode | null>(null)
  const peakMonitors = useRef<{master?:PeakMonitor;clip?:PeakMonitor}>({})
  const readPreviewPeaks = useCallback(()=>{
    if(context.current?.state!=='running')return {}
    const read=(meter?:PeakMonitor)=>{
      try{return meter?.read()}catch{return undefined}
    }
    return {master:read(peakMonitors.current.master),clip:read(peakMonitors.current.clip)}
  },[])
  const monitorMuted = useRef(false)
  const [previewMuted, setPreviewMuted] = useState(false)
  function mutePreview(value: boolean) {
    monitorMuted.current = value
    if (monitorBus.current) monitorBus.current.gain.value = value ? 0 : masterGain
    setPreviewMuted(value)
  }
  useEffect(()=>{
    if(monitorBus.current)monitorBus.current.gain.value=monitorMuted.current?0:masterGain
  },[masterGain])
  const gains = useRef(new Map<Slot, GainNode[]>())
  // One music automation bus before master. Monitor/solo/audition only
  // contribute their actual eligible audible voice and music inputs.
  const duckGraph=useRef<{bus:GainNode;initial:number;offset:number;duration:number;excluded?:Slot;audition:boolean;curve?:Float32Array}|undefined>(undefined)
  const readDuckGain=(time:number)=>duckGain(duckGraph.current?.curve,time)
  const [solo,setSolo]=useState<Slot>()
  const [clipBus]=useState(()=>new Set<GainNode>())
  useEffect(()=>{if(solo&&!tracks[solo])setSolo(undefined)},[solo,tracks])
  const voices = useRef<AudioBufferSourceNode[]>([])
  const [buffers, setBuffers] = useState(new Map<string, AudioBuffer>())
  const [clipFailure, report] = useState('')
  const [decoding, loading] = useState(false)
  const assetList = JSON.stringify([...clipSources(pages)].sort())
  const revision = useRef(0)
  const mixEdits = useRef(new Map<Slot, symbol>())
  const pendingMix=useRef(0)
  const analysisState=useRef({project,pages,tracks,buffers,masterGain,musicDuckDb,masterLimiter,masterEq,busy,decoding,clipFailure,problems})
  analysisState.current={project,pages,tracks,buffers,masterGain,musicDuckDb,masterLimiter,masterEq,busy,decoding,clipFailure,problems}
  const analysisLive=useRef(true)
  useEffect(()=>{analysisLive.current=true;return ()=>{analysisLive.current=false}},[])
  async function fitHeadroom(signal:AbortSignal,fr:boolean) {
    if(masterLimiter)throw Error(fr?'Désactivez le limiteur pour mesurer les crêtes non limitées.':'Turn off the limiter to measure unprocessed peaks.')
    const initial=analysisState.current,scope=localNamespace()
    const fail=()=>Error(fr?'Le mixage a changé ou une source n’est pas disponible. Réessayez après vérification.':'The mix changed or a source is unavailable. Check it and try again.')
    const guard=()=>{
      signal.throwIfAborted()
      const now=analysisState.current,authority=currentRights.current
      if(!analysisLive.current||scope!==localNamespace()||now.project!==initial.project||now.pages!==initial.pages||now.tracks!==initial.tracks||
        now.buffers!==initial.buffers||now.masterGain!==initial.masterGain||now.musicDuckDb!==initial.musicDuckDb||now.masterLimiter!==initial.masterLimiter||now.masterEq!==initial.masterEq||now.busy||now.decoding||now.clipFailure||
        Object.values(now.problems).some(Boolean)||writing.current||pendingMix.current||!authority.can('projects.write')||
        !authority.enabled('video.audio')||!authority.enabled('audio.gain'))throw fail()
      if(now.pages.some(page=>page.timing?.source&&page.timing.clipGain)&&!authority.enabled('audio.clip'))throw fail()
      for(const key of slots){const track=now.tracks[key];if(track&&!track.muted&&track.gain&&
        (!track.approved||!authority.enabled('audio.'+audioKind(key))))throw fail()}
    }
    guard()
    const duration=initial.pages.reduce((sum,page)=>sum+page.duration,0)
    const segments=clipSegments(initial.pages,initial.buffers)
    for(const key of slots){
      const track=initial.tracks[key]
      if(!track||track.muted||!track.gain)continue
      const segment=trackSegment(track,duration)
      if(segment)segments.push({...segment,role:audioKind(key)})
    }
    if(!segments.length)throw fail()
    const measured=await measureMix(segments,duration,guard,initial.musicDuckDb,initial.masterEq)
    guard()
    const gain=headroomGain(Math.max(measured.peak,measured.truePeak),initial.masterGain)
    return {gain,old:initial.masterGain,peak:measured.peak,truePeak:measured.truePeak,
      loudness:measured.loudnessAtGain(gain)}
  }
  const silence = () => {
    for (const node of voices.current) {
      node.stop()
      node.disconnect()
    }
    voices.current = []
    gains.current.clear()
    duckGraph.current?.bus.disconnect()
    duckGraph.current=undefined
    clipBus.clear()
    peakMonitors.current.master?.dispose()
    peakMonitors.current.clip?.dispose()
    peakMonitors.current={}
    clipOutput.current?.disconnect()
    clipOutput.current=null
    for(const filter of masterEqNodes.current)filter.disconnect()
    masterEqNodes.current=[]
    monitorBus.current?.disconnect()
    monitorBus.current = null
    limiterNode.current?.disconnect()
    limiterNode.current=null
  }
  useEffect(() => {
    let live = true
    report('')
    setBuffers(new Map())
    const assets = new Map<string, number>(JSON.parse(assetList))
    loading(!!assets.size)
    if (assets.size) {
      void decodeClips(project, assets)
        .then((result) => {
          if (live) setBuffers(result)
        })
        .catch((err: Error) => {
          if (live) {
            report(err.message)
            notify(err.message)
          }
        })
        .finally(() => {
          if (live) loading(false)
        })
    }
    return () => {
      live = false
    }
  }, [project, assetList, reload])
  const warn = (e: unknown, target: Slot) => {
    const text = e instanceof Error ? e.message : 'Could not access the local soundtrack.'
    problem((prev) => ({ ...prev, [target]: text }))
    notify(text)
  }
  useEffect(() => {
    const version = ++revision.current
    if(selectedProject.current!==project){
      selectedProject.current=project
      selectSlot('soundtrack')
    }
    history.current = []; future.current = []
    cancelTreatment.current=true;setProcessing(undefined)
    setTracks({})
    problem({})
    wait(true)
    if(sync?.busy)return
    async function load() {
      const present = await storedSlots(project)
      if (version !== revision.current) return
      if (present.length) selectSlot(selected=>present.includes(selected)?selected:present[0])
      // Decode at most two files at once, even with every lane populated.
      for (let i = 0; i < present.length; i += 2) {
        if (version !== revision.current) return
        await Promise.all(present.slice(i, i + 2).map(async target => {
          try {
            const value = await loadTrack(project, target)
            if (version === revision.current) setTracks(prev => ({ ...prev, [target]: value }))
          } catch (e) {
            if (version === revision.current) warn(e, target)
          }
        }))
      }
    }
    void load().catch(e => {
      if (version === revision.current) warn(e, 'soundtrack')
    }).finally(() => {
      if (version === revision.current) wait(false)
    })
    return () => {
      revision.current++
      mixEdits.current.clear()
      silence()
      void context.current?.close().catch(() => {})
      context.current = null
    }
  }, [project, reload, sync?.revision, sync?.busy])
  // Prepare only when the saved option is enabled; no microphone or
  // playback is started. A suspended context resumes on explicit Play.
  // Fail closed on hosts without a worklet: never silently play a bypass.
  useEffect(()=>{
    if(!masterLimiter){setLimiterStatus('off');return}
    let live=true
    setLimiterStatus('loading')
    try{
      if(context.current&&context.current.sampleRate!==48000){silence();void context.current.close().catch(()=>{});context.current=null}
      const c=context.current??new AudioContext({sampleRate:48000})
      context.current=c
      if(!c.audioWorklet)throw Error('AudioWorklet unavailable')
      if(readyLimiter.current===c)setLimiterStatus('ready')
      else void c.audioWorklet.addModule(limiterModule).then(()=>{
        if(live&&context.current===c){readyLimiter.current=c;setLimiterStatus('ready')}
      }).catch(()=>{if(live)setLimiterStatus('unavailable')})
    }catch{setLimiterStatus('unavailable')}
    return ()=>{live=false}
  },[masterLimiter,project,reload,sync?.revision,sync?.busy])
  async function choose(file?: File, target: Slot = slot, start = 0) {
    if (busy || writing.current) return false
    writing.current = true
    const version = ++revision.current
    silence()
    wait(true)
    try {
      const next = file
        ? await importTrack(project, file, target, start)
        : await discardTrack(project, target).then(() => undefined)
      if (version === revision.current) {
        mixEdits.current.delete(target)
        setTracks(prev=>({...prev,[target]:next}))
        history.current = []; future.current = []
        selectSlot(target)
        problem((prev) => ({ ...prev, [target]: '' }))
        return true
      }
    } catch (e) {
      if (version === revision.current) {
        // An unsuccessful import leaves storage unchanged. It must not create
        // a phantom lane or block export of the remaining tracks.
        if (file) notify(e instanceof Error ? e.message : 'Could not load this track.')
        else warn(e, target)
      }
    } finally {
      writing.current = false
      if (version === revision.current) wait(false)
    }
    return false
  }
  // History holds file handles and controls only, never twelve decoded tracks.
  // A conflicting edit clears history. The original recordings also survive
  // a reload in My audio, independent of this in-session undo.
  async function editAudio(input: AudioEdit|((alive:()=>boolean)=>Promise<AudioEdit|undefined>), next: Slot, fr: boolean,
    originals: { slot: Slot; sound: Soundtrack }[] = [], direction: 'edit' | 'undo' | 'redo' = 'edit', authorized:()=>boolean=()=>true) {
    if (busy || decoding || writing.current) return false
    const version = ++revision.current
    const alive = () => version === revision.current
    silence()
    wait(true)
    writing.current = true
    try {
      const changes=typeof input==='function'?await input(alive):input
      if(!alive()||!changes?.size)return false
      const before:AudioEdit=new Map()
      for(const key of changes.keys()){
        const t=tracks[key]
        before.set(key,t?{file:t.file,mix:readMix(t,t.buffer.duration)}:undefined)
      }
      const result = await writeAudioEdit(project, tracks, changes, originals, ()=>alive()&&authorized())
      if (!alive()) return false
      for (const key of changes.keys()) mixEdits.current.delete(key)
      if (direction === 'undo') {
        history.current.pop()
        future.current.push({ changes: before, slot })
      } else {
        if (direction === 'redo') future.current.pop()
        else future.current = []
        history.current.push({ changes: before, slot })
        if (history.current.length > 12) history.current.shift()
      }
      selectSlot(next)
      setTracks(prev => ({ ...prev, ...result }))
      sync?.edited()
      return true
    } catch (error) {
      if (alive()) notify(fr ? 'Modification impossible. Vérifiez l’espace disponible et rouvrez le projet.'
        : error instanceof Error ? error.message : 'Unable to edit audio.')
      return false
    } finally {
      writing.current = false
      if (alive()) wait(false)
    }
  }
  function audioAccess(...keys: string[]) {
    return ['video.audio', 'audio.' + audioKind(slot), ...keys].every(key => rights.requireAccess(key))
  }
  const mixEffectAuthority=(target:Slot)=>()=>{
    const authority=currentRights.current
    return authority.can('projects.write')&&authority.enabled('video.audio')&&authority.enabled('audio.gain')&&authority.enabled('audio.'+audioKind(target))
  }
  // A versioned settings-only edit, retaining the same original File and
  // buffer. Unlike derived WAV treatment, bypass never replaces a recording.
  async function setPolarity(inverted:boolean,fr:boolean){
    if(!sound||busy||writing.current||!!sound.polarityInverted===inverted||!audioAccess('audio.gain')||!rights.can('projects.write'))return false
    const target=slot
    const mix=readMix({...sound,polarityInverted:inverted},sound.buffer.duration)
    return editAudio(new Map([[target,{file:sound.file,buffer:sound.buffer,mix}]]),target,fr,[],'edit',mixEffectAuthority(target))
  }
  const eqState=(eq:readonly EqBand[]|undefined)=>JSON.stringify(eq??[])
  async function setTrackEq(bands:readonly EqBand[]|undefined,fr:boolean){
    if(!sound||busy||writing.current||!audioAccess('audio.gain')||!rights.can('projects.write')||
      (bands!==undefined&&!validTrackEq(bands)))return false
    const target=slot
    const mix=readMix({...sound,eq:bands?.map(b=>({...b}))},sound.buffer.duration)
    if(eqState(sound.eq)===eqState(mix.eq))return false
    return editAudio(new Map([[target,{file:sound.file,buffer:sound.buffer,mix}]]),target,fr,[],'edit',mixEffectAuthority(target))
  }
  async function setGainCurve(points:readonly GainPoint[]|undefined,fr:boolean){
    if(!sound||busy||writing.current||!audioAccess('audio.gain')||!rights.can('projects.write')||
      (points!==undefined&&!validGainCurve(points,sound.buffer.duration)))return false
    const target=slot
    const mix=readMix({...sound,gainCurve:points?.map(p=>({...p}))},sound.buffer.duration)
    if(JSON.stringify(sound.gainCurve??[])===JSON.stringify(mix.gainCurve??[]))return false
    return editAudio(new Map([[target,{file:sound.file,buffer:sound.buffer,mix}]]),target,fr,[],'edit',mixEffectAuthority(target))
  }
  async function setPanCurve(points:readonly PanPoint[]|undefined,fr:boolean){
    if(!sound||busy||writing.current||!audioAccess('audio.gain')||!rights.can('projects.write')||
      (points!==undefined&&!validPanCurve(points,sound.buffer.duration)))return false
    const target=slot
    const mix=readMix({...sound,panCurve:points?.map(p=>({...p}))},sound.buffer.duration)
    if(JSON.stringify(sound.panCurve??[])===JSON.stringify(mix.panCurve??[]))return false
    return editAudio(new Map([[target,{file:sound.file,buffer:sound.buffer,mix}]]),target,fr,[],'edit',mixEffectAuthority(target))
  }
  function mixEffectChanges(edit:AudioEdit) {
    return [...edit].filter(([target,source])=>!!source?.mix.polarityInverted!==!!tracks[target]?.polarityInverted||
      eqState(source?.mix.eq)!==eqState(tracks[target]?.eq)||JSON.stringify(source?.mix.gainCurve??[])!==JSON.stringify(tracks[target]?.gainCurve??[])||JSON.stringify(source?.mix.panCurve??[])!==JSON.stringify(tracks[target]?.panCurve??[])).map(([target])=>target)
  }
  async function processTrack(kind:RecordingTreatment,fr:boolean,noiseRange?:readonly number[],eqBands?:readonly EqBand[],bakeTrack=false){
    if(!sound||busy||writing.current||!audioAccess('audio.replace','audio.save')||(bakeTrack&&!audioAccess('audio.gain')))return false
    cancelTreatment.current=false
    return editAudio(async alive=>{
      setProcessing(kind)
      try{
        const result=await processRecording(sound,kind,fr,()=>alive()&&!cancelTreatment.current,noiseRange,eqBands)
        if(!result){
          if(alive()&&!cancelTreatment.current)notify(fr?'Aucun traitement nécessaire.':'No processing needed.')
          return
        }
        const authority=currentRights.current
        if(!authority.enabled('video.audio')||!authority.enabled('audio.replace')||!authority.enabled('audio.save')||!authority.enabled('audio.'+audioKind(slot))||(bakeTrack&&!authority.enabled('audio.gain')))return
        return new Map([[slot,bakeTrack?{...result,mix:readMix({...result.mix,eq:undefined},sound.buffer.duration)}:result]])
      }finally{if(alive())setProcessing(undefined)}
    },slot,fr,[{slot,sound}],'edit',bakeTrack?mixEffectAuthority(slot):undefined)
  }
  async function splitAt(time: number, fr: boolean) {
    if (!sound || busy || !audioAccess('audio.split', 'audio.add')) return false
    const free = slots.filter(key => !tracks[key] && !problems[key])
    const next = free.find(key => audioKind(key) === audioKind(slot))
      ?? free.find(key => rights.enabled('audio.' + audioKind(key))) ?? free[0]
    if (!next) {
      notify(fr ? 'Les 12 pistes sont utilisées. Libérez une piste avant de scinder.'
        : 'All 12 tracks are in use. Join or remove a track to split this one.')
      return false
    }
    if (!audioAccess('audio.' + audioKind(next))) return false
    try {
      const [first, second] = splitAudio(sound, time, fr)
      const rendered = first.file !== sound.file || second.file !== sound.file
      if (rendered && !audioAccess('audio.save')) return false
      const ok = await editAudio(new Map([[slot, first], [next, second]]), next, fr,
        rendered ? [{ slot, sound }] : [])
      if (ok) notify((fr ? 'Seconde partie sur ' : 'Second part on ') + slotLabel(next, fr))
      return ok
    } catch (error) {
      if (error instanceof Error) notify(error.message)
      return false
    }
  }
  async function trimRange(from: number, to: number, fr: boolean) {
    if (!sound || busy) return false
    try {
      const trimmed = trimAudio(sound, from, to, fr)
      const permissions = [
        ...(trimmed.mix.start !== sound.start ? ['audio.start'] : []),
        ...(trimmed.mix.trimStart !== sound.trimStart ? ['audio.trimstart'] : []),
        ...(trimmed.mix.trimEnd !== sound.trimEnd ? ['audio.trimend'] : []),
      ]
      if (!permissions.length || !audioAccess(...permissions)) return false
      return await editAudio(new Map([[slot, trimmed]]), slot, fr)
    } catch (error) {
      if (error instanceof Error) notify(error.message)
      return false
    }
  }
  async function moveTo(start: number, fr: boolean) {
    if (!sound || busy || start === sound.start || !audioAccess('audio.start')) return false
    try {
      return await editAudio(new Map([[slot, moveAudio(sound, start, fr)]]), slot, fr)
    } catch (error) {
      if (error instanceof Error) notify(error.message)
      return false
    }
  }
  async function cutRange(from: number, to: number, fr: boolean) {
    if (!sound || busy || !audioAccess('audio.cut', 'audio.replace', 'audio.save')) return false
    try {
      const cut = cutAudio(sound, from, to, fr)
      return await editAudio(new Map([[slot, cut]]), slot, fr, [{ slot, sound }])
    } catch (error) {
      if (error instanceof Error) notify(error.message)
      return false
    }
  }
  async function joinWith(other: Slot | Soundtrack, fr: boolean) {
    if (!sound || busy || other === slot || !audioAccess('audio.join', 'audio.replace', 'audio.save')) return false
    const existing = typeof other === 'string'
    if (existing ? !audioAccess('audio.remove', 'audio.' + audioKind(other)) : !audioAccess('audio.import')) return false
    const second = existing ? tracks[other] : other
    if (!second) return false
    try {
      const changes: AudioEdit = new Map([[slot, joinAudio(sound, second, fr)]])
      if (existing) changes.set(other, undefined)
      return await editAudio(changes, slot, fr, [{ slot, sound }, { slot: existing ? other : slot, sound: second }])
    } catch (error) {
      if (error instanceof Error) notify(error.message)
      return false
    }
  }
  async function undoAudio(fr: boolean) {
    const last = history.current.at(-1)
    if (!last || !audioAccess(...Array.from(last.changes.keys(), key => 'audio.' + audioKind(key)))) return false
    const affected=mixEffectChanges(last.changes)
    if(affected.length&&(!rights.requireAccess('audio.gain')||!rights.can('projects.write')))return false
    return editAudio(last.changes, last.slot, fr, [], 'undo',()=>affected.every(target=>mixEffectAuthority(target)()))
  }
  async function redoAudio(fr: boolean) {
    const last = future.current.at(-1)
    if (!last || !audioAccess(...Array.from(last.changes.keys(), key => 'audio.' + audioKind(key)))) return false
    const affected=mixEffectChanges(last.changes)
    if(affected.length&&(!rights.requireAccess('audio.gain')||!rights.can('projects.write')))return false
    return editAudio(last.changes, last.slot, fr, [], 'redo',()=>affected.every(target=>mixEffectAuthority(target)()))
  }
  function mix(change: Partial<Mix>, target: Slot = slot) {
    const track = tracks[target]
    if (!track || busy || writing.current) return
    history.current = []; future.current = []
    const controls = readMix({ ...track, ...change }, track.buffer.duration)
    // A quick mute on another lane must not mask a failed save on this one.
    const version = Symbol()
    mixEdits.current.set(target, version)
    const latest = () => mixEdits.current.get(target) === version
    const set = (value?: Soundtrack) => setTracks(prev => ({ ...prev, [target]: value }))
    set({ ...track, ...controls })
    pendingMix.current++
    void saveMix(project, controls, target)
      .then(() => {
        if (latest()) {
          problem(prev => ({ ...prev, [target]: '' }))
          sync?.edited()
        }
      })
      .catch(async (e) => {
        if (!latest()) return
        warn(e, target)
        const old = await loadTrack(project, target).catch(() => undefined)
        if (latest()) set(old)
      }).finally(()=>{pendingMix.current--})
  }
  useEffect(() => {
    for(const node of clipBus)node.gain.value=solo?0:1
    for (const [slot, nodes] of gains.current) {
      const track = tracks[slot]
      nodes.forEach((node,ch)=>{node.gain.value = !track || track.muted || (solo&&solo!==slot) ? 0 : channelGain(track.gain,track.panCurve?undefined:track.pan,ch,track.polarityInverted)})
    }
    if(duckGraph.current)updateDuck()
  }, [tracks,solo,clipBus,musicDuckDb])
  function buildDuck(duration:number,excluded:Slot|undefined,audition:boolean) {
    if(!musicDuckDb||audition)return
    let segments:Segment[]=[]
    if(excluded!==undefined){
      segments=monitorInputs(0,excluded).flatMap(({cut,slot})=>slot?[{...cut,role:audioKind(slot)}]:[])
    }else {
      for(const slot of slots){
        const track=tracks[slot]
        if(!track||track.muted||!track.gain||(solo&&solo!==slot))continue
        if(!currentRights.current.enabled('audio.'+audioKind(slot)))continue
        const cut=trackSegment(track,duration)
        if(cut)segments.push({...cut,role:audioKind(slot)})
      }
    }
    return musicDuckEnvelope(segments,duration,musicDuckDb)
  }
  function updateDuck(rebuild=true) {
    const graph=duckGraph.current,c=context.current
    if(!graph||!c)return
    const {duration,offset,initial,excluded,audition,bus}=graph
    if(rebuild)graph.curve=buildDuck(duration,excluded,audition)
    const from=Math.max(offset,Math.min(duration,offset+c.currentTime-initial))
    if(from>=duration)return
    const at=(t:number)=>initial+t-offset
    bus.gain.cancelScheduledValues(at(from))
    let first=true
    for(const point of duckAutomation(graph.curve,from,duration)){
      if(first){bus.gain.setValueAtTime(point.gain,at(point.time));first=false}
      else bus.gain.linearRampToValueAtTime(point.gain,at(point.time))
    }
  }
  // Start on a user action. Seeking stops this source. Changing scenes never
  // resets the audio clock, so transitions do not repeat the preceding audio.
  function monitorInputs(offset:number,excluded:Slot){
    if(masterGain===0||masterLimiter&&limiterStatus!=='ready')return []
    const authority=currentRights.current
    if(busy||decoding||clipFailure||!authority.enabled('video.audio')||!authority.enabled('audio.'+audioKind(excluded)))return []
    const clipsAllowed=authority.enabled('audio.clip')
    // Missing/relinking clip data must not throw while opening the recorder.
    try{
      return recordingMonitorInputs({tracks,clips:clipsAllowed?clipSegments(pages,buffers):[],
        duration:pages.reduce((sum,page)=>sum+page.duration,0),offset,excluded,solo,
        previewMuted:monitorMuted.current,allowed:key=>authority.enabled('audio.'+audioKind(key)),clipsAllowed})
    }catch{return []}
  }
  function canMonitorRecording(offset:number,excluded:Slot){return monitorInputs(offset,excluded).length>0}
  function start(offset: number,excluded?:Slot,audition?:{slot:Slot;until:number}) {
    const monitor=excluded===undefined?undefined:monitorInputs(offset,excluded)
    // A recording with no eligible audible film input never opens a graph.
    if(monitor&&!monitor.length)return undefined
    silence()
    if(masterLimiter&&limiterStatus!=='ready'){notify('Master limiter preview is not available on this device.');return undefined}
    if (!slots.some(key => tracks[key]) && !buffers.size) return undefined
    try {
      const c = context.current ?? new AudioContext({sampleRate:48000})
      context.current = c
      if (c.state === 'suspended')
        void c.resume().catch(() => notify('Audio playback needs permission on this device.'))
      const master = c.createGain()
      master.gain.value = monitorMuted.current ? 0 : masterGain
      let output:AudioNode=master
      if(masterLimiter){
        if(readyLimiter.current!==c)throw Error('Limiter not prepared')
        const limiter=new AudioWorkletNode(c,masterLimiterMode==='true-peak'?'verso-true-peak-limiter':'verso-sample-peak-limiter',{numberOfInputs:1,numberOfOutputs:1,outputChannelCount:[2],channelCount:2,channelCountMode:'explicit',channelInterpretation:'speakers'})
        limiter.onprocessorerror=()=>{if(limiterNode.current===limiter){silence();setLimiterStatus('unavailable');notify('Master limiter preview failed. The saved export remains available.')}}
        master.connect(limiter);limiterNode.current=limiter;output=limiter
      }
      output.connect(c.destination)
      monitorBus.current = master
      // Sum every lane and clip before the shared master filters. The final
      // fader/mute and sample limiter remain downstream of EQ.
      const busFilters=createEqNodes(c,masterEq)
      masterEqNodes.current=busFilters
      for(let i=0;i<busFilters.length;i++)busFilters[i].connect(busFilters[i+1]??master)
      const mixInput:AudioNode=busFilters[0]??master
      // The single clip bus only sums the already scheduled clip gains. Its
      // peak is pre-master/pre-preview mute; master measures actual output after
      // all clip/track gains and project master gain, then preview mute.
      const clips=c.createGain()
      clips.connect(mixInput)
      clipOutput.current=clips
      peakMonitors.current={master:createPeakMonitor(c,output),clip:createPeakMonitor(c,clips)}
      const duration = pages.reduce((sum, page) => sum + page.duration, 0)
      const curve=buildDuck(duration,excluded,!!audition)
      const musicBus=c.createGain()
      musicBus.connect(mixInput)
      // Establish the playback clock after bounded detection.
      const initial = c.currentTime
      duckGraph.current={bus:musicBus,initial,offset,duration,excluded,audition:!!audition,curve}
      updateDuck(false)
      function schedule(cut: Segment, slot?: Slot, before?:number) {
        if (offset >= cut.end) return
        const begin = Math.max(cut.at, offset)
        const end=Math.min(cut.end,before??cut.end)
        if(end<=begin)return
        const sourceOffset = cut.source + (begin - cut.at) * cut.speed
        if (sourceOffset >= cut.buffer.duration) return
        const at = (t: number) => initial + t - offset
        const ramp = c.createGain()
        const outputs:AudioNode[]=[]
        if(slot){
          const split=c.createChannelSplitter(2), merge=c.createChannelMerger(2)
          ramp.connect(split)
          const pair=[0,1].map(ch=>{
            const volume=c.createGain()
            volume.gain.value=tracks[slot]?.muted||(solo&&solo!==slot)?0:channelGain(cut.gain,cut.panCurve?undefined:cut.pan,ch,cut.polarityInverted)
            split.connect(volume,cut.buffer.numberOfChannels===1?0:ch)
            if(cut.panCurve){
              const moving=c.createGain()
              let first=true
              for(const point of panAutomation(cut,begin,end)){
                const value=balance(point.pan,ch)
                if(first){moving.gain.setValueAtTime(value,at(point.time));first=false}
                else moving.gain.linearRampToValueAtTime(value,at(point.time))
              }
              volume.connect(moving).connect(merge,0,ch);outputs.push(moving)
            }else volume.connect(merge,0,ch)
            return volume
          })
          merge.connect(audioKind(slot)==='soundtrack'?musicBus:mixInput)
          gains.current.set(slot,pair)
          outputs.push(split,...pair,merge)
        }else{
          const bus=c.createGain()
          bus.gain.value=solo?0:1
          clipBus.add(bus)
          ramp.gain.value=1
          const volume=c.createGain()
          volume.gain.value=cut.gain
          ramp.connect(volume).connect(bus).connect(clips)
          outputs.push(volume,bus)
        }
        // On a seek into a fade, start at the current envelope level.
        ramp.gain.setValueAtTime(level(cut, begin), at(begin))
        if (begin < cut.at + cut.fadeIn) ramp.gain.linearRampToValueAtTime(1, at(cut.at + cut.fadeIn))
        if (cut.fadeOut) {
          if (begin < cut.end - cut.fadeOut) ramp.gain.setValueAtTime(1, at(cut.end - cut.fadeOut))
          ramp.gain.linearRampToValueAtTime(0, at(cut.end))
        }
        const node = c.createBufferSource()
        node.buffer = cut.buffer
        node.playbackRate.value = cut.speed
        let input:AudioNode=node
        for(const filter of createEqNodes(c,cut.eq)){
          input.connect(filter);input=filter;outputs.push(filter)
        }
        if(cut.gainCurve){
          const automated=c.createGain()
          let first=true
          for(const point of gainAutomation(cut,begin,cut.end)){
            if(first){automated.gain.setValueAtTime(point.gain,at(point.time));first=false}
            else automated.gain.linearRampToValueAtTime(point.gain,at(point.time))
          }
          input.connect(automated);input=automated;outputs.push(automated)
        }
        input.connect(ramp)
        node.onended = () => {
          for(const output of outputs)output.disconnect()
          ramp.disconnect()
        }
        node.start(at(begin), sourceOffset)
        node.stop(at(end))
        voices.current.push(node)
      }
      if(audition){
        const track=tracks[audition.slot],cut=track&&trackSegment(track,duration)
        if(cut)schedule(cut,audition.slot,audition.until)
      }else if(monitor){
        for(const {cut,slot} of monitor)schedule(cut,slot)
      }else{
        for (const slot of slots) {
          const track = tracks[slot]
          const segment = track && trackSegment(track, duration)
          if (segment) schedule(segment, slot)
        }
        for (const cut of clipSegments(pages, buffers)) schedule(cut)
      }
      return () => offset + c.currentTime - initial
    } catch {
      silence()
      notify('Cannot play audio here. The saved track remains available for export.')
      return undefined
    }
  }
  // Play only the user's selected real speech interval on the same preview
  // graph. This is an audio audition, not timeline playback or an audio edit.
  function auditionSpeech(target:Slot,from:number,until:number):SpeechAudition|undefined {
    const authority=currentRights.current,track=tracks[target],scope=localNamespace()
    if(audioKind(target)!=='voice'||!track||track.muted||!track.gain||busy||decoding||
      masterGain===0||monitorMuted.current||(solo&&solo!==target)||
      !authority.enabled('video.audio')||!authority.enabled('audio.voice'))return
    const duration=pages.reduce((sum,page)=>sum+page.duration,0),cut=trackSegment(track,duration)
    if(!cut||!Number.isFinite(from)||!Number.isFinite(until)||from<cut.at||until>cut.end||until<=from)return
    const clock=start(from,undefined,{slot:target,until})
    const lease=monitorBus.current
    if(!clock||!lease)return
    const deadline=performance.now()+(until-from)*1000+1500
    const stop=()=>{if(monitorBus.current===lease)silence()}
    return {active:()=>{
      if(monitorBus.current!==lease)return false
      const now=analysisState.current,rights=currentRights.current
      if(!analysisLive.current||scope!==localNamespace()||now.project!==project||now.pages!==pages||
        now.tracks[target]!==track||now.busy||now.decoding||now.masterGain===0||monitorMuted.current||
        !rights.enabled('video.audio')||!rights.enabled('audio.voice')||clock()>=until||performance.now()>=deadline){
        stop();return false
      }
      return true
    },stop}
  }
  function monitorRecording(offset:number,excluded:Slot):RecordingMonitor|undefined {
    const inputs=monitorInputs(offset,excluded)
    if(!inputs.length||!start(offset,excluded))return undefined
    const lease=monitorBus.current
    if(!lease)return undefined
    // Close only this monitor graph. A later ordinary playback has its own
    // bus and must not be stopped by a stale recorder cleanup.
    return {
      active:()=>{
        if(monitorBus.current!==lease)return false
        const authority=currentRights.current
        if(!authority.enabled('video.audio')||!authority.enabled('audio.'+audioKind(excluded))||
          inputs.some(({slot})=>!authority.enabled(slot?'audio.'+audioKind(slot):'audio.clip'))){
          silence()
          return false
        }
        return context.current?.state==='running'&&!monitorMuted.current
      },
      stop:()=>{if(monitorBus.current===lease)silence()},
    }
  }
  return {
    sound,
    solo,setSolo,
    tracks,
    slot,
    selectSlot,
    busy: busy || decoding || masterLimiter&&limiterStatus==='loading',
    failure: problems[slot],
    problems,
    anyFailure: slots.map(key => problems[key]).find(Boolean),
    clipFailure,
    choose,
    splitAt,
    trimRange,
    moveTo,
    cutRange,
    joinWith,
    setPolarity,setTrackEq,setGainCurve,setPanCurve, processTrack, processing, cancelProcessing:()=>{cancelTreatment.current=true},
    undoAudio,
    canUndoAudio: !!history.current.length,
    redoAudio,
    canRedoAudio: !!future.current.length,
    mix,
    start,
    canMonitorRecording,monitorRecording,auditionSpeech,
    silence,
    previewMuted, mutePreview, readPreviewPeaks, readDuckGain, musicDuckDb, masterLimiter, masterEq, masterLimiterMode, limiterStatus, fitHeadroom, analysisPages:pages, analysisBuffers:buffers, hasClipAudio: buffers.size>0,
  }
}
