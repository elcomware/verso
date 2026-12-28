import {
  AudioLines, BriefcaseBusiness, Clapperboard, Cloud, Globe2,
  MessageCircle, MessageSquareText, Pin, ScanFace, type LucideIcon,
} from 'lucide-react'
import { platforms, type Platform } from '../features/projects/model'
import facebook from './marks/facebook.png?inline'
import instagram from './marks/instagram.png?inline'
import threads from './marks/threads.png?inline'
import linkedin from './marks/linkedin.svg?inline'
import bluesky from './marks/bluesky.svg?inline'
import mastodon from './marks/mastodon.svg?inline'
import './providerMark.css'

// Only use a provider's own artwork in placements covered by its guidelines.
// A format preset does not establish membership or authorise a connection.
const marks: Partial<Record<Platform, string>> = {
  Facebook: facebook, Instagram: instagram, Threads: threads, Mastodon: mastodon,
}
const symbols: Partial<Record<Platform, LucideIcon>> = {
  LinkedIn: BriefcaseBusiness, TikTok: AudioLines, YouTube: Clapperboard,
  X: MessageSquareText, Pinterest: Pin, WhatsApp: MessageCircle,
  Bluesky: Cloud, Snapchat: ScanFace,
}
export type MarkProps = {
  id: string
  size?: number
  preset?: boolean
  decorative?: boolean
  member?: boolean
  handle?: string
}

export function ProviderMark({ id, size = 19, preset, decorative, member, handle }: MarkProps) {
  const name = platforms.find(p => p.toLowerCase() === id.toLowerCase()) ?? 'Other'
  const title = name === 'Other' ? id : name
  const art = name === 'LinkedIn' && member ? linkedin :
    name === 'Bluesky' && handle && /^@?[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(handle) ? bluesky :
    marks[name]
  const Symbol = symbols[name] ?? Globe2
  const hidden = preset || decorative
  return (
    <span
      className={'provider-mark ' + (preset ? 'platform-mark' : 'particle')}
      data-network={name.toLowerCase()}
      data-art={art ? 'logo' : 'symbol'}
      style={{ '--sz': size + 'px' } as React.CSSProperties}
      title={title}
      role={hidden ? undefined : 'img'}
      aria-label={hidden ? undefined : title}
      aria-hidden={hidden || undefined}
    >
      {art ? <img src={art} alt="" draggable={false} /> :
        <Symbol aria-hidden size={Math.round(size * 0.67)} strokeWidth={2.1} />}
    </span>
  )
}
