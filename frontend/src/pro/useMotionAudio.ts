import { useState, useRef, useEffect } from 'react'
import { discardTrack, importTrack, loadTrack, saveMix, type Soundtrack } from './motionAudio'

export function useMotionAudio(project: string, notify: (text: string) => void) {
  const [sound, set] = useState<Soundtrack>(),
    [busy, wait] = useState(false),
    [failure, problem] = useState('')
  const context = useRef<AudioContext | null>(null),
    gainNode = useRef<GainNode | null>(null)
  const voice = useRef<AudioBufferSourceNode | null>(null)
  const revision = useRef(0)
  const silence = () => {
    const node = voice.current
    voice.current = null
    if (node) {
      node.stop()
      node.disconnect()
    }
  }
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
  }, [project])
  async function choose(file?: File) {
    const version = ++revision.current
    silence()
    wait(true)
    problem('')
    try {
      const next = file ? await importTrack(project, file) : await discardTrack(project).then(() => undefined)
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
    if (!sound) return undefined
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
      gain.gain.value = sound.muted ? 0 : sound.gain
      const initial = c.currentTime
      if (offset < sound.buffer.duration) {
        const src = c.createBufferSource()
        src.buffer = sound.buffer
        src.connect(gain)
        src.start(initial, Math.max(0, offset))
        voice.current = src
      }
      return () => offset + c.currentTime - initial
    } catch {
      notify('Cannot play audio here. The saved track remains available for export.')
      return undefined
    }
  }
  return { sound, busy, failure, choose, mix, start, silence }
}
