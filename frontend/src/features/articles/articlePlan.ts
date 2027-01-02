import { articleFormat, isArticleFormat, reminderUID } from '../projects/fileFormats.ts'
import { validBookLayout, validPrint, type BookLayout } from './bookDesign.ts'
import { expandSchedule, initialRule, wallInZone } from '../planner/socialSchedule.ts'
import { id } from '../projects/model.ts'
import { channelFor, type PostCaptions } from '../publishing/copy.ts'
import { validGroups, articleLimit, bookLimit, makeBlock, articleKinds, articleURL, articleIssue, type Block } from './articleText.ts'

export type ArticleKind = 'article' | 'book'
export type ArticleLocale = 'en' | 'fr'
export type EditorialComment = {id:string;blockId:string;revision:number;created:number;anchor:string;text:string;state:'open'|'resolved'}
export type EditorialDetails = {author?:string;category?:string;date?:string;tags?:string[];notes?:string;comments?:EditorialComment[];socialCaptions?:PostCaptions}
// Missing network uses the article excerpt. An explicit empty string is a
// genuine private override, not a signal to fall back to public CMS copy.
export function validArticleCaptions(value:unknown):value is PostCaptions {
  if(!value||typeof value!=='object'||Array.isArray(value))return false
  const entries=Object.entries(value)
  return entries.length>0&&entries.length<=12&&entries.every(([network,text])=>
    channelFor(network)?.id===network&&typeof text==='string'&&[...text].length<=4000&&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(text))
}
export function writeArticleCaption(details:EditorialDetails|undefined,network:keyof PostCaptions,text?:string):EditorialDetails|undefined {
  const next={...details}
  const captions={...details?.socialCaptions}
  if(text===undefined)delete captions[network]
  else captions[network]=text
  if(Object.keys(captions).length)next.socialCaptions=captions
  else delete next.socialCaptions
  return Object.keys(next).length?next:undefined
}
const commentId=(value:unknown)=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(value)
export function validEditorialComments(value:unknown):value is EditorialComment[] {
  if(!Array.isArray(value)||value.length>100)return false
  const field=(v:unknown,max:number)=>typeof v==='string'&&[...v].length<=max&&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/.test(v)
  const ids=new Set<string>()
  return value.every((c:EditorialComment)=>{
    if(!c||typeof c!=='object'||Array.isArray(c)||Object.keys(c).some(k=>!['id','blockId','revision','created','anchor','text','state'].includes(k))||
      !commentId(c.id)||!commentId(c.blockId)||ids.has(c.id)||!Number.isSafeInteger(c.revision)||c.revision<0||
      !Number.isSafeInteger(c.created)||c.created<=0||!field(c.anchor,160)||!field(c.text,1200)||!c.text.trim()||
      !['open','resolved'].includes(c.state))return false
    ids.add(c.id);return true
  })
}
export function validEditorial(value:unknown):value is EditorialDetails {
  if(!value||typeof value!=='object'||Array.isArray(value))return false
  const d=value as EditorialDetails
  if(Object.keys(d).some(k=>!['author','category','date','tags','notes','comments','socialCaptions'].includes(k)))return false
  const field=(v:unknown,max:number,multi=false)=>v===undefined||typeof v==='string'&&[...v].length<=max&&
    !(multi?/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]/:/[\p{Cc}]/u).test(v)
  if(d.comments!==undefined&&!validEditorialComments(d.comments))return false
  if(d.socialCaptions!==undefined&&!validArticleCaptions(d.socialCaptions))return false
  if(!field(d.author,160)||!field(d.category,100)||!field(d.notes,16000,true)||!field(d.date,10))return false
  if(d.date){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(d.date)||d.date.startsWith('0000'))return false
    const parsed=new Date(d.date+'T00:00:00Z')
    if(!Number.isFinite(+parsed)||parsed.toISOString().slice(0,10)!==d.date)return false
  }
  return d.tags===undefined||Array.isArray(d.tags)&&d.tags.length<=12&&
    d.tags.every(tag=>typeof tag==='string'&&!!tag.trim()&&tag===tag.trim()&&field(tag,60))&&
    new Set(d.tags.map(tag=>tag.toLowerCase())).size===d.tags.length
}
export type Article = {
  id: string
  revision: number
  // Older drafts in the SQLite store and v1 files predate both fields.
  layout?: BookLayout
  editorial?: EditorialDetails
  kind?: ArticleKind
  locale?: ArticleLocale
  title: string
  excerpt: string
  slug: string
  site: string
  cms: 'wordpress' | 'ghost' | 'manual'
  blocks: Block[]
  scheduledAt: string
  zone: string
  status: 'draft' | 'awaiting' | 'queued' | 'confirmed' | 'cancelled'
  updated: string
  by?: string
  receipt?: string
}
export type ArticleRow = Omit<Article, 'blocks'|'editorial'>
export type Act = 'submit' | 'approve' | 'cancel' | 'reopen' | 'confirm' | 'delete'
export const cmsNames = { wordpress: 'WordPress', ghost: 'Ghost', manual: 'Other CMS' }
export function newArticle(zone: string, locale?: ArticleLocale, kind: ArticleKind = 'article'): Article {
  const book = kind === 'book'
  return {
    id: 'v-' + id(),
    revision: 0,
    kind,
    locale,
    title: '',
    excerpt: '',
    slug: '',
    site: '',
    cms: book ? 'manual' : 'wordpress',
    blocks: book ? [makeBlock('h2'), makeBlock('paragraph')] : [makeBlock('paragraph')],
    scheduledAt: '',
    zone,
    status: 'draft',
    updated: '',
  }
}
export function isDue(row: ArticleRow, now: number) {
  return row.kind !== 'book' && row.status === 'queued' && Date.parse(row.scheduledAt) <= now
}
export function displayTime(a: ArticleRow, fr: boolean) {
  if (!a.scheduledAt) return ''
  return new Intl.DateTimeFormat(fr ? 'fr-FR' : 'en-GB', {
    timeZone: a.zone,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(a.scheduledAt))
}
export function resolveTime(wall: string, zone: string, fold: '' | 'earlier' | 'later') {
  return expandSchedule(wall, zone, { ...initialRule, fold }, -Infinity)
}
export function originalTime(a: ArticleRow) {
  if (!a.scheduledAt) return { wall: '', fold: '' as const }
  const at = new Date(a.scheduledAt)
  const wall = wallInZone(at, a.zone)
  const ambiguous = resolveTime(wall, a.zone, '').error === 'fold'
  const first = resolveTime(wall, a.zone, 'earlier').rows[0]
  return {
    wall,
    fold: !ambiguous
      ? ('' as const)
      : first && +first.at === Math.floor(+at / 60000) * 60000
        ? ('earlier' as const)
        : ('later' as const),
  }
}

function utc(ms: number) {
  return new Date(ms).toISOString().slice(0, 19).replace(/[-:]/g, '') + 'Z'
}
// Each folded iCalendar content line is at most 75 UTF-8 octets.
function line(value: string) {
  let length = 0,
    out = ''
  const encoder = new TextEncoder()
  for (const c of value) {
    const size = encoder.encode(c).length
    if (length + size > 75) {
      out += '\r\n '
      length = 1
    }
    out += c
    length += size
  }
  return out
}
export function calendarReminder(a: ArticleRow, fr: boolean, now = Date.now()) {
  const at = Date.parse(a.scheduledAt)
  if (a.kind === 'book' || a.status !== 'queued' || !Number.isFinite(at) || at <= now) throw Error('Schedule first')
  const escape = (s: string) =>
    s
      .replace(/\\/g, '\\\\')
      .replace(/\r\n?|\n/g, '\\n')
      .replace(/([,;])/g, '\\$1')
  const title = escape((fr ? 'Publier · ' : 'Publish · ') + a.title)
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Elcomware//Verso//EN',
    'BEGIN:VEVENT',
    'UID:' + reminderUID(a.id),
    'SEQUENCE:' + a.revision,
    'DTSTAMP:' + utc(now),
    'DTSTART:' + utc(at),
    'DTEND:' + utc(at + 15 * 60000),
    'SUMMARY:' + title,
    'DESCRIPTION:' +
      escape(
        fr
          ? 'Ouvrez le planning de Verso pour publier sur ' + a.site
          : 'Open the Verso planner to publish on ' + a.site,
      ),
    'BEGIN:VALARM',
    'TRIGGER:PT0S',
    'ACTION:DISPLAY',
    'DESCRIPTION:' + title,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ]
    .map(line)
    .join('\r\n')
}

export function articleSite(site: string): boolean {
  return articleURL(site) && !/[?#]/.test(site)
}

function validDocument(a: ArticleRow) {
  return (a.layout===undefined || (a.kind==='book' && validBookLayout(a.layout))) &&
    (a.kind === undefined || a.kind === 'article' || a.kind === 'book') &&
    (a.locale === undefined || a.locale === 'en' || a.locale === 'fr') &&
    (a.kind !== 'book' || (a.cms === 'manual' && !a.site && !a.scheduledAt && !a.slug))
}

// Only carry the editable material to a different installation. Approval
// and queue state belong to the originating workspace and never transfer.
export function articleFile(a: Article) {
  if (!validDocument(a) || (a.editorial!==undefined&&(a.kind==='book'||!validEditorial(a.editorial))) || a.blocks.some(b=>!validGroups(b.groups)||(b.print!==undefined && (a.kind!=='book'||!validPrint(b.print)||(b.print.photoPage&&b.kind!=='image'))))) throw Error('Invalid document')
  if (a.site && !articleSite(a.site)) throw Error('Invalid site')
  return JSON.stringify({
    format: articleFormat,
    kind: a.kind,
    layout: a.layout,
    editorial:a.editorial,
    locale: a.locale,
    title: a.title,
    excerpt: a.excerpt,
    slug: a.slug,
    site: a.site,
    cms: a.cms,
    zone: a.zone,
    scheduledAt: a.scheduledAt,
    blocks: a.blocks,
  })
}
export function readArticleFile(source: string): Article {
  if (new TextEncoder().encode(source).length > 4194304) throw Error()
  const doc = JSON.parse(source)
  const line = (v: unknown, max: number, multi = false) => {
    if (
      typeof v !== 'string' ||
      Array.from(v).length > max ||
      (multi ? /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/ : /[\p{Cc}]/u).test(v)
    )
      throw Error()
    return v
  }
  if (
    !isArticleFormat(doc?.format) ||
    !validDocument(doc) ||
    !Array.isArray(doc.blocks) ||
    !doc.blocks.length ||
    doc.blocks.length > (doc.kind==='book'?bookLimit:articleLimit) ||
    !Object.hasOwn(cmsNames, doc.cms) ||
    typeof doc.cms !== 'string'
  )
    throw Error()
  const zone = line(doc.zone, 100)
  if (!zone || zone === 'Local') throw Error()
  new Intl.DateTimeFormat('en', { timeZone: zone })
  const next = newArticle(zone, doc.locale, doc.kind)
  if (doc.layout) next.layout = doc.layout
  if(doc.editorial!==undefined){
    if(doc.kind==='book'||!validEditorial(doc.editorial))throw Error()
    next.editorial=doc.editorial
  }
  next.cms = doc.cms
  next.site = line(doc.site, 2048)
  if (next.site && !articleSite(next.site)) throw Error()
  next.title = line(doc.title, 300)
  next.slug = line(doc.slug, 180)
  next.excerpt = line(doc.excerpt, 1000, true)
  next.scheduledAt = line(doc.scheduledAt, 48)
  if (next.scheduledAt) {
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(next.scheduledAt)) throw Error()
    const canonical = new Date(next.scheduledAt).toISOString()
    // Date accepts rollovers such as 30 February and midnight as 24:00.
    if (canonical.slice(0, 19) !== next.scheduledAt.slice(0, 19)) throw Error()
    next.scheduledAt = canonical
  }
  const anchors=new Map<string,string>()
  const referenced=new Set(next.editorial?.comments?.map(c=>c.blockId)||[])
  next.blocks = doc.blocks.map((block: Block) => {
    if (!articleKinds.includes(block?.kind)) throw Error()
    const row = makeBlock(block.kind)
    // Copies already regenerate all block IDs. Preserve genuine comment
    // anchors through that remap and never guess when source IDs collide.
    if(referenced.has(block.id)){
      if(anchors.has(block.id))throw Error('Ambiguous comment anchor')
      anchors.set(block.id,row.id)
    }
    if (block.print!==undefined) {
      if (doc.kind!=='book'||!validPrint(block.print)||(block.print.photoPage&&block.kind!=='image')) throw Error()
      row.print=block.print
    }
    row.text = line(block.text, 16000, true)
    if (['image','button','audio','video'].includes(row.kind)) row.url = line(block.url ?? '', 2048)
    if (['image','video','audio'].includes(row.kind)) {
      row.alt = line(block.alt, 1000)
      row.caption = line(block.caption ?? '', 1000)
    }
    if(block.transcript!==undefined){
      if(row.kind!=='audio'&&row.kind!=='video')throw Error()
      row.transcript=line(block.transcript,16000,true)
    }
    for (const k of ['groups','align','size','font','leading','rich','runs','tone','src','cells','featured','placement'] as const) {
      if (Object.hasOwn(block, k)) Object.assign(row, { [k]: block[k] })
    }
    return row
  })
  if (articleIssue(next.blocks, false, next.kind==='book')) throw Error()
  if(next.editorial?.comments)next.editorial={...next.editorial,comments:next.editorial.comments.map(c=>({...c,blockId:anchors.get(c.blockId)??c.blockId}))}
  return next
}
