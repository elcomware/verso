import { zipSync, strToU8 } from 'fflate'
import {bookStructure} from './bookDesign'
import {contentsTitles,matterGroupStarts} from './bookPages'
import { bookCoverSVG, coverSize } from './bookCover'
import { articleIssue, htmlBody, mediaKinds, photoName } from './articleText'
import type { Article } from './articlePlan'

const xml = (value: string) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
const documentXML = '<?xml version="1.0" encoding="utf-8"?>'

async function coverImage(a: Article) {
  const layout = a.layout!
  const cover = layout.cover!
  const size = coverSize(layout.paper || 'A4', cover.spineMM)
  const svg = bookCoverSVG(cover, a.title, layout.author, layout.paper, 'front')
  const image = new Image()
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  const canvas = document.createElement('canvas')
  try {
    image.src = url
    await image.decode()
    canvas.width = 1200
    canvas.height = Math.round((1200 * size.height) / size.trim)
    const context = canvas.getContext('2d')
    if (!context) throw Error()
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const jpg = await new Promise<Blob>((ok, fail) =>
      canvas.toBlob((b) => (b ? ok(b) : fail(Error())), 'image/jpeg', 0.92),
    )
    return new Uint8Array(await jpg.arrayBuffer())
  } finally {
    URL.revokeObjectURL(url)
    canvas.width = canvas.height = 0
  }
}

// EPUB is a publication, not a project. Only include locally embedded photographs,
// accessible text fallbacks for other media, and the explicitly selected front cover.
export async function digitalBook(a: Article, fr: boolean, cover: boolean, contents: boolean) {
  if (a.kind !== 'book' || !a.title.trim() || articleIssue(a.blocks, fr, true)) throw Error()
  const title = xml(a.title),
    lang = a.locale || (fr ? 'fr' : 'en')
  const navigation = xml((contents&&a.layout?.contents?.title?.trim()) || (lang === 'fr' ? 'Sommaire' : 'Contents'))
  const resources: Record<string, Uint8Array> = {}
  const manifest: string[] = []
  const links: string[] = []
  const serializer = new XMLSerializer()
  const chunks: string[] = []
  let math = false
  // EPUB requires clickable navigation even if the author does not include
  // a printed-style contents page. When authored contents options exist,
  // use the very same selected titles as HTML/print; no physical folios in
  // a reflowable reader. Without those options preserve legacy H2 navigation.
  const lines=bookStructure(a.blocks,lang==='fr',a.layout)
  const navOptions=contents?a.layout?.contents:undefined
  const groups=navOptions?matterGroupStarts(a.blocks,lines,navOptions):new Map<number,string>()
  for (const [index, b] of a.blocks.entries()) {
    const selected=navOptions?contentsTitles(b,index,lines,navOptions,groups):undefined
    const anchor=navOptions?lines[index].anchor:'chapter-'+index
    const link=(label:string)=>links.push('<li><a href="book.xhtml#'+anchor+'">'+xml(label)+'</a></li>')
    const wrap=(body:string)=>selected?.length?'<section id="'+anchor+'">'+body+'</section>':body
    const localPhoto = b.kind === 'image' && !!b.src
    if (localPhoto) {
      const path = photoName(b)
      resources['EPUB/' + path] = Uint8Array.from(atob(b.src!.split(',')[1]), (ch) => ch.charCodeAt(0))
      manifest.push('<item id="photo' + index + '" href="' + path + '" media-type="image/jpeg"/>')
    }
    if (mediaKinds.includes(b.kind) && !localPhoto) {
      selected?.forEach(link)
      chunks.push(wrap('<p>' + xml([b.alt, b.caption, b.url].filter(Boolean).join(' · ')) + '</p>' + (b.transcript?.trim() ? '<div style="white-space:pre-wrap">'+xml(b.transcript.trim())+'</div>' : '')))
      continue
    }
    // Use the same escaped rich text as the web export. A detached template
    // gives void elements and MathML their correct XML namespaces.
    const fragment = document.createElement('template')
    fragment.innerHTML = htmlBody([b], 'package')
    if (b.kind === 'h2') {
      const heading = fragment.content.querySelector('h2')
      if (!heading?.textContent?.trim()) throw Error()
      heading.id=anchor
      ;(selected??[heading.textContent]).forEach(link)
    }else selected?.forEach(link)
    if (fragment.content.querySelector('math')) math = true
    const body=serializer.serializeToString(fragment.content)
    chunks.push(b.kind==='h2'?body:wrap(body))
  }
  if(!links.length){
    if(!navOptions)throw Error()
    links.push('<li><a href="book.xhtml#book-start">'+title+'</a></li>')
  }
  const page = (label: string, body: string) =>
    strToU8(
      documentXML +
        '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="' +
        lang +
        '" lang="' +
        lang +
        '"><head><title>' +
        label +
        '</title><style>body{line-height:1.5;overflow-wrap:anywhere}img{max-width:100%;height:auto}table{border-collapse:collapse}td,th{border:1px solid;padding:.3em}h2{break-before:page}</style></head><body>' +
        body +
        '</body></html>',
    )
  if (cover && a.layout?.cover) {
    resources['EPUB/cover.jpg'] = await coverImage(a)
    manifest.push('<item id="cover" properties="cover-image" href="cover.jpg" media-type="image/jpeg"/>')
  }
  resources['EPUB/book.xhtml'] = page(
    title,
    (resources['EPUB/cover.jpg'] ? '<img alt="' + title + '" src="cover.jpg"/>' : '') +
      '<h1 id="book-start">' +
      title +
      '</h1>' +
      (a.excerpt ? '<p>' + xml(a.excerpt) + '</p>' : '') +
      chunks.join('\n'),
  )
  resources['EPUB/nav.xhtml'] = page(
    navigation,
    '<nav epub:type="toc"><h1>' + navigation + '</h1><ol>' + links.join('') + '</ol></nav>',
  )
  const modified = new Date().toISOString().slice(0, 19) + 'Z'
  const opf =
    documentXML +
    '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/">' +
    '<dc:identifier id="uid">urn:uuid:' +
    crypto.randomUUID() +
    '</dc:identifier><dc:title>' +
    title +
    '</dc:title><dc:language>' +
    lang +
    '</dc:language>' +
    (a.layout?.author ? '<dc:creator>' + xml(a.layout.author) + '</dc:creator>' : '') +
    '<meta property="dcterms:modified">' +
    modified +
    '</meta></metadata><manifest><item id="nav" href="nav.xhtml" properties="nav" media-type="application/xhtml+xml"/>' +
    '<item id="book" href="book.xhtml" media-type="application/xhtml+xml"' +
    (math ? ' properties="mathml"' : '') +
    '/>' +
    manifest.join('') +
    '</manifest><spine>' +
    (contents ? '<itemref idref="nav"/>' : '') +
    '<itemref idref="book"/></spine></package>'
  const container =
    documentXML +
    '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="EPUB/package.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'
  const bytes = zipSync({
    mimetype: [strToU8('application/epub+zip'), { level: 0 }],
    'META-INF/container.xml': strToU8(container),
    'EPUB/package.opf': strToU8(opf),
    ...resources,
  })
  return new Blob([new Uint8Array(bytes)], { type: 'application/epub+zip' })
}
