import type { Timing } from './timing.ts'

// Dedicated names keep earlier whole-frame fades and scale keys intact.
export const presets = ['Still', 'Title fade', 'Line reveal', 'Slide', 'Focus shift'] as const
export type Preset = (typeof presets)[number]
export const isPreset = (effect: string): effect is Preset => presets.some((p) => p === effect)
export type TitleMotion = { timing: Timing; time: number; duration: number }

export function progress(m: Timing, time: number, duration: number) {
  const phase =
    m.phase === 'Loop'
      ? 0.5 - 0.5 * Math.cos((2 * Math.PI * time) / m.seconds)
      : m.phase === 'Out'
        ? (duration - time) / m.seconds
        : time / m.seconds
  const t = Math.min(1, Math.max(0, phase))
  return m.ease === 'Ease in'
    ? t * t
    : m.ease === 'Ease out'
      ? t * (2 - t)
      : m.ease === 'Ease in-out'
        ? t * t * (3 - 2 * t)
        : t
}

// Animate only while the headline is actually visible. Start and end can
// come from separate clip and layer trims, in seconds and fractions.
export function titleProgress(
  { timing: m, time, duration }: TitleMotion,
  window?: { start: number; end: number },
) {
  const start = Math.max(m.overlay?.start ?? 0, (window?.start ?? 0) * duration)
  const end = Math.min(m.overlay?.end ?? duration, (window?.end ?? 1) * duration)
  const span = end - start
  if (span <= 0 || m.effect === 'Still') return 1
  const seconds = Math.min(m.seconds, span * 0.8)
  return progress(m.phase === 'Loop' ? m : { ...m, seconds }, time - start, span)
}

// This is a drawing operation in local headline coordinates. It never
// changes the layout, subtitle timing, body text, mark or background.
export function animateLine(
  c: CanvasRenderingContext2D,
  effect: Timing['effect'],
  t: number,
  row: number,
  count: number,
  x: number,
  width: number,
  fontSize: number,
) {
  if (t >= 1) return
  if (effect === 'Line reveal') {
    const reveal = Math.max(0, Math.min(1, t * count - row))
    if (!reveal) c.globalAlpha = 0
    else if (reveal < 1) {
      c.beginPath()
      c.rect(
        x - fontSize * 0.15,
        -fontSize,
        (width + fontSize * 0.3) * reveal,
        fontSize * (4 * count + 2),
      )
      c.clip()
    }
  } else if (effect === 'Slide') {
    c.translate(-Math.min(20, fontSize * 0.18) * (1 - t), 0)
    c.globalAlpha *= t
  } else if (effect === 'Focus shift') {
    // A short opacity ramp remains visible in WebViews without canvas blur.
    c.globalAlpha *= 0.25 + 0.75 * t
    const blur = Math.min(fontSize / 12, 8) * (1 - t) * Math.abs(c.getTransform().a)
    c.filter = 'blur(' + blur + 'px)'
  } else if (effect === 'Title fade') c.globalAlpha *= t
}
