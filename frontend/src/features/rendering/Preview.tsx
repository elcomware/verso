import { localFaces, observeFonts } from '../typography/localFonts'
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { paint, pattern } from './render'
import { formatInfo, type Page, type Locale, type Format } from '../projects/model'
export function Preview({
  p,
  format = 'portrait',
  lang = 'en',
  blank = false,
  scale = 0.26,
  description,
}: {
  p: Page
  format?: Format
  lang?: Locale
  blank?: boolean
  scale?: number
  description?: string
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
  useEffect(() => {
    const canvas = r.current!
    let live = true
    delete canvas.dataset.rendered
    if (blank) {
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
    const tmp = document.createElement('canvas')
    paint(tmp, p, format, lang, factor)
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
    return () => {
      live = false
    }
  }, [p, lang, format, blank, scale, faces])
  return <canvas ref={r} role={description ? 'img' : undefined}
    lang={description ? lang : undefined} aria-label={description} />
}
