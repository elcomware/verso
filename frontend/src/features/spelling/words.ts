export type Language = 'en' | 'fr'
export type Word = { from: number; to: number; text: string; key: string }

// Skip links, emails, handles, hashtags and mixed identifiers as whole tokens.
// Preserve original offsets even when an accent uses two Unicode code points.
const token = /(?:https?:\/\/|www\.)\S+|[\p{L}\p{M}\w.+-]+@[^\s@]+|[@#]?[\p{L}\p{M}\p{N}_]+(?:[-’'ʼ][\p{L}\p{M}]+)*/giu
export function paragraphWords(text: string, at: number, known: (key: string) => boolean) {
  const start = at > 0 ? text.lastIndexOf('\n', at - 1) + 1 : 0
  const stop = text.indexOf('\n', at)
  const words: Word[] = []
  for (const match of text.slice(start, stop < 0 ? undefined : stop).matchAll(token)) {
    const value = match[0], from = start + match.index
    if (value.length < 2 || value.length > 48 || /[#@.:\p{N}_]/u.test(value) || /^\p{Lu}{2,4}$/u.test(value)) continue
    const key = value.normalize('NFC').replace(/[’ʼ]/g, "'").toLowerCase()
    if (known(key) || key.includes('-') && key.split('-').every(known)) continue
    words.push({ from, to: from + value.length, text: value, key })
  }
  return words
}
