import { bookCoverSVG, makeBookCover, type BookCover, type CoverElement } from '../../articles/bookCover.ts'
import { newArticle, type Article, type ArticleKind, type ArticleLocale } from '../../articles/articlePlan.ts'
import { makeBlock, type Block } from '../../articles/articleText.ts'
import type { Edition, Series, Volume } from './types.ts'

// Load only the edition requested by the pack store. No client names, source
// assets, approval state or publishing accounts enter this editorial library.
const shelf: Record<string, () => Promise<{ default: Volume }>> = {
  'Hotel essentials': () => import('./hospitality.ts'),
  'Studio collection': () => import('./shop.ts'),
  'Campus life': () => import('./campus.ts'),
  'Field to table': () => import('./restaurant.ts'),
  'The ritual': () => import('./refills.ts'),
  'Inside the studio': () => import('./craft.ts'),
  'Field report': () => import('./community.ts'),
  'Learning together': () => import('./classroom.ts'),
  'Open house': () => import('./property.ts'),
  'Summit series': () => import('./forum.ts'),
  'Trail journal': () => import('./travel.ts'),
  'Design practice': () => import('./architecture.ts'),
  'Product pulse': () => import('./software.ts'),
  'Sunday fellowship': () => import('./church.ts'),
  'Business briefing': () => import('./enterprise.ts'),
}

function jacket(series: Series, words: Edition, imprint: string): BookCover {
  const [front, ink, accent] = series.palette
  const [, subtitle, premise, , motto] = words.guide
  // Art lives in the lower half of the face. Every shape is a native layer.
  const elements: CoverElement[] = series.art.map(([kind, colour, x, y, w, h]) => ({
    kind, panel: 'front', x, y, w, h, text:'', size: 24, ink: series.palette[colour],
  }))
  return {
    ...makeBookCover('atlas'), front, ink, accent, back: ink, backInk: front, spine: ink, spineInk: front,
    align: series.align, font: series.font, graphic:'none', spineMM: 5,
    publisher: imprint, subtitle, blurb: premise + '\n\n' + motto, elements,
    positions: {
      title: { x:8, y:5, w:84, h:21 },
      subtitle: { x:8, y:29, w:84, h:9 },
      byline: { x:8, y:90, w:84, h:6 },
    },
  }
}

function feature(words: Edition, locale: ArticleLocale): Article {
  const [title, excerpt, lead, heading, example, pull, close] = words.story
  const paragraph = (text: string): Block => ({
    ...makeBlock('paragraph'), text, size:21, leading:162,
  })
  return {
    ...newArticle('UTC',locale,'article'), title, excerpt, cms:'manual',
    blocks: [
      paragraph(lead),
      { ...makeBlock('h2'), text:heading },
      paragraph(example),
      { ...makeBlock('quote'), text:pull, font:'serif', size:25, leading:141 },
      paragraph(close),
    ],
  }
}

function handbook(series: Series, words: Edition, locale: ArticleLocale): Article {
  const fr = locale === 'fr'
  const [title, , excerpt, opening, motto] = words.guide
  const [card, instruction, item1, item2, item3, closing] = words.card
  // Printed pages use light paper even when the jacket is dark.
  const [paper, ink] = series.palette
  const brightness = (hex: string) => {
    const rgb = Number.parseInt(hex.slice(1), 16)
    return 299 * (rgb >> 16) + 587 * ((rgb >> 8) & 255) + 114 * (rgb & 255)
  }
  const accent = brightness(paper) < brightness(ink) ? paper : ink
  const author = fr ? 'Les carnets pratiques' : 'The Field Library'
  const text = (value: string): Block => ({
    ...makeBlock('paragraph'), text:value, size:20, leading:154,
  })
  const quote = (value: string): Block => ({
    ...makeBlock('quote'), text:value, font:'serif', size:24, leading:138,
  })
  const blocks: Block[] = [
    { ...makeBlock('h2'), text:fr?'Préface':'Preface', print:{part:'front'} },
    text(opening), quote(motto),
    { ...makeBlock('h3'), size:22, text:fr?'Au fil des pages':'In this guide' },
    { ...makeBlock('ordered'), size:18, leading:158, text:words.lessons.map(row=>row[2]).join('\n') },
  ]
  for (const [index, [heading, rationale, action, exercise, check]] of words.lessons.entries()) {
    blocks.push(
      makeBlock('pagebreak'),
      { ...makeBlock('h2'), text:heading, print:{part:'body', accent} },
      text(rationale),
      { ...makeBlock('h3'), size:22, text: action },
      text(exercise),
      { ...makeBlock('callout'), text:check, size:17, leading:143, tone: (['info','note','success'] as const)[index],
        print:{mark: (['circle','diamond','check'] as const)[index]} },
    )
  }
  blocks.push(
    makeBlock('pagebreak'),
    { ...makeBlock('h2'), text:card, print:{part:'back'} },
    text(instruction),
    { ...makeBlock('table'), size:17, leading:142, cells:[
      fr ? ['Étape','Point à vérifier'] : ['Stage','Check'],
      ...[item1,item2,item3].map((note,i)=>[words.lessons[i][0],note]),
    ] },
    text(closing),
  )
  return {
    ...newArticle('UTC',locale,'book'), title, excerpt, blocks,
    layout: {
      accent, author, style:series.style, paper:'A5', columns:1, toc:true,
      cover:jacket(series, words, fr?'Collection pratique':'Workshop editions'),
    },
  }
}

export async function packDocument(name:string, kind:ArticleKind, locale:ArticleLocale): Promise<Article> {
  if (!Object.hasOwn(shelf,name) || (kind!=='book' && kind!=='article') || (locale!=='fr' && locale!=='en'))
    throw Error('Unknown editorial selection')
  const {default:volume} = await shelf[name]()
  const words = volume[locale]
  return kind==='book' ? handbook(volume.jacket,words,locale) : feature(words,locale)
}

export function jacketImage(article:Article, face:'front'|'back'|'spread'){
  const layout=article.layout
  if(!layout?.cover)return
  const svg=bookCoverSVG(layout.cover,article.title,layout.author,layout.paper,face)
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
}

export function addIllustration(article:Article,src:string,alt:string){
  article.blocks.unshift({...makeBlock('image'),src,alt,featured:true})
}
