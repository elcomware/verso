import { localFaces, observeFonts } from '../typography/localFonts'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { paintSize } from './fitArtwork'
import { pattern } from './render'
import { formatInfo, type Page, type Project, type Locale, type Format } from '../projects/model'
export function Preview({
  p,
  format = 'portrait',
  fitFrom,
  lang = 'en',
  blank = false,
  scale = 0.26,
  description,
  lazy = false,
  defer = false,
  video,
}: {
  p: Page
  format?: Format
  fitFrom?: Format
  lang?: Locale
  blank?: boolean
  scale?: number
  description?: string
  lazy?: boolean
  defer?: boolean
  video?: Project
}) {
  const faces = useSyncExternalStore(observeFonts, localFaces)
  const r = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    // Release the detached bitmap immediately, even if a pending paint retains it.
    const mounted = r.current
    return () => {
      if (mounted) mounted.width = 0
    }
  }, [])
  // Offscreen pages keep the same fixed CSS tile and accessible button,
  // without retaining a bitmap or loading photos for the entire document.
  const [nearby, setNearby] = useState(false)
  useEffect(() => {
    if (!lazy) return
    if (typeof IntersectionObserver === 'undefined') { setNearby(true); return }
    const observer = new IntersectionObserver(([entry]) => setNearby(entry.isIntersecting),
      { rootMargin: '180px' })
    observer.observe(r.current!)
    return () => observer.disconnect()
  }, [lazy])
  useEffect(() => {
    const canvas = r.current!
    if (lazy && !nearby) {
      delete canvas.dataset.rendered
      canvas.width = 0
      return
    }
    let live = true
    const delay = defer && !!canvas.dataset.rendered
    if (blank) {
      delete canvas.dataset.rendered
      canvas.width = 280
      canvas.height = 172
      const ctx = canvas.getContext('2d')!
      ctx.scale(280 / 1080, 280 / 1080)
      pattern(ctx, p, 1080, 663)
      return
    }
    // A custom 4096px design needs no larger a thumbnail than a 1350px
    // portrait. Keep full-size previews and export dimensions untouched.
    const [width, height] = formatInfo(format)
    const factor = scale < 1 ? scale * Math.min(1, 1350 / Math.max(width, height)) : scale
    function refresh() {
      delete canvas.dataset.rendered
      const tmp = document.createElement('canvas')
      const frame=video && p.timing?.stage
        ? import('../video/stage3d/thumbnail').then(({stageThumbnail})=>live ? stageThumbnail(tmp,video,p,factor,faces) : undefined)
        : paintSize(tmp, p, format, lang, factor, fitFrom)
      frame
        .then(() => {
          if (live) {
            canvas.width = tmp.width
            canvas.height = tmp.height
            canvas.getContext('2d')!.drawImage(tmp, 0, 0)
            canvas.dataset.rendered = p.id + ':' + lang
          }
        })
        .catch(() => {})
        .finally(() => {
          // Release the backing surface promptly, including superseded paints.
          tmp.width = 0
        })
    }
    const pending = delay ? setTimeout(refresh, 180) : undefined
    if (!delay) refresh()
    return () => {
      clearTimeout(pending)
      live = false
    }
  }, [p, lang, format, blank, scale, faces, lazy, nearby, defer, fitFrom, video?.id])
  return <canvas ref={r} role={description ? 'img' : undefined}
    lang={description ? lang : undefined} aria-label={description} />
}
