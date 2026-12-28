import { useEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import type { Project } from '../projects/model'
import { campaignVideo } from '../catalog/Campaigns'
import { renderer } from '../video/motion'

// Use the editor's timeline directly. No clip download, export job or external requests.
export function PackMovie({ design }: { design: Project }) {
  const film = useMemo(() => campaignVideo(design), [design])
  const duration = film.pages.reduce((total, p) => total + p.duration, 0)
  const fr = film.locale === 'fr'
  const canvas = useRef<HTMLCanvasElement>(null)
  const [playing, play] = useState(false)
  const [position, seek] = useState(0)
  const [failed, fail] = useState(false)
  const time = useRef(0)
  const repaint = useRef<() => void>(() => {})

  useEffect(() => {
    const motion = renderer()
    const frame = document.createElement('canvas')
    const dest = canvas.current!
    const ctx = dest.getContext('2d')!
    let closed = false
    let drawing = false
    let queued = false
    fail(false)
    async function paint() {
      if (closed) return
      if (drawing) {
        queued = true
        return
      }
      drawing = true
      try {
        do {
          queued = false
          let localTime = time.current
          let index = 0
          while (index + 1 < film.pages.length && localTime >= film.pages[index].duration) {
            localTime -= film.pages[index++].duration
          }
          const page = film.pages[index]
          await motion.draw(frame, film, page, localTime, page.timing!, 0.45)
          if (closed) return
          if (dest.width !== frame.width) dest.width = frame.width
          if (dest.height !== frame.height) dest.height = frame.height
          ctx.drawImage(frame, 0, 0)
          dest.dataset.rendered = String(index)
        } while (queued)
      } catch {
        if (!closed) {
          play(false)
          fail(true)
        }
      } finally {
        drawing = false
      }
    }
    repaint.current = paint
    void paint()
    return () => {
      closed = true
      motion.dispose()
    }
  }, [film])

  function move(next: number) {
    time.current = next
    seek(next)
    repaint.current()
  }
  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    let frame = requestAnimationFrame(tick)
    function tick(now: number) {
      if (now - last >= 1000 / 24) {
        move(Math.min(duration, time.current + (now - last) / 1000))
        last = now
      }
      if (time.current >= duration) play(false)
      else frame = requestAnimationFrame(tick)
    }
    return () => cancelAnimationFrame(frame)
  }, [playing, duration])

  return <>
    <canvas ref={canvas} aria-label={fr ? 'Aperçu vidéo' : 'Video preview'} />
    {failed ? <span role="alert">{fr ? 'Aperçu indisponible' : 'Preview unavailable'}</span> :
      <div className="pk-playback">
        <button
          aria-label={playing ? (fr ? 'Pause' : 'Pause preview') : (fr ? 'Lire la vidéo' : 'Play preview')}
          onClick={() => {
            if (!playing && position >= duration) move(0)
            play(!playing)
          }}
        >{playing ? <Pause /> : <Play />}</button>
        <input type="range" min="0" max={duration} step="0.05" value={position}
          aria-label={fr ? 'Position de lecture' : 'Preview position'}
          onChange={e => { play(false); move(Number(e.target.value)) }} />
        <span>{Math.floor(position)} / {duration} s</span>
      </div>}
  </>
}
