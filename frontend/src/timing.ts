export interface Timing {
  effect: 'None' | 'Fade' | 'Rise' | 'Zoom'
  phase: 'In' | 'Out' | 'Loop'
  seconds: number
  scale: number
  ease: 'Linear' | 'Ease in' | 'Ease out' | 'Ease in-out'
  contrast: number
  brightness: number
  saturation: number
  speed: number
  source?: { asset: string; seconds: number }
  start: number
  keys: { time: number; scale: number }[]
}
export const defaults: Timing = {
  effect: 'Zoom',
  phase: 'In',
  seconds: 0.8,
  scale: 110,
  ease: 'Ease in-out',
  brightness: 100,
  saturation: 100,
  contrast: 100,
  speed: 1,
  start: 0,
  keys: [],
}
const between = (n: number, min: number, max: number) => Number.isFinite(n) && n >= min && n <= max
export function validTiming(t: Timing, duration: number) {
  if (
    !t ||
    typeof t !== 'object' ||
    Object.keys(t).some((k) => k !== 'source' && !Object.hasOwn(defaults, k))
  )
    return false
  if (
    !['None', 'Fade', 'Rise', 'Zoom'].includes(t.effect) ||
    !['In', 'Out', 'Loop'].includes(t.phase) ||
    !['Linear', 'Ease in', 'Ease out', 'Ease in-out'].includes(t.ease) ||
    !between(t.seconds, 0.1, 3) ||
    !between(t.scale, 100, 130) ||
    ![t.brightness, t.contrast, t.saturation].every((n) => between(n, 0, 200)) ||
    !between(t.speed, 0.25, 3) ||
    !between(t.start, 0, 86400) ||
    !Array.isArray(t.keys) ||
    t.keys.length > 128 ||
    !t.keys.every(
      (k, i, a) =>
        k &&
        Object.keys(k).length === 2 &&
        between(k.time, 0, 15) &&
        between(k.scale, 100, 130) &&
        (!i || a[i - 1].time < k.time),
    )
  )
    return false
  if (t.source === undefined) return t.start === 0 && t.speed === 1
  return (
    !!t.source &&
    Object.keys(t.source).length === 2 &&
    typeof t.source.asset === 'string' &&
    /^[a-zA-Z0-9_-]{1,64}$/.test(t.source.asset) &&
    between(t.source.seconds, 1, 86400) &&
    t.start + duration * t.speed <= t.source.seconds + 1e-6
  )
}
export const tenths = (n: number) => Math.floor(n * 10 + 1e-6) / 10
export function available(t: Timing) {
  return t.source ? Math.min(15, tenths((t.source.seconds - t.start) / t.speed)) : 15
}
export function trim(
  t: Timing,
  duration: number,
  change: Partial<Pick<Timing, 'speed' | 'start'>> & { duration?: number },
) {
  const speed = change.speed ?? t.speed
  const start = change.start ?? t.start
  const next = { ...t, speed, start }
  // Hold the same source interval when possible. A tenth of a second
  // corresponds to three output frames at the editor's 30 fps.
  const wanted = change.duration ?? tenths((duration * t.speed) / speed)
  const length = Math.min(available(next), Math.max(1, wanted))
  if (length < 1 || !validTiming(next, length)) throw Error('Keep at least one second of video.')
  return {
    duration: length,
    timing: {
      ...next,
      seconds: Math.min(t.seconds, length),
      keys: t.keys.filter((k) => k.time <= length),
    },
  }
}
export function splitTiming(t: Timing, span: number, total: number) {
  const rightLength = Math.round((total - span) * 10) / 10
  const prev = t.keys.filter((k) => k.time <= span).at(-1) || { time: 0, scale: 100 }
  const after = t.keys.find((k) => k.time > span)
  const scale = after
    ? prev.scale + ((after.scale - prev.scale) * (span - prev.time)) / (after.time - prev.time)
    : prev.scale
  const left = t.keys.filter((k) => k.time < span)
  const right = t.keys.filter((k) => k.time > span).map((k) => ({ ...k, time: k.time - span }))
  if (t.keys.length) {
    if (after) left.push({ time: span, scale })
    if (t.keys.some((k) => k.time <= span)) right.unshift({ time: 0, scale })
  }
  return [
    { duration: span, timing: { ...t, keys: left, seconds: Math.min(span, t.seconds) } },
    {
      duration: rightLength,
      timing: {
        ...t,
        keys: right,
        start: t.source ? t.start + span * t.speed : 0,
        seconds: Math.min(rightLength, t.seconds),
      },
    },
  ]
}
