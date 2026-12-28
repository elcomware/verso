import type { Locale, Page } from '../projects/model.ts'

// Editorial suggestions for concise writing. The actual publishing service
// makes its own decisions and may count links or emoji differently.
export const writingTargets = {
  Instagram: 300,
  Facebook: 500,
  LinkedIn: 900,
  TikTok: 150,
  YouTube: 800,
  X: 240,
  Pinterest: 300,
  Threads: 350,
  WhatsApp: 140,
  Bluesky: 260,
  Mastodon: 400,
  Snapchat: 100,
}
type Channel = Lowercase<keyof typeof writingTargets>
export const channels = Object.keys(writingTargets).map((name) => ({
  id: name.toLowerCase() as Channel,
  name,
  target: writingTargets[name as keyof typeof writingTargets],
}))
export type PostCaptions = Partial<Record<Channel, string>>
export type ChannelCaptions = Partial<Record<Locale, PostCaptions>>
export type ApprovedTerm = { kind: 'hashtag' | 'mention' | 'cta' | 'link'; value: string }
export const maxTerms = 50

export function channelFor(name?: string) {
  return channels.find(({ id }) => id === name?.toLowerCase())
}

export function writingCount(text: string, channel?: string) {
  const count = Array.from(text).length
  const target = channelFor(channel)?.target ?? 500
  return { count, target, over: count > target }
}

export function validChannelCaptions(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || !Object.keys(value).length)
    return false
  return Object.entries(value).every(
    ([lang, entries]) =>
      (lang === 'en' || lang === 'fr') &&
      !!entries &&
      typeof entries === 'object' &&
      !Array.isArray(entries) &&
      Object.keys(entries).length > 0 &&
      Object.entries(entries).every(
        ([channel, text]) =>
          channelFor(channel)?.id === channel && typeof text === 'string' && text.length <= 4000,
      ),
  )
}

export function writeChannel(page: Page, lang: Locale, channel: Channel, text?: string): Partial<Page> {
  const next = { ...page.channelCaptions }
  const entries = { ...next[lang] }
  if (text === undefined) delete entries[channel]
  else entries[channel] = text
  if (Object.keys(entries).length) next[lang] = entries
  else delete next[lang]
  return { channelCaptions: Object.keys(next).length ? next : undefined }
}

export function validTerm(term: ApprovedTerm) {
  if (!term || typeof term !== 'object' || Object.keys(term).length !== 2) return false
  const { kind, value } = term
  if (
    typeof value !== 'string' ||
    !value ||
    value.trim() !== value ||
    /[\p{Cc}\p{Zl}\p{Zp}]/u.test(value)
  )
    return false
  switch (kind) {
    case 'hashtag':
      return value.length <= 80 && /^#[\p{L}\p{N}_][\p{L}\p{M}\p{N}_]*$/u.test(value)
    case 'mention':
      return value.length <= 128 && /^@[\p{L}\p{N}_][\p{L}\p{M}\p{N}_.-]*(?:@[a-z\d.-]+)?$/iu.test(value)
    case 'cta':
      return value.length <= 240
    case 'link':
      // Plain HTTPS web links only, with no user information, port or local scheme.
      return (
        value.length <= 1024 &&
        /^https:\/\/(?:[a-z\d](?:[a-z\d-]{0,61}[a-z\d])?\.)+[a-z]{2,63}(?:[/?#][^\s\\]*)?$/i.test(value)
      )
    default:
      return false
  }
}

export function validApprovedCopy(items: unknown) {
  if (!Array.isArray(items) || !items.length || items.length > maxTerms || !items.every(validTerm))
    return false
  return new Set(items.map((t) => t.value)).size === items.length
}
