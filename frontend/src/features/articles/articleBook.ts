import { articleIssue, htmlBody, markdownBody, photoName, textBody } from './articleText.ts'
import { articleFile, type Article } from './articlePlan.ts'

const escapeText = (text: string) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

// All fonts live on the reader's device. Public media becomes descriptive
// text in book mode. Only JPEGs already in this document are loaded.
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
  p, li { orphans: 3; widows: 3 }
  a { color: #006573; text-underline-offset: .16em }
  blockquote { margin: 1.5em 0; border-left: .2em solid #427981; padding-left: 1em; font-size: 1.15em }
  aside { clear: both }
  aside p { margin: 0 }
  hr { clear: both; border: none; border-top: 1px solid #bfcdd3; margin: 2em 0 }
  hr[style*="break-after"] { border-top-style: dashed }
  figure { margin: 1em 0 }
  img { display: block; max-width: 100%; height: auto; margin: auto }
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

export function articleBook(a: Article, fr: boolean) {
  const issue = articleIssue(a.blocks, fr)
  if (issue) throw new Error(issue)
  const title = escapeText(a.title.trim() || (fr ? 'Sans titre' : 'Untitled'))
  const excerpt = a.excerpt.trim()
  return `<!doctype html>
<html lang="${fr ? 'fr' : 'en'}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<meta http-equiv="x-dns-prefetch-control" content="off">
<meta name="referrer" content="no-referrer">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>${bookStyle}</style>
</head>
<body>
<article>
<header><h1>${title}</h1>${excerpt ? '<p>' + escapeText(excerpt) + '</p>' : ''}</header>
${htmlBody(a.blocks, 'book')}
</article>
</body>
</html>`
}

export function articleBundle(a: Article, fr: boolean) {
  const t = (en: string, f: string) => fr ? f : en
  const utf8 = new TextEncoder()
  const photos = a.blocks.filter(b => b.kind === 'image' && b.src)
  const cover = a.blocks.find(b => b.kind === 'image' && b.featured)
  const guide = [
    t('Open book.html offline to read the article or print it on A4 paper. Linked media appears as text.',
      'Ouvrez book.html hors ligne pour lire l’article ou l’imprimer au format A4. Les médias en ligne apparaissent sous forme de texte.'),
    t('Import article.json in Studio to review a new draft. No approval transfers.',
      'Importez article.json dans Studio pour relire une nouvelle copie sans validation.'),
    t('Open the intended site and create a draft.', 'Ouvrez le site et créez un brouillon.'),
    a.site,
    t('Title', 'Titre'), a.title,
    t('Excerpt', 'Extrait'), a.excerpt,
    t('Slug', 'Identifiant'), a.slug,
    ...(a.scheduledAt ? [t('Target time in UTC', 'Heure prévue en UTC'), a.scheduledAt, a.zone] : []),
    t('Use body.html, body.md or body.txt.', 'Utilisez body.html, body.md ou body.txt.'),
    photos.length > 0 && t(
      'Upload the included JPEGs and replace the filenames with their public URLs.',
      'Importez les JPEG fournis et remplacez leurs noms par leurs URL publiques.',
    ),
    cover && t('Featured image', 'Image à la une'),
    cover && (cover.src ? photoName(cover) : cover.url),
    t('Check the order, descriptions, media rights and links. Check for an existing scheduled copy before publishing once.',
      'Vérifiez l’ordre, les descriptions, les droits et les liens. Vérifiez le planning avant de publier une seule fois.'),
    t('This export does not send or schedule anything.', 'Cet export ne publie et ne programme rien.'),
  ].filter(Boolean).join('\n\n')
  const files: Record<string, Uint8Array> = {
    'book.html': utf8.encode(articleBook(a, fr)),
    'README.txt': utf8.encode(guide),
    'article.json': utf8.encode(articleFile(a)),
    'body.html': utf8.encode(htmlBody(a.blocks, 'package')),
    'body.md': utf8.encode(markdownBody(a.blocks, 'package')),
    'body.txt': utf8.encode(textBody(a.blocks, 'package')),
  }
  // articleBook validates all block IDs, unique filenames and JPEG data URLs
  // before a user-supplied value can be used as an archive entry.
  for (const block of photos) {
    if (!block.src) continue
    const bytes = atob(block.src.slice('data:image/jpeg;base64,'.length))
    files[photoName(block)] = Uint8Array.from(bytes, c => c.charCodeAt(0))
  }
  return files
}
