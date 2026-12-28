import { createSpeller } from '../../verso-agent/index.ts'
import type { Language } from './words.ts'

export const maxWords = 500
export const wordKey = (workspace: string, lang: Language) => workspace + '.spelling.' + lang
export const checkKey = (workspace: string) => workspace + '.proofing.v1'
export const changed = 'verso:writing-preference'

// Use the same comparison as paragraphWords. A dictionary entry is a single
// lexical token. Never persist surrounding text, handles, URLs or addresses.
export function term(value: string) {
  if (value.length > 128) return ''
  const key = value.trim().normalize('NFC').replace(/[’ʼ]/g, "'").toLowerCase()
  return key.length >= 2 && key.length <= 48 &&
    /^\p{L}[\p{L}\p{M}]*(?:[-']\p{L}[\p{L}\p{M}]*)*$/u.test(key) ? key : ''
}

// null is an empty store. undefined means the device denied access.
export type Snapshot = string | null | undefined
export function snapshot(key: string): Snapshot {
  try { return localStorage.getItem(key) } catch { return undefined }
}
export function decode(text: Snapshot): string[] | undefined {
  if (text === null) return []
  if (text === undefined || text.length > 150000) return undefined
  try {
    const entries: unknown = JSON.parse(text)
    if (!Array.isArray(entries) || entries.length > maxWords) return undefined
    const words = new Set<string>()
    for (const value of entries) {
      const word = typeof value === 'string' ? term(value) : ''
      if (!word) return undefined
      words.add(word)
    }
    return Array.from(words)
  } catch { return undefined }
}
export function remembered(key: string): string[] {
  return decode(snapshot(key)) ?? []
}

export function savePreference(key: string, value: string | null, expected: Snapshot) {
  try {
    if (expected === undefined || !key) return false
    const current = localStorage.getItem(key)
    if (current !== expected) return false
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
    window.dispatchEvent(new CustomEvent(changed, { detail: key }))
    return true
  } catch { return false }
}
export function saveWords(key: string, words: string[], expected: Snapshot) {
  if (words.length > maxWords || words.some(w => !term(w))) return false
  const next = Array.from(new Set(words.map(term)))
  return savePreference(key, next.length ? JSON.stringify(next) : null, expected)
}

// Build a small private index for this open review only. The main language
// bank and its suggestion cache must never learn a workspace's words.
export function personalSpeller(words: string[], lang: Language) {
  if (!words.length) return undefined
  const forms = lang === 'fr' ? words : words.flatMap(w => [w, w + "'s"])
  return createSpeller(forms, lang)
}
