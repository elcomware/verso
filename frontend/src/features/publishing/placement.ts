import { formatInfo, layoutFormat, type Format } from '../projects/formats.ts'
import type { Platform, Project } from '../projects/model.ts'

// Revision 1 is an offline editorial guide for a manual file handoff. It must never
// confer posting consent or be treated as a verified API constraint.
export const presetVersion = 1
const reviewed = '2026-12-26'
const reviewDue = '2027-01-26'
const vertical: Partial<Record<Platform, string>> = {
  Instagram: 'Story / Reel',
  Facebook: 'Story / Reel',
  YouTube: 'Shorts',
  WhatsApp: 'Status',
  TikTok: 'Vertical video',
  Snapchat: 'Story',
}
export function targetOf(p: Pick<Project, 'platform' | 'format' | 'pages'>): Platform {
  if (p.platform) return p.platform
  if (p.format === 'story' && ['film', 'running'].includes(p.pages[0]?.edition || '')) return 'TikTok'
  if (p.format === 'cover') return 'LinkedIn'
  if (p.format === 'pin') return 'Pinterest'
  if (p.format === 'portrait' || p.format === 'square') return 'Instagram'
  return 'Other'
}
export function placement(channel: Platform, format: Format, pages = 1) {
  if (format === 'story') return vertical[channel] ?? 'Story'
  if (format === 'cover' && channel === 'LinkedIn') return 'Profile cover'
  if (format === 'landscape' && channel === 'YouTube') return 'Video'
  if (channel === 'Instagram' && format === 'portrait' && pages > 1) return 'Carousel'
  return formatInfo(format)[2]
}
export function safeArea(channel: Platform, format: Format) {
  const shape = layoutFormat(format)
  if (shape === 'story' && vertical[channel]) {
    const controls = ['TikTok', 'YouTube', 'Instagram', 'Facebook'].includes(channel)
    return { top: 12, right: controls ? 15 : 7, bottom: controls ? 22 : 14, left: 7 }
  }
  if (shape === 'cover' && channel === 'LinkedIn') return { top: 8, right: 5, bottom: 10, left: 24 }
  return { top: 6, right: 7, bottom: 6, left: 7 }
}
export function guideInset(channel: Platform, format: Format) {
  const { top, right, bottom, left } = safeArea(channel, format)
  return [top, right, bottom, left].map((n) => n + '%').join(' ')
}
export function ruleFor(channel: Platform, format: Format, pages: number) {
  const [width, height] = formatInfo(format)
  return {
    version: presetVersion,
    channel,
    placement: placement(channel, format, pages),
    route: channel === 'Other' ? 'file-export' : 'manual-handoff',
    width,
    height,
    safeInsetsPercent: safeArea(channel, format),
    source: 'Verso editorial guides',
    custom: format.startsWith('custom-'),
    checkedOn: reviewed,
    reviewDue,
  }
}
export function reviewRequired(rule: ReturnType<typeof ruleFor>, now = Date.now()) {
  return now >= Date.parse(rule.reviewDue + 'T00:00:00Z')
}
