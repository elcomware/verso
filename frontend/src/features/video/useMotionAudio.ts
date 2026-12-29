import { useState, useRef, useEffect } from 'react'
import type { Page } from '../projects/model'
import { slots, level, readMix, trackSegment, type Mix, type Slot, type Segment } from './audioMix'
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
} from './motionAudio'

export function useMotionAudio(
  project: string,
  notify: (text: string) => void,
  pages: Page[],
  reload: number,
  sync?: import('../../app/types').EditorProps['audioSync'],
) {
  const [tracks, setTracks] = useState<Partial<Record<Slot, Soundtrack>>>({})
  const [slot, selectSlot] = useState<Slot>('soundtrack')
  const selectedProject=useRef(project)
  const sound = tracks[slot]
  const [busy, wait] = useState(true)
  const [problems, problem] = useState<Partial<Record<Slot, string>>>({})
  const context = useRef<AudioContext | null>(null)
  const gains = useRef(new Map<Slot, GainNode>())
  const voices = useRef<AudioBufferSourceNode[]>([])
  const [buffers, setBuffers] = useState(new Map<string, AudioBuffer>())
  const [clipFailure, report] = useState('')
  const [decoding, loading] = useState(false)
  const assetList = JSON.stringify([...clipSources(pages)].sort())
  const revision = useRef(0)
  const mixEdits = useRef(new Map<Slot, symbol>())
  const silence = () => {
    for (const node of voices.current) {
      node.stop()
      node.disconnect()
    }
    voices.current = []
    gains.current.clear()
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
  async function choose(file?: File, target: Slot = slot, start = 0) {
    if (busy) return false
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
        if(target!==slot)selectSlot(target)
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
      if (version === revision.current) wait(false)
    }
    return false
  }
  function mix(change: Partial<Mix>, target: Slot = slot) {
    const track = tracks[target]
    if (!track || busy) return
    const controls = readMix({ ...track, ...change }, track.buffer.duration)
    // A quick mute on another lane must not mask a failed save on this one.
    const version = Symbol()
    mixEdits.current.set(target, version)
    const latest = () => mixEdits.current.get(target) === version
    const set = (value?: Soundtrack) => setTracks(prev => ({ ...prev, [target]: value }))
    set({ ...track, ...controls })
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
      })
  }
  useEffect(() => {
    for (const [slot, node] of gains.current) {
      const track = tracks[slot]
      node.gain.value = !track || track.muted ? 0 : track.gain
    }
  }, [tracks])
  // Start on a user action. Seeking stops this source. Changing scenes never
  // resets the audio clock, so transitions do not repeat the preceding audio.
  function start(offset: number) {
    silence()
    if (!slots.some(key => tracks[key]) && !buffers.size) return undefined
    try {
      const c = context.current ?? new AudioContext()
      context.current = c
      if (c.state === 'suspended')
        void c.resume().catch(() => notify('Audio playback needs permission on this device.'))
      const initial = c.currentTime
      function schedule(cut: Segment, slot?: Slot) {
        if (offset >= cut.end) return
        const begin = Math.max(cut.at, offset)
        const sourceOffset = cut.source + (begin - cut.at) * cut.speed
        if (sourceOffset >= cut.buffer.duration) return
        const at = (t: number) => initial + t - offset
        const volume = c.createGain()
        volume.gain.value = slot && tracks[slot]?.muted ? 0 : cut.gain
        if (slot) gains.current.set(slot, volume)
        volume.connect(c.destination)
        const ramp = c.createGain()
        ramp.connect(volume)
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
        node.connect(ramp)
        node.onended = () => {
          volume.disconnect()
          ramp.disconnect()
        }
        node.start(at(begin), sourceOffset)
        node.stop(at(cut.end))
        voices.current.push(node)
      }
      const duration = pages.reduce((sum, page) => sum + page.duration, 0)
      for (const slot of slots) {
        const track = tracks[slot]
        const segment = track && trackSegment(track, duration)
        if (segment) schedule(segment, slot)
      }
      for (const cut of clipSegments(pages, buffers)) schedule(cut)
      return () => offset + c.currentTime - initial
    } catch {
      silence()
      notify('Cannot play audio here. The saved track remains available for export.')
      return undefined
    }
  }
  return {
    sound,
    tracks,
    slot,
    selectSlot,
    busy: busy || decoding,
    failure: problems[slot],
    problems,
    anyFailure: slots.map(key => problems[key]).find(Boolean),
    clipFailure,
    choose,
    mix,
    start,
    silence,
  }
}
