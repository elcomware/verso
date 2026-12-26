import { useEffect, useMemo, useState } from 'react'
import { clipKey, saveClip, type Motion } from './motion'
import { makePreview, localVideo, releaseVideo } from './clipPreview'

type Preview = { key: object; video?: HTMLVideoElement }

export function useClipPreview(project: string, m: Motion, duration: number, revision: number) {
  const [enabled, enable] = useState(true)
  const [preview, set] = useState<Preview>()
  const { start, speed, fps = 30 } = m
  const address = enabled && m.source ? clipKey(project, m.source.asset) : ''
  const key = useMemo(
    () => ({ address, revision, start, speed, fps, duration }),
    [address, revision, start, speed, fps, duration],
  )

  useEffect(() => {
    if (!key.address) return
    const controller = new AbortController()
    const { signal } = controller
    let video: HTMLVideoElement | undefined
    const build = async () => {
      try {
        const file = await saveClip(key.address)
        if (!file || signal.aborted) return
        const proxy = await makePreview(file, key, signal)
        if (proxy) {
          video = await localVideo(proxy, 'en', signal)
          if (signal.aborted) releaseVideo(video)
        }
      } catch {
        // No encoder, exhausted memory or a failed decode must never block playback.
      } finally {
        if (!signal.aborted) set({ key, video })
      }
    }
    // Coalesce trim drags. A stale proxy must never play over another cut.
    const timer = setTimeout(() => void build(), 250)
    return () => {
      clearTimeout(timer)
      controller.abort()
      if (video) releaseVideo(video)
    }
  }, [key])

  const active = preview?.key === key ? preview : undefined
  return { enabled, enable, video: active?.video, preparing: !!address && !active }
}
