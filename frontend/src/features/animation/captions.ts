import { maxVideoSeconds } from '../plans/plans.ts'

// Cues are absolute milliseconds on the film clock. End points are exclusive.
export type Cue = { start: number; end: number; text: string }
export type Captions = { burn: boolean; cues: Cue[] }
const timeCode = /^(?:(\d{1,2}):)?([0-5]\d):([0-5]\d)[.,](\d{3})$/
function millis(code: string) {
  const parts = code.match(timeCode)
  if (!parts) throw Error('Use hours, minutes, seconds and milliseconds in each timestamp.')
  return ((+(parts[1] || 0) * 60 + +parts[2]) * 60 + +parts[3]) * 1000 + +parts[4]
}
export function timestamp(t: number, comma = false) {
  const pad = (n: number) => String(Math.floor(n)).padStart(2, '0')
  return (
    pad(t / 3600000) +
    ':' +
    pad((t / 60000) % 60) +
    ':' +
    pad((t / 1000) % 60) +
    (comma ? ',' : '.') +
    String(t % 1000).padStart(3, '0')
  )
}
export function validTrack(track: Captions) {
  return (
    !!track &&
    typeof track.burn === 'boolean' &&
    Array.isArray(track.cues) &&
    track.cues.length <= 500 &&
    track.cues.every(
      (c, i, a) =>
        c &&
        Number.isInteger(c.start) &&
        Number.isInteger(c.end) &&
        c.start >= (a[i - 1]?.end ?? 0) &&
        c.end > c.start &&
        c.end <= maxVideoSeconds*1000 &&
        typeof c.text === 'string' &&
        !!c.text.trim() &&
        c.text.length <= 240 &&
        !/\r|\n\s*\n|-->/.test(c.text),
    )
  )
}
export function parseCaptions(file: string): Cue[] {
  if (file.length > 512000) throw Error('Choose a file smaller than 500 KB.')
  const blocks = file
    .replace(/^\uFEFF/, '')
    .replace(/\r\n?/g, '\n')
    .trim()
    .split(/\n[ \t]*\n+/)
  const vtt = /^WEBVTT(?:\s|$)/.test(blocks[0])
  if (vtt) blocks.shift()
  const result: Cue[] = []
  for (const block of blocks) {
    if (vtt && /^(NOTE|STYLE|REGION)(?:\s|$)/.test(block)) continue
    const lines = block.trim().split('\n')
    if (!lines[0].includes('-->')) lines.shift()
    const range = lines.shift()?.match(/^(\S+)\s+-->\s+(\S+)(?:[ \t].*)?$/)
    if (!range || !lines.length)
      throw Error('Check the timing and text of caption ' + (result.length + 1) + '.')
    const text = lines
      .join('\n')
      .replace(/<[^>]*>/g, '')
      .replaceAll('&lt;', '<')
      .replaceAll('&gt;', '>')
      .replaceAll('&amp;', '&')
      .trim()
    result.push({ start: millis(range[1]), end: millis(range[2]), text })
  }
  if (!result.length || result.length > 500) throw Error('Choose a file with 1 to 500 timed captions.')
  return result
}
export function captionFile(cues: Cue[], kind: 'srt' | 'vtt') {
  const srt = kind === 'srt'
  return (
    (srt ? '' : 'WEBVTT\n\n') +
    cues
      .map(
        (c, i) =>
          (srt ? i + 1 + '\n' : '') +
          timestamp(c.start, srt) +
          ' --> ' +
          timestamp(c.end, srt) +
          '\n' +
          c.text.trim().replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;'),
      )
      .join('\n\n') +
    '\n'
  )
}
export function captionLines(ctx: CanvasRenderingContext2D, text: string, w: number, h: number) {
  const size = Math.round(Math.min(0.049 * w, (w/h>1.4?.042:.062) * h))
  ctx.font = '600 ' + size + 'px Inter, sans-serif'
  const rows: string[] = []
  for (const para of text.trim().split('\n')) {
    let row = ''
    for (const word of para.trim().split(/\s+/)) {
      const next = row ? row + ' ' + word : word
      if (row && ctx.measureText(next).width > w * 0.76) {
        rows.push(row)
        row = word
      } else row = next
    }
    rows.push(row)
  }
  return { rows, size, fits: rows.length <= 2 && rows.every((s) => ctx.measureText(s).width <= w * 0.76) }
}
export function drawCaptions(canvas: HTMLCanvasElement, track: Captions | undefined, seconds: number) {
  if (!track?.burn) return
  const ms = Math.round(seconds * 1000)
  const cue = track.cues.find((c) => c.start <= ms && ms < c.end)
  if (!cue) return
  const ctx = canvas.getContext('2d')!,
    w = canvas.width,
    h = canvas.height
  ctx.save()
  ctx.resetTransform()
  ctx.filter = 'none'
  ctx.globalAlpha = 1
  ctx.globalCompositeOperation = 'source-over'
  const { rows, size } = captionLines(ctx, cue.text, w, h)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const line = size * 1.32
  const y = h * (w/h>1.4?.918:.8) - line * rows.length
  const width = Math.min(w * 0.76, Math.max(...rows.map((row) => ctx.measureText(row).width))) + size * 0.78
  ctx.fillStyle = 'rgba(14,17,21,.9)'
  ctx.fillRect((w - width) / 2, y - size * 0.12, width, rows.length * line + size * 0.24)
  ctx.fillStyle = '#ffffff'
  rows.forEach((r, i) => ctx.fillText(r, w / 2, y + line * (i + 0.5), w * 0.76))
  ctx.restore()
}

export function captionProblem(cues: Cue[], total: number, width: number, height: number) {
  const ctx = document.createElement('canvas').getContext('2d')!
  for (const [i, c] of cues.entries()) {
    const n = 'Caption ' + (i + 1)
    if (!Number.isInteger(c.start) || !Number.isInteger(c.end) || c.start < 0 || c.end <= c.start)
      return n + ' needs a start before its end.'
    if (i && c.start < cues[i - 1].end) return n + ' overlaps the preceding caption or is out of order.'
    if (c.end > Math.round(total * 1000)) return n + ' runs past the end of the video.'
    if (!c.text.trim() || c.text.length > 240 || /\r|\n\s*\n|-->/.test(c.text))
      return n + ' needs 1–240 characters without blank lines or timing arrows.'
    if (!captionLines(ctx, c.text, width, height).fits)
      return n + ' exceeds the two-line safe area. Shorten or split it.'
  }
  return ''
}
