import type { Project } from '../projects/model.ts'
import { pageForSize } from '../projects/copyVariants.ts'
import { content, stack } from '../layers/layers.ts'
import { timeline } from '../animation/engine.ts'
import { frameClock } from '../animation/timing.ts'

type TitleMember = { id: string; text: string; headline: boolean }
export type TitleSegment = { page: string; start: number; end: number; members: TitleMember[] }

// Use frame boundaries from the film clock, not invented editable clips.
// Overlapping text belongs to a single interval; each listed member remains
// an ordinary editable canvas layer in its owning scene.
export function titleTrack(project: Project): TitleSegment[] {
  const clock = frameClock(project.pages)
  return project.pages.flatMap((page, index) => {
    const cut = clock.cuts[index]
    const clips = timeline(page, project)
    const copy = pageForSize(page, project.format)
    const frame = (seconds: number) => Math.max(0, Math.min(cut.count, Math.ceil(seconds * cut.fps - 1e-8)))
    const intervals = stack(page).flatMap(layer => {
      if (layer.kind !== 'text' || layer.hidden) return []
      const text = content(copy, layer, project.locale).trim()
      if (!text) return []
      const overlay = page.timing?.source || page.timing?.stage ? page.timing.overlay : undefined
      const clip = clips.get(layer.id)
      const from = (layer.window?.start ?? 0) * page.duration
      const until = (layer.window?.end ?? 1) * page.duration
      const delay = Math.min(layer.entranceDelay ?? 0, Math.max(0, (until - from) * 1000 - 50))
      // The legacy entrance has zero opacity on its initial delayed frame.
      const entrance = layer.entrance && !clip && (layer.entranceDuration ?? 500) > 0
        ? Math.floor((from + delay / 1000) * cut.fps + 1e-8) + 1 : 0
      const start = Math.max(entrance, frame(Math.max(from, overlay?.start ?? 0, (clip?.start ?? 0) / 1000)))
      const end = frame(Math.min(until, overlay?.end ?? page.duration, (clip?.stop ?? Infinity) / 1000))
      return start < end ? [{ start, end, member: { id: layer.id, text, headline: layer.field === 'title' } }] : []
    })
    const boundaries = [...new Set(intervals.flatMap(interval => [interval.start, interval.end]))].sort((a,b)=>a-b)
    return boundaries.slice(1).flatMap((end, n) => {
      const start = boundaries[n]
      const members = intervals.filter(interval=>interval.start<=start&&interval.end>=end).map(interval=>interval.member)
        .sort((a,b)=>Number(b.headline)-Number(a.headline))
      return members.length ? [{page: page.id, start: clock.timeAt(cut.first+start), end: clock.timeAt(cut.first+end), members}] : []
    })
  })
}
