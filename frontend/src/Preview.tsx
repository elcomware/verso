import { localFaces, observeFonts } from './fonts/localFonts'
import { useEffect, useRef, useSyncExternalStore } from 'react'
import { paint, pattern } from './render'
import type { Page, Locale, Format } from './model'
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
    const canvas = r.current!
    const tmp = document.createElement('canvas')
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
    paint(tmp, p, format, lang, scale)
      .then(() => {
        if (live) {
          canvas.width = tmp.width
          canvas.height = tmp.height
          canvas.getContext('2d')!.drawImage(tmp, 0, 0)
          canvas.dataset.rendered = p.id + ':' + lang
        }
      })
      .catch(() => {})
    return () => {
      live = false
    }
  }, [p, lang, format, blank, scale, faces])
  return <canvas ref={r} role={description ? 'img' : undefined}
    lang={description ? lang : undefined} aria-label={description} />
}
