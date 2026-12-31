import { useMemo, useRef, type PointerEvent } from 'react'
import { spanOf } from './audioCuts'
import type { Soundtrack } from './motionAudio'

export function CutWave({sound, from, to, change, disabled}:{
  sound: Soundtrack; from: number; to: number
  change: (start: boolean, v: number) => void
  disabled: boolean
}) {
  const { buffer, trimStart } = sound
  const span = spanOf(sound)
  const handle = useRef<boolean | null>(null)
  const path = useMemo(() => {
    const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c))
    const values = Array.from({ length: 176 }, (_, i) => {
      const left = Math.floor((trimStart + i / 176 * span) * buffer.sampleRate)
      const right = Math.ceil((trimStart + (i + 1) / 176 * span) * buffer.sampleRate)
      let peak = 0
      for (let n = left; n < right; n += Math.max(1, Math.floor((right - left) / 180))) {
        for (const samples of channels) peak = Math.max(peak, Math.abs(samples[n] ?? 0))
      }
      return peak
    })
    const scale = 15 / Math.max(...values, 0.01)
    return values.map((v, i) => {
      const h = Math.max(0.5, v * scale)
      return 'M' + (2 * i + 1) + ' ' + (17 - h) + 'v' + (2 * h)
    }).join('')
  }, [buffer, trimStart, span])
  const fraction = (value: number) => 100 * Math.max(0, Math.min(1, (value - sound.start) / span))
  function move(e: PointerEvent<HTMLDivElement>) {
    if (disabled || !e.isPrimary) return
    const rect = e.currentTarget.getBoundingClientRect()
    const position = sound.start + span * Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    if (e.type === 'pointerdown') {
      e.currentTarget.setPointerCapture(e.pointerId)
      handle.current = Math.abs(from - position) < Math.abs(to - position)
    }
    if (handle.current === null) return
    change(handle.current, handle.current ? Math.min(to - 0.001, position) : Math.max(from + 0.001, position))
  }
  return <div className="pm-cut-wave" aria-hidden onPointerDown={move} onPointerMove={move}
    onLostPointerCapture={() => { handle.current = null }}>
    <svg viewBox="0 0 352 34" preserveAspectRatio="none">
      <path d={path} fill="none" stroke="currentColor" strokeWidth="1.35"/>
    </svg>
    <span style={{ left: fraction(from) + '%', width: Math.max(0, fraction(to) - fraction(from)) + '%' }}/>
  </div>
}
