import { id } from '../model.ts'

export type Block = {
  id: string
  kind: 'paragraph' | 'h2' | 'h3' | 'list' | 'quote' | 'image' | 'button'
  text: string
  url?: string
  alt?: string
  caption?: string
}

export const articleKinds: Block['kind'][] = ['paragraph', 'h2', 'h3', 'list', 'quote', 'image', 'button']
export const articleLimit = 200
export const makeBlock = (kind: Block['kind']): Block => ({ id: id(), kind, text: '' })

export function moveBlock(blocks: Block[], from: number, to: number): Block[] {
  if (!blocks[from] || !blocks[to] || from === to) return blocks
  const next = [...blocks]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

// Only export explicit public web links. Never fetch the address or insert
// external images into the Studio preview.
export function articleURL(value?: string): boolean {
  const link = value?.trim()
  if (!link || !/^https:\/\/[^/]/i.test(link) || /[\p{Cc}\s\\<>"\u007f]/u.test(link)) return false
  const utf8 = new TextEncoder()
  if (utf8.encode(link).length > 2048 || /%(?![a-f0-9]{2})/i.test(link)) return false
  try {
    const url = new URL(link)
    const authority = link.slice(8).split(/[/?#]/)[0]
    if (url.username || url.password || /[@%]/.test(authority) || authority.endsWith(':') || url.port === '0')
      return false
    const parts = authority.split(':')[0].split('.')
    const suffix = parts.at(-1)!.toLowerCase()
    return (
      parts.length > 1 && /^\p{Letter}/u.test(suffix) && suffix !== 'localhost' && suffix !== 'local' &&
      !/^[0-9.]+$/.test(url.hostname) &&
      parts.every((part) =>
        utf8.encode(part).length <= 63 &&
        /^[\p{Letter}\p{Decimal_Number}](?:[\p{Letter}\p{Decimal_Number}-]*[\p{Letter}\p{Decimal_Number}])?$/u.test(part),
      )
    )
  } catch {
    return false
  }
}

type Span = { kind: 'plain' | 'bold' | 'italic' | 'link'; text: string; url?: string }

// Intentionally narrow formatting. Markup cannot introduce arbitrary tags or
// nested links. Unsafe or unfinished links remain the author's literal text.
export function articleSpans(value: string): Span[] {
  const spans: Span[] = []
  const pattern = /\*\*([^*\n]+)\*\*|\*([^*\n]+)\*|\[([^\[\]\n]+)\]\(([^()\s]+)\)/g
  let end = 0
  for (const match of value.matchAll(pattern)) {
    if (match.index > end) spans.push({ kind: 'plain', text: value.slice(end, match.index) })
    if (match[1]) spans.push({ kind: 'bold', text: match[1] })
    else if (match[2]) spans.push({ kind: 'italic', text: match[2] })
    else if (articleURL(match[4])) spans.push({ kind: 'link', text: match[3], url: match[4] })
    else spans.push({ kind: 'plain', text: match[0] })
    end = match.index + match[0].length
  }
  if (end < value.length) spans.push({ kind: 'plain', text: value.slice(end) })
  return spans
}

export function articleIssue(blocks: Block[], fr: boolean): string {
  const t = (en: string, french: string) => fr ? french : en
  if (!blocks.length) return t('Add a block to the article.', 'Ajoutez un bloc à l’article.')
  if (blocks.length > articleLimit) return t('Use up to 200 blocks.', 'Limitez l’article à 200 blocs.')
  const ids = new Set<string>()
  for (const [index, block] of blocks.entries()) {
    const prefix = t('Block ', 'Bloc ') + (index + 1) + ' · '
    if (!articleKinds.includes(block.kind) || !/^[A-Za-z0-9_-]{1,64}$/.test(block.id) || ids.has(block.id))
      return prefix + t('Recreate this block.', 'Recréez ce bloc.')
    ids.add(block.id)
    if (block.kind !== 'image' && !block.text.trim())
      return prefix + t('Add text or remove the empty block.', 'Ajoutez du texte ou supprimez le bloc vide.')
    if (Array.from(block.text).length > 16000)
      return prefix + t('Split this text into shorter blocks.', 'Répartissez ce texte en blocs plus courts.')
    if ((block.kind === 'image' || block.kind === 'button') && !articleURL(block.url))
      return prefix + t('Enter a public HTTPS address.', 'Saisissez une adresse HTTPS publique.')
    if (block.kind === 'image') {
      if (!block.alt?.trim())
        return prefix + t('Describe this image for screen readers.', 'Décrivez l’image pour les lecteurs d’écran.')
      if ([block.alt, block.caption || ''].some((value) => Array.from(value).length > 1000))
        return prefix + t('Limit each image field to 1,000 characters.', 'Limitez chaque champ de l’image à 1 000 caractères.')
    }
  }
  return ''
}

export const articleLines = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean)

function escape(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&#34;').replaceAll("'", '&#39;')
}

function markdown(value: string) {
  // Escape author-supplied markup before adding the supported formatting.
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replace(/[\\\u0060*_[\]~|]/g, '\\$&')
    .replace(/^([ \t]*)(#{1,6}|[-+=])(?=\s|$)/gm, '$1\\$2')
    .replace(/^([ \t]*[0-9]{1,9})([.)])(?=\s|$)/gm, '$1\\$2')
    .replaceAll('\n', '  \n')
}

const mdURL = (url: string) => url.replaceAll('(', '%28').replaceAll(')', '%29').replaceAll('&', '&amp;')
type Format = 'html' | 'text' | 'markdown'

function link(label: string, url: string, format: Format) {
  if (!articleURL(url)) return format === 'html' ? escape(label) : format === 'markdown' ? markdown(label) : label
  if (format === 'html') return '<a href="' + escape(url) + '">' + escape(label) + '</a>'
  if (format === 'markdown') return '[' + markdown(label) + '](' + mdURL(url) + ')'
  return label + ' (' + url + ')'
}

function inline(value: string, format: Format) {
  return articleSpans(value).map(({ kind, text, url }) => {
    if (kind === 'link') return link(text, url!, format)
    if (format === 'text') return text
    if (format === 'markdown') {
      const marker = kind === 'bold' ? '**' : kind === 'italic' ? '*' : ''
      return marker + markdown(text) + marker
    }
    const safe = escape(text).replaceAll('\n', '<br>')
    if (kind === 'bold') return '<strong>' + safe + '</strong>'
    if (kind === 'italic') return '<em>' + safe + '</em>'
    return safe
  }).join('')
}

function render(block: Block, format: Format): string {
  const raw = block.text.trim()
  const url = block.url?.trim() || ''
  const html = format === 'html'
  const md = format === 'markdown'
  if (block.kind === 'image') {
    const alt = block.alt?.trim() || ''
    const caption = block.caption?.trim() || ''
    if (!articleURL(url)) return ''
    if (html) return '<figure><img src="' + escape(url) + '" alt="' + escape(alt) + '">' +
      (caption ? '<figcaption>' + escape(caption) + '</figcaption>' : '') + '</figure>'
    if (md) return '![' + markdown(alt) + '](' + mdURL(url) + ')' + (caption ? '\n\n' + markdown(caption) : '')
    return [alt, url, caption].filter(Boolean).join('\n')
  }
  if (!raw) return ''
  if (block.kind === 'button') {
    const content = link(raw, url, format)
    return html ? '<p>' + content + '</p>' : content
  }
  if (block.kind === 'list') {
    const items = articleLines(raw).map((line) => inline(line, format))
    if (html) return '<ul>' + items.map((item) => '<li>' + item + '</li>').join('') + '</ul>'
    return items.map((item) => (md ? '- ' : '• ') + item).join('\n')
  }
  const content = inline(raw, format)
  switch (block.kind) {
    case 'h2': return html ? '<h2>' + content + '</h2>' : md ? '## ' + content : content
    case 'h3': return html ? '<h3>' + content + '</h3>' : md ? '### ' + content : content
    case 'quote':
      if (html) return '<blockquote><p>' + content + '</p></blockquote>'
      return md ? content.replace(/^/gm, '> ') : '“' + content + '”'
    case 'paragraph': return html ? '<p>' + content + '</p>' : content
    default: return ''
  }
}

function exportBlocks(blocks: Block[], format: Format) {
  return blocks.map((block) => render(block, format)).filter(Boolean).join(format === 'html' ? '\n' : '\n\n')
}

export const htmlBody = (blocks: Block[]) => exportBlocks(blocks, 'html')
export const textBody = (blocks: Block[]) => exportBlocks(blocks, 'text')
export const markdownBody = (blocks: Block[]) => exportBlocks(blocks, 'markdown')
