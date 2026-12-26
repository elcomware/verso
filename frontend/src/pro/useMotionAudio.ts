import { useState, useRef, useEffect } from 'react'
import type { Page } from '../model'
import {
  clipSegments,
  clipSources,
  decodeClips,
  discardTrack,
  importTrack,
  loadTrack,
  saveMix,
  type Soundtrack,
} from './motionAudio'

export function useMotionAudio(
  project: string,
  notify: (text: string) => void,
  pages: Page[],
  reload: number,
) {
  const [sound, set] = useState<Soundtrack>(),
    [busy, wait] = useState(false),
    [failure, problem] = useState('')
  const context = useRef<AudioContext | null>(null),
    gainNode = useRef<GainNode | null>(null)
  const voices = useRef<AudioBufferSourceNode[]>([])
  const [buffers, setBuffers] = useState(new Map<string, AudioBuffer>())
  const [clipFailure, report] = useState('')
  const [decoding, loading] = useState(false)
  const assetList = JSON.stringify([...clipSources(pages)].sort())
  const revision = useRef(0)
  const silence = () => {
    for (const node of voices.current) {
      node.stop()
      node.disconnect()
    }
    voices.current = []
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
  const warn = (e: unknown) => {
    const text = e instanceof Error ? e.message : 'Could not access the local soundtrack.'
    problem(text)
    notify(text)
  }
  useEffect(() => {
    const version = ++revision.current
    set(undefined)
    problem('')
    wait(true)
    void loadTrack(project)
      .then((v) => {
        if (version === revision.current) set(v)
      })
      .catch((e) => {
        if (version === revision.current) warn(e)
      })
      .finally(() => {
        if (version === revision.current) wait(false)
      })
    return () => {
      revision.current++
      silence()
      void context.current?.close().catch(() => {})
      context.current = null
      gainNode.current = null
    }
  }, [project, reload])
  async function choose(file?: File) {
    const version = ++revision.current
    silence()
    wait(true)
    problem('')
    try {
      const next = file
        ? await importTrack(project, file)
        : await discardTrack(project).then(() => undefined)
      if (version === revision.current) set(next)
    } catch (e) {
      if (version === revision.current) {
        // An invalid replacement cannot change the stored file or stop its export.
        if (file && sound) notify(e instanceof Error ? e.message : 'Could not load this track.')
        else warn(e)
      }
    } finally {
      if (version === revision.current) wait(false)
    }
  }
  function mix(change: Partial<Pick<Soundtrack, 'muted' | 'gain'>>) {
    if (!sound || busy) return
    const next = { ...sound, ...change }
    const version = ++revision.current
    set(next)
    void saveMix(project, { gain: next.gain, muted: next.muted })
      .then(() => {
        if (version === revision.current) problem('')
      })
      .catch(async (e) => {
        if (version !== revision.current) return
        warn(e)
        const old = await loadTrack(project).catch(() => undefined)
        if (version === revision.current) set(old)
      })
  }
  useEffect(() => {
    if (gainNode.current && sound) gainNode.current.gain.value = sound.muted ? 0 : sound.gain
  }, [sound])
  // Start on a user action. Seeking stops this source. Changing scenes never
  // resets the audio clock, so transitions do not repeat the preceding audio.
  function start(offset: number) {
    silence()
    if (!sound && !buffers.size) return undefined
    try {
      const c = context.current ?? new AudioContext()
      context.current = c
      if (c.state === 'suspended')
        void c.resume().catch(() => notify('Audio playback needs permission on this device.'))
      if (!gainNode.current) {
        gainNode.current = c.createGain()
        gainNode.current.connect(c.destination)
      }
      const gain = gainNode.current
      gain.gain.value = !sound || sound.muted ? 0 : sound.gain
      const initial = c.currentTime
      if (sound && offset < sound.buffer.duration) {
        const src = c.createBufferSource()
        src.buffer = sound.buffer
        src.connect(gain)
        src.start(initial, Math.max(0, offset))
        voices.current.push(src)
      }
      for (const cut of clipSegments(pages, buffers)) {
        if (offset >= cut.end) continue
        const sourceOffset = cut.source + Math.max(0, offset - cut.at) * cut.speed
        if (sourceOffset >= cut.buffer.duration) continue
        const level = c.createGain()
        level.gain.value = cut.gain
        level.connect(c.destination)
        const node = c.createBufferSource()
        node.buffer = cut.buffer
        node.playbackRate.value = cut.speed
        node.connect(level)
        node.onended = () => level.disconnect()
        node.start(initial + Math.max(0, cut.at - offset), sourceOffset)
        node.stop(initial + cut.end - offset)
        voices.current.push(node)
      }
      return () => offset + c.currentTime - initial
    } catch {
      silence()
      notify('Cannot play audio here. The saved track remains available for export.')
      return undefined
    }
  }
  return { sound, busy: busy || decoding, failure, clipFailure, choose, mix, start, silence }
}
