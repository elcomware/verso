import { withCorrection } from './correction.ts'
import type { Language, Word } from './words.ts'

const input = (el: HTMLElement): el is HTMLInputElement | HTMLTextAreaElement =>
  el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement

// Authoring surfaces only. Exclude account, billing, search, URLs and settings
// even if their browser controls also happen to be single-line text inputs.
export function writingField(el: EventTarget | null): el is HTMLElement {
  if (!(el instanceof HTMLElement) || el.closest('[inert],[aria-readonly=true],[aria-disabled=true]')) return false
  if (!input(el)) return el.isContentEditable && el.matches('.ab-field,.sv-copy,.direct-copy')
  if (el.readOnly || el.matches(':disabled,[data-private-source]') || el.autocomplete && el.autocomplete !== 'off') return false
  if (el instanceof HTMLInputElement && el.type !== 'text') return false
  if (el.closest('.cw-inner,.bc-field,.bc-layers,.ab-media,.g-label,.vo-data')) return true
  return el instanceof HTMLTextAreaElement && (
    !!el.closest('.ab-editor,.sv-field,.sv-publish,.wr-social-caption,.pe-inspect,.pm-text,.post-copy,.cc-row,.ep-label,.ep-variant,.g-dialog') ||
    !!el.parentElement?.nextElementSibling?.matches('.cap-format')
  )
}

export function fieldLanguage(el: HTMLElement, fallback: Language): Language {
  const source = el.closest('[lang]:not(html)')?.getAttribute('lang')?.split('-')[0].toLowerCase()
  return source === 'fr' || source === 'en' ? source : fallback
}

type Selection = { from: number; to: number; backward: boolean }
export type Snapshot = Selection & { value: string }
const read = (el: HTMLElement) => input(el) ? el.value : el.textContent ?? ''
export function snapshot(el: HTMLElement): Snapshot {
  const value = read(el)
  if (input(el)) return { value, from: el.selectionStart ?? 0, to: el.selectionEnd ?? 0, backward: el.selectionDirection === 'backward' }
  const selection = window.getSelection()
  const range = selection?.rangeCount ? selection.getRangeAt(0) : null
  if (!range || !el.contains(range.commonAncestorContainer)) return { value, from: 0, to: 0, backward: false }
  const prefix = range.cloneRange()
  prefix.selectNodeContents(el)
  prefix.setEnd(range.startContainer, range.startOffset)
  const from = prefix.toString().length
  return { value, from, to: from + range.toString().length,
    backward: selection?.anchorNode === range.endContainer && selection.anchorOffset === range.endOffset }
}

export function restore(el: HTMLElement, { from, to, backward }: Selection) {
  if (!el.isConnected || !writingField(el)) return
  el.focus({ preventScroll: true })
  if (input(el)) return el.setSelectionRange(from, to, backward ? 'backward' : 'forward')
  const point = (n: number): [Node, number] => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const len = node.textContent?.length ?? 0
      if (n <= len) return [node, n]
      n -= len
    }
    return [el, el.childNodes.length]
  }
  window.getSelection()?.setBaseAndExtent(...point(backward ? to : from), ...point(backward ? from : to))
}

export function correct(el: HTMLElement, saved: Snapshot, word: Word, replacement: string) {
  const { from, to } = word
  const before = saved.value
  const after = before.slice(0, from) + replacement + before.slice(to)
  const cap = input(el) ? el.maxLength : el.matches('.ab-field') ? 16000 : 4000
  if (!el.isConnected || !writingField(el) || read(el) !== before ||
      (cap >= 0 && after.length > cap)) return false
  restore(el, { from, to, backward: false })
  // Native insertion dispatches input through the editor's own history and
  // formatting code. Never overwrite innerHTML, textContent or React state.
  try {
    withCorrection({ before, after, from, to }, () => document.execCommand('insertText', false, replacement))
  } catch {
    restore(el, saved)
    return false
  }
  if (read(el) !== after) {
    restore(el, saved)
    return false
  }
  const move = (n: number) => n <= from ? n : n >= to ? n + replacement.length - (to - from)
    : Math.min(from + replacement.length, n)
  const selection = { from: move(saved.from), to: move(saved.to), backward: saved.backward }
  // Native controls are ready now. Waiting a frame can overwrite the author's
  // next selection. Only a rich editor needs to repaint controlled text nodes.
  if (input(el)) restore(el, selection)
  else requestAnimationFrame(() => {
    if (el === document.activeElement && read(el) === after) restore(el, selection)
  })
  return true
}
