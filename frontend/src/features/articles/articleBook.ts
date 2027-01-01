import { bookCoverHTML, bookCoverSVG } from './bookCover.ts'
import { defaultLayout } from './bookDesign.ts'
import { designedPages, bookStyles, type SheetRange } from './bookPages.ts'
import { articleIssue, articleSpans, htmlBody, markdownBody, photoName, textBody } from './articleText.ts'
import { articleFile, type Article } from './articlePlan.ts'

const escapeText = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

// All fonts live on the reader's device. Public media becomes descriptive
// text in book mode. Only local files already in this document are loaded.
const bookStyle = `
  @page { size: A4; margin: 20mm 19mm 21mm }
  * { box-sizing: border-box }
  body { margin: 0; background: #edf0f2; color: #172c36; font: 18px/1.62 Georgia, serif }
  article { background: white; max-width: 210mm; margin: 2rem auto; padding: clamp(1.4rem, 8vw, 19mm);
    overflow-wrap: anywhere; display: flow-root }
  header { padding-bottom: 1.2em; border-bottom: 1px solid #bfcdd3; margin-bottom: 1.6em }
  h1, h2, h3 { line-height: 1.16; break-after: avoid }
  h1 { margin: 0; font-size: clamp(2em, 6vw, 2.7em); letter-spacing: -.025em }
  header p { margin: 1rem 0 0; font-size: 1.18em; color: #3b5663; white-space: pre-wrap }
  nav, section { clear: both }
  nav { padding-bottom: .5em; border-bottom: 1px solid #bfcdd3 }
  p, li { orphans: 3; widows: 3 }
  a { color: #006573; text-underline-offset: .16em }
  blockquote { margin: 1.5em 0; border-left: .2em solid #427981; padding-left: 1em; font-size: 1.15em }
  aside { clear: both }
  aside p { margin: 0 }
  hr { clear: both; border: none; border-top: 1px solid #bfcdd3; margin: 2em 0 }
  hr[style*="break-after"] { border-top-style: dashed }
  figure { margin: 1em 0 }
  img, video, audio { display: block; max-width: 100%; height: auto; margin: auto }
  .media-transcript { font-size:.9em; margin:.75em 0 1.5em; border-inline-start:2px solid #bfcdd3; padding-inline-start:1em }
  figcaption { font: .84em/1.45 system-ui, sans-serif; color: #435963; padding-top: .6em }
  figure, aside, tr, math { break-inside: avoid }
  table { clear: both; table-layout: fixed; width: 100%; border-collapse: collapse; margin: 1.5em 0 }
  th, td { text-align: inherit; padding: .5em; border: 1px solid #bfcdd3; vertical-align: top }
  th { background: #edf4f5 }
  @media screen and (max-width: 32rem) {
    figure { width: 100% !important; margin: 1em 0 !important; float: none !important }
  }
  @media print {
    body { background: white; font-size: 12pt; print-color-adjust: exact; -webkit-print-color-adjust: exact }
    article { margin: 0; padding: 0; display: block }
    hr[style*="break-after"] { border: 0; height: 0; margin: 0; page-break-after: always }
    img { max-height: 225mm; object-fit: contain }
  }
`

function readingBody(a: Article, french: boolean, embedRecordings=true,includeTranscripts=true) {
  const mode = embedRecordings?'book':'book-static'
  if (a.kind==='book' && (a.layout||a.blocks.some(b=>b.print))) return designedPages(a,french,undefined,embedRecordings,includeTranscripts)
  const chapters = a.blocks.flatMap((b, i) => b.kind === 'h2' ? [i] : [])
  if (a.kind !== 'book' || chapters.length < 2) return htmlBody(a.blocks, mode,includeTranscripts)
  // Use structural anchors, never a title or an imported ID as markup. A
  // linked heading contributes plain text to the table of contents.
  const links = chapters.map((i, n) => {
    const b = a.blocks[i]
    const label = b.rich || b.runs?.length ? b.text : articleSpans(b.text).map(s => s.text).join('')
    return `<li><a href="#chapter-${n + 1}">${escapeText(label.trim())}</a></li>`
  })
  const sections = chapters.map((i, n) =>
    `<section id="chapter-${n + 1}">\n${htmlBody(a.blocks.slice(i, chapters[n + 1]), mode,includeTranscripts)}\n</section>`)
  return [
    `<nav aria-labelledby="contents"><h2 id="contents">${french ? 'Sommaire' : 'Contents'}</h2><ol>${links.join('')}</ol></nav>`,
    htmlBody(a.blocks.slice(0, chapters[0]), mode,includeTranscripts),
    ...sections,
  ].join('\n')
}

export function articleBook(a: Article, fr: boolean, output: 'book' | 'package' = 'book', range?:SheetRange, byline='', publication?:{cover:boolean;embedRecordings:boolean;includeTranscripts?:boolean}) {
  const sources = output === 'package' ? "'self'" : 'data:'
  const issue = articleIssue(a.blocks, fr, a.kind==='book')
  if (issue) throw new Error(issue)
  const french = a.locale ? a.locale === 'fr' : fr
  const title = escapeText(a.title.trim() || (french ? 'Sans titre' : 'Untitled'))
  const excerpt = a.excerpt.trim()
  const signature = a.kind==='book' ? a.layout?.author : byline.trim()
  const cover = output==='book' && publication?.cover && a.kind==='book' && a.layout?.cover ? '<figure class="digital-cover" style="margin:0 auto 2rem;max-width:28rem"><img alt="'+(french?'Première de couverture':'Front cover')+'" src="data:image/svg+xml;charset=utf-8,'+encodeURIComponent(bookCoverSVG(a.layout.cover,a.title,a.layout.author,a.layout.paper,'front'))+'"></figure>' : ''
  const design = a.kind==='book' && (a.layout||a.blocks.some(b=>b.print)) ? (a.layout||defaultLayout) : undefined
  return `<!doctype html>
<html lang="${french ? 'fr' : 'en'}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src ${sources}; media-src ${sources}; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta http-equiv="x-dns-prefetch-control" content="off">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>${bookStyle}${design?bookStyles(design):''}</style>
</head>
<body>
<article>
${cover}
${range&&range.first>1?'':`<header><h1>${title}</h1>${excerpt ? '<p>' + escapeText(excerpt) + '</p>' : ''}${signature?'<span class="byline">'+escapeText(signature)+'</span>':''}</header>`}
${output === 'package' ? htmlBody(a.blocks, 'package') : range ? designedPages(a,french,range,publication?.embedRecordings,publication?.includeTranscripts) : readingBody(a, french,publication?.embedRecordings,publication?.includeTranscripts)}
</article>
</body>
</html>`
}

export function articleBundle(a: Article, fr: boolean) {
  const t = (en: string, f: string) => fr ? f : en
  const utf8 = new TextEncoder()
  const media = a.blocks.filter(b => b.src)
  const cover = a.blocks.find(b => b.kind === 'image' && b.featured)
  const guide = (a.kind === 'book' ? [
    a.layout?.cover && t('Print cover.html separately at actual size. Confirm the paper, spine and trim dimensions with your printer.',
      'Imprimez cover.html séparément à taille réelle. Confirmez le papier, le dos et le format avec votre imprimeur.'),
    t('Open book.html offline to read or print. Linked media appears as text.',
      'Ouvrez book.html hors ligne pour lire ou imprimer. Les médias en ligne apparaissent sous forme de texte.'),
    t('Import draft.verso in Books to edit a new copy. The chapter list comes from the main headings.',
      'Importez draft.verso dans Livres pour modifier une copie. Les titres principaux composent le sommaire.'),
    t('The body files include the text and references to local media. Keep the files beside them.',
      'Les fichiers body contiennent le texte et les références aux médias locaux. Conservez les fichiers à côté.'),
  ] : [
    a.layout?.cover && t('Print cover.html separately at actual size. Confirm the paper, spine and trim dimensions with your printer.',
      'Imprimez cover.html séparément à taille réelle. Confirmez le papier, le dos et le format avec votre imprimeur.'),
    t('Open book.html offline to read the article or print it on A4 paper. Linked media appears as text.',
      'Ouvrez book.html hors ligne pour lire l’article ou l’imprimer au format A4. Les médias en ligne apparaissent sous forme de texte.'),
    t('Import draft.verso in Verso to review a new draft. No approval transfers.',
      'Importez draft.verso dans Verso pour relire une nouvelle copie sans validation.'),
    t('Open the intended site and create a draft.', 'Ouvrez le site et créez un brouillon.'),
    a.site,
    t('Title', 'Titre'), a.title,
    t('Excerpt', 'Extrait'), a.excerpt,
    t('Slug', 'Identifiant'), a.slug,
    ...(a.scheduledAt ? [t('Target time in UTC', 'Heure prévue en UTC'), a.scheduledAt, a.zone] : []),
    t('Use body.html, body.md or body.txt.', 'Utilisez body.html, body.md ou body.txt.'),
    media.length > 0 && t(
      'Upload the included media files and replace the filenames with their public URLs.',
      'Importez les médias fournis et remplacez leurs noms par leurs URL publiques.',
    ),
    cover && t('Featured image', 'Image à la une'),
    cover && (cover.src ? photoName(cover) : cover.url),
    t('Check the order, descriptions, media rights and links. Check for an existing scheduled copy before publishing once.',
      'Vérifiez l’ordre, les descriptions, les droits et les liens. Vérifiez le planning avant de publier une seule fois.'),
    t('This export does not send or schedule anything.', 'Cet export ne publie et ne programme rien.'),
  ]).filter(Boolean).join('\n\n')
  const files: Record<string, Uint8Array> = {
    'book.html': utf8.encode(articleBook(a, fr)),
    'README.txt': utf8.encode(guide),
    'article.json': utf8.encode(articleFile(a)),
    'body.html': utf8.encode(htmlBody(a.blocks, 'package')),
    'body.md': utf8.encode(markdownBody(a.blocks, 'package')),
    'body.txt': utf8.encode(textBody(a.blocks, 'package')),
  }
  if (a.kind==='book' && a.layout?.cover) {
    files['cover.html']=utf8.encode(bookCoverHTML(a.layout.cover,a.title,a.layout.author,a.layout.paper))
  }
  // articleBook validates all block IDs, unique filenames and local data URLs
  // before a user-supplied value can be used as an archive entry.
  for (const block of media) {
    if (!block.src) continue
    const bytes = atob(block.src.split(',')[1])
    files[photoName(block)] = Uint8Array.from(bytes, c => c.charCodeAt(0))
  }
  return files
}
