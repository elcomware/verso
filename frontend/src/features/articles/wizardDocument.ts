import { newArticle } from './articlePlan.ts'
import { articleIssue, makeBlock } from './articleText.ts'
import { defaultLayout } from './bookDesign.ts'
import { makeBookCover } from './bookCover.ts'
import type { WizardDocument } from '../wizard/outputs.ts'

// Create the actual document inside the optional articles module. A wizard
// draft never inherits an existing revision, CMS target, schedule or approval.
export function wizardDocument(seed: WizardDocument, zone: string) {
  const { kind, lang, title, sections, photo, audio } = seed
  const article = newArticle(zone, lang, kind)
  const book = kind === 'book'
  article.title = title
  article.blocks = []
  if (book) {
    const cover = makeBookCover('atlas')
    // Replace just the illustration area with a movable cover element.
    // The featured image in the manuscript retains the full description
    // even when it exceeds the optional cover tooltip's 320-character cap.
    if (photo) cover.elements = [{
      kind: 'photo', panel: 'front', x: 0, y: 44, w: 100, h: 43,
      src: photo.url, text: Array.from(photo.alt).length <= 320 ? photo.alt : '',
      ink: cover.ink, size: 18,
    }]
    article.layout = { ...defaultLayout, cover }
  }
  if (photo) {
    article.blocks.push({
      ...makeBlock('image'), featured: true, placement: 'wide',
      src: photo.url, caption: photo.credit, alt: photo.alt,
    })
  }
  if (audio) article.blocks.push({ ...makeBlock('audio'), src: audio.src, alt: audio.name })
  for (const [i, section] of sections.entries()) {
    if (book && i > 0) article.blocks.push(makeBlock('pagebreak'))
    // The wizard supplies plain text. Do not turn a literal link or asterisk
    // sequence into markup when exporting a document.
    if (section.title.trim()) article.blocks.push({ ...makeBlock('h2'), text: section.title, rich: true })
    if (section.body.trim()) article.blocks.push({ ...makeBlock('paragraph'), text: section.body, rich: true })
  }
  const issue = articleIssue(article.blocks, lang === 'fr', book)
  if (issue) throw Error(issue)
  return article
}
