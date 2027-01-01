import { validRecording } from './recording.ts'
import type { PrintBlock } from './bookDesign.ts'
import { validRichStyle, type RichRun } from '../typography/richStyle.ts'
import { displayMath } from './articleMath.ts'
import { id } from '../projects/model.ts'

export type BlockGroup = { id: string; name: string }
export type Block = {
  groups?: BlockGroup[]
  print?: PrintBlock
  id: string
  kind: 'paragraph' | 'h2' | 'h3' | 'list' | 'quote' | 'image' | 'button'
    | 'ordered' | 'callout' | 'table' | 'equation' | 'divider' | 'pagebreak' | 'video' | 'audio'
  rich?: boolean
  runs?: RichRun[]
  align?: 'left' | 'center' | 'right' | 'justify'
  font?: 'sans' | 'serif' | 'mono'
  size?: number
  leading?: number
  tone?: 'info' | 'note' | 'success' | 'warning'
  cells?: string[][]
  src?: string
  featured?: boolean
  placement?: 'wide' | 'left' | 'right' | 'behind' | 'front'
  text: string
  url?: string
  alt?: string
  caption?: string
  transcript?: string
}

export const articleKinds: Block['kind'][] = ['paragraph', 'h2', 'h3', 'list', 'ordered', 'quote', 'callout',
  'image', 'video', 'audio', 'table', 'equation', 'button', 'divider', 'pagebreak']
export const articleLimit = 200
export const bookLimit = 1200
export const makeBlock = (kind: Block['kind']): Block => ({
  id: id(), kind, text: '',
  ...(kind === 'table' && { cells: Array.from({ length: 3 }, () => ['', '', '']) }),
})

export function moveBlock(blocks: Block[], from: number, to: number): Block[] {
  if (!blocks[from] || !blocks[to] || from === to) return blocks
  const next = [...blocks]
  next.splice(to, 0, ...next.splice(from, 1))
  return next
}

// Only export explicit public web links. Never fetch the address or insert
// external images into the Verso preview.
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

export function articleIssue(blocks: Block[], fr: boolean, book=false): string {
  const t = (en: string, french: string) => fr ? french : en
  if (!blocks.length) return t('Add a block to the article.', 'Ajoutez un bloc à l’article.')
  const limit=book?bookLimit:articleLimit
  if (blocks.length > limit) return t('Use up to '+limit+' blocks.', 'Limitez le document à '+limit+' blocs.')
  const ids = new Set<string>()
  for (const [index, block] of blocks.entries()) {
    const prefix = t('Block ', 'Bloc ') + (index + 1) + ' · '
    if (!articleKinds.includes(block.kind) || !/^[A-Za-z0-9_-]{1,64}$/.test(block.id) || ids.has(block.id))
      return prefix + t('Recreate this block.', 'Recréez ce bloc.')
    ids.add(block.id)
    if (!validLayout(block)) return prefix + t('Check formatting and media.', 'Vérifiez la mise en forme et les médias.')
    if (block.featured && blocks.some((b, i) => i < index && b.featured))
      return prefix + t('Choose only one featured image.', 'Choisissez une seule image à la une.')
    if (block.kind === 'table' && !block.cells?.some(row => row.some(v => v.trim())))
      return prefix + t('Add content to the table.', 'Remplissez le tableau.')
    if (!['image', 'video', 'audio', 'table', 'divider', 'pagebreak'].includes(block.kind) && !block.text.trim())
      return prefix + t('Add text or remove the empty block.', 'Ajoutez du texte ou supprimez le bloc vide.')
    if (Array.from(block.text).length > 16000)
      return prefix + t('Split this text into shorter blocks.', 'Répartissez ce texte en blocs plus courts.')
    if (['image', 'video', 'audio', 'button'].includes(block.kind) &&
        !(block.src && !block.url) && !articleURL(block.url))
      return prefix + t('Enter a public HTTPS address.', 'Saisissez une adresse HTTPS publique.')
    if (block.kind === 'video' || block.kind === 'audio') {
      if (!block.alt?.trim()) return prefix + t('Add a media title.', 'Ajoutez un titre au média.')
    }
    if (block.kind === 'image') {
      if (!block.alt?.trim())
        return prefix + t('Describe this image for screen readers.', 'Décrivez l’image pour les lecteurs d’écran.')
      if ([block.alt, block.caption || ''].some((value) => Array.from(value).length > 1000))
        return prefix + t('Limit each image field to 1,000 characters.', 'Limitez chaque champ de l’image à 1 000 caractères.')
    }
  }
  return ''
}

function escape(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&#34;').replaceAll("'", '&#39;')
}

export function markdown(value: string) {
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


export const textKinds = ['paragraph','h2','h3','list','ordered','quote','callout']
export const fonts = { sans: 'Arial,sans-serif', serif: 'Georgia,serif', mono: 'monospace' }
export const tones = { info:['#ecf4ff','#2965aa'], note:['#f1eeff','#6b51b0'], success:['#e6f5ee','#137652'], warning:['#fff4db','#945207'] }
export const mediaKinds = ['image','audio','video']
const range = (v: number | undefined, min: number, max: number) => v === undefined || (typeof v === 'number' && Number.isInteger(v) && min <= v && v <= max)
const opt = (v: unknown, choices: string[]) => v === undefined || (typeof v === 'string' && choices.includes(v))
export function validPhoto(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 614400 &&
    value.startsWith('data:image/jpeg;base64,/9j/') && /^[A-Za-z0-9+/]+={0,2}$/.test(value.slice(23)) &&
    value.slice(23).length % 4 === 0
}
export function validGroups(groups: BlockGroup[] | undefined) {
  return groups === undefined || (Array.isArray(groups) && groups.length <= 4 &&
    groups.every(g=>g && typeof g.id==='string' && /^[a-zA-Z0-9_-]{1,64}$/.test(g.id) &&
      typeof g.name==='string' && g.name.trim() && Array.from(g.name).length<=60 && !/[\p{Cc}]/u.test(g.name) &&
      Object.keys(g).every(k=>k==='name'||k==='id')) && new Set(groups.map(g=>g.id)).size===groups.length)
}
export function validLayout(b: Block) {
  if (!validGroups(b.groups)) return false
  if(b.transcript!==undefined&&(!['audio','video'].includes(b.kind)||typeof b.transcript!=='string'||[...b.transcript].length>16000||
    /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(b.transcript)))return false
  const isText = textKinds.includes(b.kind)
  if (!range(b.size,12,96) || !range(b.leading,100,240) ||
      !opt(b.align,['left','right','justify','center']) || !opt(b.font,Object.keys(fonts)) ||
      !opt(b.tone,Object.keys(tones)) || !opt(b.placement,['left','right','wide','front','behind']) ||
      (b.tone !== undefined && b.kind !== 'callout') ||
      (b.featured !== undefined && typeof b.featured !== 'boolean') ||
      (b.rich !== undefined && typeof b.rich !== 'boolean') ||
      (b.kind !== 'image' && [b.placement,b.featured].some(k => k !== undefined)) ||
      (b.src !== undefined && !(b.kind === 'image' ? validPhoto(b.src) : validRecording(b.kind,b.src))) ||
      (!isText && (b.rich || b.runs !== undefined))) return false
  if (b.kind === 'table') {
    if (!Array.isArray(b.cells) || !b.cells.length || b.cells.length > 20) return false
    const width = b.cells[0]?.length
    if (!width || width > 8 || !b.cells.every(row => Array.isArray(row) && row.length === width &&
      row.every(v => typeof v === 'string' && Array.from(v).length <= 500 && !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v)))) return false
  } else if (b.cells !== undefined) return false
  if (b.runs !== undefined) {
    if (!Array.isArray(b.runs) || b.runs.length > 1000) return false
    let end = 0
    for (const r of b.runs) {
      if (!validRichStyle(r) || !Number.isInteger(r.from) || !Number.isInteger(r.to) ||
          r.from < end || r.to <= r.from || r.to > b.text.length ||
          [r.from,r.to].some(i => /[\udc00-\udfff]/.test(b.text.charAt(i))) ||
          (r.href !== undefined && (typeof r.href !== 'string' || !articleURL(r.href))) ||
          Object.keys(r).some(k => !['from','to','bold','italic','underline','ink','highlight','strike','scale','script','href'].includes(k))) return false
      end = r.to
    }
  }
  return true
}
export function richParts(block: Block, start=0, end=block.text.length) {
  const parts: { value:string; mark?:RichRun }[] = []
  let pos = start
  for (const run of block.runs ?? []) {
    if (run.to <= start || run.from >= end) continue
    if (run.from > pos) parts.push({ value: block.text.slice(pos, run.from) })
    pos = Math.min(end,run.to)
    parts.push({ value: block.text.slice(Math.max(start,run.from),pos), mark:run })
  }
  if (pos < end) parts.push({value:block.text.slice(pos,end)})
  return parts
}
function formatted(b: Block, format: Format, start: number, end: number) {
  if (!b.rich && !b.runs?.length) return inline(b.text.slice(start,end),format)
  return richParts(b,start,end).map(({value,mark:m}) => {
    if (format === 'text') return value + (m?.href ? ' (' + m.href + ')' : '')
    let content = format === 'html' ? escape(value).replaceAll('\n','<br>') : markdown(value)
    if (!m) return content
    if (format === 'markdown') {
      for (const token of [m.strike && '~~',m.italic && '*',m.bold && '**'])
        if (token) content=token+content+token
      if (m.script) content=(m.script==='super'?'^':'_')+'{'+content+'}'
      return m.href ? '['+content+']('+mdURL(m.href)+')' : content
    }
    for (const tag of [m.script === 'super' ? 'sup' : m.script, m.strike && 's',m.underline && 'u',m.italic && 'em',m.bold && 'strong'])
      if (tag) content='<'+tag+'>'+content+'</'+tag+'>'
    const css=[m.ink && 'color:'+m.ink,m.highlight && 'background-color:'+m.highlight,m.scale && 'font-size:'+m.scale+'%'].filter(Boolean).join(';')
    if (css) content='<span style="'+css+'">'+content+'</span>'
    return m.href ? '<a href="'+escape(m.href.trim())+'">'+content+'</a>' : content
  }).join('')
}
export const photoName = (b:Block) => b.kind === 'audio' ? 'audio-'+b.id+'.wav' :
  b.kind === 'video' ? 'video-'+b.id+'.mp4' : (b.featured ? 'featured-' : 'image-') + b.id + '.jpg'
type Output = 'site' | 'package' | 'book' | 'book-static'
function render(b: Block, format: Format, output:Output, includeTranscripts=true): string {
  if (!validLayout(b)) return ''
  const raw = b.text.trim(), url=b.url?.trim() || ''
  const html = format === 'html', md = format === 'markdown'
  const attrs = (extra = '') => {
    const css = [b.align && 'text-align:'+b.align, b.font && 'font-family:'+fonts[b.font],
      b.size && 'font-size:'+b.size+'px',b.leading && 'line-height:'+b.leading+'%',extra].filter(Boolean).join(';')
    return css ? ' style="'+css+'"' : ''
  }
  if (b.kind === 'divider' || b.kind === 'pagebreak')
    return html ? b.kind==='divider' ? '<hr>' : '<hr style="break-after:page">' : '---'
  if (b.kind === 'table' && b.cells) {
    const [head,...body]=b.cells
    const row = (r:string[],heading=false) => '<tr>'+r.map(v => (heading?'<th scope="col">':'<td>')+
      escape(v).replaceAll('\n','<br>')+(heading?'</th>':'</td>')).join('')+'</tr>'
    if (html) return '<table'+attrs()+'><thead>'+row(head,true)+'</thead><tbody>'+body.map(r=>row(r)).join('')+'</tbody></table>'
    if (!md) return b.cells.map(r => r.join('\t')).join('\n')
    return [head,head.map(()=>'---'),...body].map(r=>'| '+r.map(v=>markdown(v.replaceAll('\n',' '))).join(' | ')+' |').join('\n')
  }
  if (b.kind === 'equation') return html ? displayMath(raw) : md ? '$$\n'+markdown(raw).replaceAll('\\\\','\\')+'\n$$' : raw
  if (mediaKinds.includes(b.kind)) {
    const photo = b.kind === 'image'
    const spoken = !photo&&includeTranscripts?b.transcript?.trim():''
    const transcript = spoken ? (html ? '<div class="media-transcript" style="white-space:pre-wrap">'+escape(spoken)+'</div>' : '\n\n'+(md?markdown(spoken):spoken)) : ''
    const offline = output==='book' || output==='book-static'
    const src = b.src && output!=='site' ? (offline ? b.src : photoName(b)) : articleURL(url) ? url : ''
    const alt=b.alt?.trim() || '', caption=b.caption?.trim() || ''
    if (!src && !b.src) return ''
    if (output==='book-static' && !photo) {
      const label = [alt, b.src ? '' : url, caption].filter(Boolean).join(' · ')
      return (html ? '<p>'+escape(label)+'</p>' : md ? markdown(label) : label)+transcript
    }
    if (!src || (offline && !b.src)) {
      const label = [alt, src || photoName(b), caption].filter(Boolean).join(' · ')
      return (html ? '<p>'+escape(label)+'</p>' : md ? markdown(label) : label)+transcript
    }
    if (!html) return (md ? (photo?'!':'')+'['+markdown(alt)+']('+mdURL(src)+')'+(caption?'\n\n'+markdown(caption):'') :
      [alt,src,caption].filter(Boolean).join('\n'))+transcript
    let css = '', cap = ''
    if (b.placement === 'left' || b.placement === 'right')
      css = 'float:'+b.placement+';width:42%;margin:'+(b.placement==='left'?'0 1.5em 1em 0':'0 0 1em 1.5em')
    if (b.placement==='behind') {
      css='position:relative;margin:1em 0'
      cap=' style="position:absolute;bottom:0;left:0;right:0;color:white;background:#142622d9;padding:1em"'
    }
    if (b.placement==='front') css='text-align:center;width:70%;margin:1em auto'
    const m = photo ? '<img src="'+escape(src)+'" alt="'+escape(alt)+'"'+(b.placement?' style="width:100%;height:auto"':'')+'>' :
      '<'+b.kind+' controls preload="none" src="'+escape(src)+'" aria-label="'+escape(alt)+'">'+escape(alt)+'</'+b.kind+'>'
    return '<figure'+attrs(css)+'>'+m+(caption ? '<figcaption'+cap+'>'+escape(caption)+'</figcaption>' : '')+'</figure>'+transcript
  }
  if (!raw) return ''
  if (b.kind==='button') {
    const content=link(raw,url,format)
    return html?'<p>'+content+'</p>':content
  }
  if (b.kind==='list'||b.kind==='ordered') {
    const items:string[]=[]
    let off=0
    for (const line of b.text.split('\n')) {
      const begin=off+line.length-line.trimStart().length
      if (line.trim()) items.push(formatted(b,format,begin,off+line.trimEnd().length))
      off+=line.length+1
    }
    const tag=b.kind==='list'?'ul':'ol'
    if (html) return '<'+tag+attrs()+'>'+items.map(item=>'<li>'+item+'</li>').join('')+'</'+tag+'>'
    return items.map((item,i)=>(tag==='ol'? (i+1)+'. ' : md?'- ':'• ')+item).join('\n')
  }
  const value=formatted(b,format,b.text.length-b.text.trimStart().length,b.text.trimEnd().length)
  if (b.kind==='quote') return html?'<blockquote'+attrs()+'><p>'+value+'</p></blockquote>':md?value.replace(/^/gm,'> '):'“'+value+'”'
  if (b.kind==='callout') {
    const tone=b.tone || 'info',[paper,ink]=tones[tone]
    return html?'<aside data-tone="'+tone+'"'+attrs('background-color:'+paper+';border-left:4px solid '+ink+';padding:1em')+'><p>'+value+'</p></aside>':
      (md?'> ':'')+'['+tone.toUpperCase()+'] '+value
  }
  const tag=b.kind==='h2'||b.kind==='h3'?b.kind:'p'
  return html ? '<'+tag+attrs()+'>'+value+'</'+tag+'>' : (md && tag==='h2'?'## ':md && tag==='h3'?'### ':'')+value
}
function exportBlocks(blocks: Block[], format: Format, output: Output = 'site',includeTranscripts=true) {
  return blocks.map(b=>render(b,format,output,includeTranscripts)).filter(Boolean).join(format==='html'?'\n':'\n\n')
}
export const htmlBody = (blocks: Block[], output:Output='site',includeTranscripts=true) => exportBlocks(blocks,'html',output,includeTranscripts)
export const textBody = (blocks: Block[], output:Output='site') => exportBlocks(blocks,'text',output)
export const markdownBody = (blocks: Block[], output:Output='site') => exportBlocks(blocks,'markdown',output)
