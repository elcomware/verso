import { MessageSquareText } from 'lucide-react'
import { platforms, type Platform } from '../model'
import mastodon from './marks/mastodon.svg?inline'
import './providerMark.css'

// Keep account lists, cards, and design presets consistent. Marks with unclear
// permission for this context use plain abbreviations, never drawn substitutes.
const labels: Record<Platform, string> = {
  Instagram: 'IG', Facebook: 'FB', LinkedIn: 'LI', TikTok: 'TT',
  YouTube: 'YT', X: 'X', Pinterest: 'PI', Threads: 'TH',
  WhatsApp: '', Bluesky: 'BK', Mastodon: 'MA', Snapchat: 'SC', Other: '…',
}

export function ProviderMark({ id, size = 19, preset = false }: {
  id: string
  size?: number
  preset?: boolean
}) {
  const key = id.toLowerCase()
  const name = platforms.find(p => p.toLowerCase() === key || (!!labels[p] && labels[p].toLowerCase() === key))
    ?? (key === 'in' ? 'LinkedIn' : 'Other')
  const title = name === 'Other' ? id : name
  return (
    <span
      className={`provider-mark ${preset ? 'platform-mark' : 'particle'}`}
      style={{ '--sz': size + 'px' } as React.CSSProperties}
      title={title}
      role={preset ? undefined : 'img'}
      aria-label={preset ? undefined : title}
      aria-hidden={preset || undefined}
    >
      {name === 'Mastodon' ? (
        <img src={mastodon} alt="" />
      ) : name === 'WhatsApp' ? (
        <i><MessageSquareText aria-hidden="true" size={size * 0.68} /></i>
      ) : (
        <i>{labels[name]}</i>
      )}
    </span>
  )
}
