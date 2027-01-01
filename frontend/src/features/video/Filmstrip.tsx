import { useEffect, useRef, useState } from 'react'
import type { Locale } from '../projects/model'
import { clipKey, saveClip, type Motion } from './motion'
import { localVideo, releaseVideo, sampleStrip } from './clipPreview'

// Many cuts can enter the viewport at once. Never open a decoder per cut
// concurrently or seek the monitor's own playback element.
let queue = Promise.resolve()

export function Filmstrip({ project, timing, duration, revision, locale }: {
  project: string
  timing: Motion
  duration: number
  revision: number
  locale: Locale
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const [visible, show] = useState(false)
  const [cells, resize] = useState(0)
  const address = clipKey(project, timing.source!.asset)
  const { start, speed } = timing
  useEffect(() => {
    const canvas = ref.current!
    const observer = new IntersectionObserver(([entry]) => show(entry.isIntersecting))
    observer.observe(canvas)
    const size = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      resize(height && width >= 80 ? Math.min(12, Math.max(1, Math.round(width / height * .65))) : 0)
    })
    size.observe(canvas)
    return () => { observer.disconnect(); size.disconnect() }
  }, [])
  useEffect(() => {
    if (!visible || !cells) return
    const canvas = ref.current!
    const controller = new AbortController()
    const { signal } = controller
    // Let timeline zoom and trim gestures settle before sampling the new cut.
    const timer = setTimeout(() => {
      queue = queue.then(async () => {
        if (signal.aborted) return
        const file = await saveClip(address)
        if (!file || signal.aborted) return
        const video = await localVideo(file, locale, signal)
        try {
          if (signal.aborted || start + duration * speed > video.duration + .0001) return
          canvas.width = cells * 120
          canvas.height = 78
          await sampleStrip(video, canvas, start, duration * speed, cells, locale, signal, true)
        } finally {
          releaseVideo(video)
        }
      }).catch(() => {
        // Missing or unsupported local media keeps the ordinary scene cover.
      })
    }, 160)
    return () => {
      clearTimeout(timer)
      controller.abort()
      delete canvas.dataset.ready
      delete canvas.dataset.frameCount
      canvas.width = 0
    }
  }, [address, revision, start, duration, speed, locale, visible, cells])
  return <canvas className="vm-filmstrip" ref={ref} aria-hidden />
}
