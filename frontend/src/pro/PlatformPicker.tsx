import { Check, ChevronDown, Globe2, Instagram, Youtube, Music2 } from 'lucide-react'
import { platforms, formats, type Format, type Platform, type Project } from '../model'
import './platformPicker.css'

// These are editing presets, not a list of connected posting accounts.
// All seven sizes remain available when someone needs a different crop.
const preferred: Record<Platform, Format[]> = {
  Instagram: ['portrait', 'square', 'story'],
  Facebook: ['square', 'wide', 'portrait', 'story', 'landscape'],
  LinkedIn: ['portrait', 'wide', 'square', 'landscape', 'cover'],
  TikTok: ['story', 'square', 'landscape'],
  YouTube: ['landscape', 'story', 'square'],
  X: ['landscape', 'square', 'wide', 'portrait'],
  Pinterest: ['pin', 'square', 'story'],
  Threads: ['portrait', 'square', 'story'],
  WhatsApp: ['story', 'square', 'portrait'],
  Bluesky: ['wide', 'square', 'portrait'],
  Mastodon: ['wide', 'square', 'portrait'],
  Snapchat: ['story'],
  Other: Object.keys(formats) as Format[],
}
const badges: Record<Platform, [string, string]> = {
  Instagram: ['#b63376', ''], Facebook: ['#1269d8', 'f'], LinkedIn: ['#0a66ac', 'in'],
  TikTok: ['#16171a', ''], YouTube: ['#c91919', ''], X: ['#15171b', 'X'],
  Pinterest: ['#bb1231','P'], Threads: ['#232326','@'], WhatsApp: ['#168658','W'],
  Bluesky: ['#1674da','B'], Mastodon: ['#554dd3','M'], Snapchat: ['#695214','S'], Other: ['#565c62',''],
}
export function suggestedFormat(name: Platform, current: Format) {
  return preferred[name].includes(current) ? current : preferred[name][0]
}
export function targetOf(p: Project): Platform {
  if (p.platform && platforms.includes(p.platform)) return p.platform
  if (p.format === 'story' && ['film', 'running'].includes(p.pages[0]?.edition || '')) return 'TikTok'
  if (p.format === 'cover') return 'LinkedIn'
  if (p.format === 'pin') return 'Pinterest'
  if (p.format === 'portrait' || p.format === 'square') return 'Instagram'
  return 'Other'
}
const vertical: Partial<Record<Platform, string>> = {
  Instagram: 'Story / Reel', Facebook: 'Story / Reel', YouTube: 'Shorts', WhatsApp: 'Status',
  TikTok: 'Vertical video', Snapchat: 'Story',
}
function label(network: Platform, format: Format) {
  if (format === 'story') return vertical[network] ?? 'Story'
  if (format === 'cover' && network === 'LinkedIn') return 'Profile cover'
  if (format === 'landscape' && network === 'YouTube') return 'Video'
  return formats[format][2]
}
export function Badge({ name }: { name: Platform }) {
  const [color, text] = badges[name]
  const Icon = name === 'Instagram' ? Instagram : name === 'TikTok' ? Music2 : name === 'YouTube' ? Youtube : Globe2
  return <span className="platform-mark" aria-hidden="true" style={{background: color}}>{text || <Icon />}</span>
}
export function FormatPicker({ p, choose }: { p: Project; choose: () => void }) {
  const platform = targetOf(p)
  const [w, h, size] = formats[p.format]
  const name = platform === 'Other' ? size : platform
  const kind = platform === 'Instagram' && p.format === 'portrait' && p.pages.length > 1
    ? 'Carousel' : label(platform, p.format)
  return (
    <>
      <button className="platform-trigger" type="button" onClick={choose}
        title="Change platform and size" aria-haspopup="dialog"
        aria-label={'Change platform and size · ' + name + ' · ' + w + ' × ' + h}>
        <Badge name={platform} />
        <span>{name}</span>
        {platform !== 'Other' && <em>{kind}</em>}
        <ChevronDown />
      </button>
      <i className="pe-sep" />
      <small className="platform-size">{w} × {h} px</small>
    </>
  )
}
export type Target = { platform: Platform; format: Format }
export function PlatformSettings({ value, set, apply, pages }: {
  value: Target
  set: (v: Target) => void
  apply: () => void
  pages: number
}) {
  const { platform, format } = value
  const common = preferred[platform]
  const sizes = [...common, ...(Object.keys(formats) as Format[]).filter(f => !common.includes(f))]
  return (
    <div className="platform-settings">
      <label>
        Platform
        <span className="platform-select">
          <Badge name={platform} />
          <select aria-label="Design platform" value={platform} onChange={e => {
            const next = e.target.value as Platform
            set({ platform: next, format: suggestedFormat(next, format) })
          }}>
            {platforms.map(name => <option value={name} key={name}>{name === 'Other' ? 'Other platform' : name}</option>)}
          </select>
          <ChevronDown />
        </span>
      </label>
      <div className="platform-dimensions" role="group" aria-label="Canvas sizes">
        <strong>{platform === 'Other' ? 'All sizes' : 'For ' + platform}</strong>
        {sizes.map((size, idx) => {
          const [w, h] = formats[size]
          return (
            <div key={size}>
              {idx === common.length && <strong>Other sizes</strong>}
              <button type="button" className="format" data-size={size} aria-pressed={size === format}
                onClick={() => set({ platform, format: size })}>
                <i><span style={{width: 20*w/Math.max(w,h), height:20*h/Math.max(w,h)}} /></i>
                <b>{label(platform, size)}</b>
                <small>{w} × {h}</small>
                {size === format && <Check />}
              </button>
            </div>
          )
        })}
      </div>
      <p>Changes the design only. Choose publishing accounts in Planner.</p>
      <footer>
        <button className="gold" type="button" onClick={apply}>
          Apply to {pages === 1 ? 'design' : pages + ' pages'}
        </button>
      </footer>
    </div>
  )
}
