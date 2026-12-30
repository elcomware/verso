import {writingFile} from '../projects/verso'
import {projectExtension} from '../../ports/nativeFiles'
import { InspectorFold } from '../editor/InspectorFold'
import { usePolicy } from '../../app/Policy'
import { features } from '../../app/release'
import { useState } from 'react'
import { CalendarPlus, Clipboard, Download, FileCode, Copy, BookOpen, Printer, FileDown } from 'lucide-react'
import { native, saveBlob, studioFetch } from '../../adapters/platform'
import { StudioHelp } from '../workspace/StudioHelp'
import { articleIssue, htmlBody, markdownBody, textBody } from './articleText.ts'
import { bookCoverHTML, coverSize } from './bookCover.ts'
import { articleBook, articleBundle } from './articleBook.ts'
import { articleSite, calendarReminder, type Article } from './articlePlan'

type Props = { article: Article; fr: boolean; now: number; canPublish: boolean; changed: boolean }
type Mode = 'rich' | 'plain' | 'html' | 'markdown' | 'headline' | 'excerpt'
export function ArticleTransfer({ article: a, fr, now, canPublish, changed }: Props) {
  const t = (en: string, f: string) => (fr ? f : en)
  const [mode, setMode] = useState<Mode>('rich')
  const [notice, say] = useState('')
  const [fallback, setFallback] = useState(false)
  const [payload, setPayload] = useState('')
  const [busy, setBusy] = useState(false)
  const rights = usePolicy()
  const canPDF = rights.exportable('pdf',1)
  const canZIP = rights.exportable('zip',1)
  const book = a.kind === 'book'
  const cover=a.layout?.cover
  const paper=a.layout?.paper||'A4'
  const dimensions=book&&cover?coverSize(paper,cover.spineMM):undefined
  const error = articleIssue(a.blocks, fr, a.kind==='book')
  const invalidSite = !!a.site && !articleSite(a.site)
  const plain = textBody(a.blocks),
    html = htmlBody(a.blocks),
    md = markdownBody(a.blocks)
  const value =
    mode === 'html'
      ? html
      : mode === 'markdown'
        ? md
        : mode === 'headline'
          ? a.title
          : mode === 'excerpt'
            ? a.excerpt
            : plain
  const hasLocalPhotos = a.blocks.some(b => b.kind === 'image' && b.src && !b.url)
  const previewEligible = !book && !hasLocalPhotos &&
    a.status === 'queued' && a.cms !== 'manual' && Date.parse(a.scheduledAt) - now >= 120000 && canPublish
  async function copy() {
    say('')
    setFallback(false)
    try {
      if (mode === 'rich') {
        await navigator.clipboard.write([
          new ClipboardItem({
            'text/html': new Blob([html], { type: 'text/html' }),
            'text/plain': new Blob([plain], { type: 'text/plain' }),
          }),
        ])
      } else await navigator.clipboard.writeText(value)
      say(t('Copied. Check the pasted version in your CMS.', 'Copié. Vérifiez le rendu dans le CMS.'))
    } catch {
      setFallback(true)
      say(t('Select the text below to copy it manually.', 'Sélectionnez le texte ci-dessous pour le copier.'))
    }
  }
  async function save(kind: 'calendar' | 'book' | 'zip' | 'cover' | 'coverPDF' | 'print') {
    if ((kind === 'print' || kind === 'coverPDF') && !canPDF) return
    if ((kind === 'zip' || (kind === 'book' && native)) && !canZIP) return
    setBusy(true)
    say('')
    try {
      const name = a.id.slice(0, 12) + '-r' + a.revision
      let blob: Blob
      let filename: string
      if (kind === 'print') {
        const {printInterior}=await import('./bookPrint')
        await printInterior(articleBook(a,fr))
        say(t('Select Save as PDF in the print window. If it did not open, download the offline book and print it from your browser.',
          'Sélectionnez Enregistrer en PDF dans la fenêtre d’impression. Si elle ne s’ouvre pas, imprimez le livre hors ligne depuis votre navigateur.'))
        return
      } else if(kind==='coverPDF'){
        const {coverPDF}=await import('./bookPrint')
        blob=await coverPDF(a)
        filename='cover-'+name+'.pdf'
      } else if (kind === 'cover' && a.layout?.cover && !native) {
        blob=new Blob([bookCoverHTML(a.layout.cover,a.title,a.layout.author,a.layout.paper)],{type:'text/html;charset=utf-8'})
        filename='cover-'+name+'.html'
      } else if (kind === 'calendar') {
        blob = new Blob([calendarReminder(a, fr)], { type: 'text/calendar' })
        filename = 'article-' + name + '.ics'
      } else if (kind === 'book' && !native) {
        blob = new Blob([articleBook(a, fr)], { type: 'text/html;charset=utf-8' })
        filename = 'book-' + name + '.html'
      } else {
        // The native picker supports ZIP. Keep its existing file allowlist.
        const { zipSync, strToU8 } = await import('fflate')
        const entries:Record<string,Uint8Array> = kind === 'book' ? { 'book.html': strToU8(articleBook(a, fr)) } : articleBundle(a, fr)
        if(kind==='zip'){
          delete entries['article.json']
          entries['draft'+projectExtension]=new Uint8Array(await (await writingFile(a)).arrayBuffer())
        }
        if (kind==='book'&&a.layout?.cover)
          entries['cover.html']=strToU8(bookCoverHTML(a.layout.cover,a.title,a.layout.author,a.layout.paper))
        blob = new Blob([new Uint8Array(zipSync(entries))], { type: 'application/zip' })
        filename = (kind === 'book' || book ? 'book-' : 'article-') + name + '.zip'
      }
      const result = await saveBlob(blob, filename)
      if (result === 'cancelled') say(t('Cancelled.', 'Annulé.'))
      else if (kind==='cover'||kind==='coverPDF') say(t('Print the spread at actual size.','Imprimez la couverture à taille réelle.'))
      else if (kind === 'calendar')
        say(t(
          'Import the reminder in your calendar. Update it manually if you change or cancel this date.',
          'Importez le rappel dans votre agenda. Modifiez-le si la date change ou est annulée.',
        ))
      else if (kind === 'book')
        say(native
          ? t('Extract book.html and open it in a browser to read or print.', 'Extrayez book.html et ouvrez-le dans un navigateur pour lire ou imprimer.')
          : t('Open the HTML file in a browser to read or print.', 'Ouvrez le fichier HTML dans un navigateur pour lire ou imprimer.'))
      else if (book && !a.layout?.cover) say(t('Extract book.html to read and print. Use Save .verso to edit a copy.', 'Extraire book.html pour lire et imprimer. Utilisez Enregistrer .verso pour modifier une copie.'))
      else if (book) say(t(
        'Open book.html to print the pages. A designed cover prints separately from cover.html.',
        'Imprimez les pages depuis book.html. La couverture personnalisée se trouve dans cover.html.',
      ))
      else say(t(
        'The ZIP includes an offline book, editable draft, CMS files and any local photos.',
        'Le ZIP contient le livre hors ligne, le brouillon, les fichiers CMS et les éventuelles photos locales.',
      ))
    } catch {
      say(kind==='print'?t('Download the offline book and print it from a browser.','Téléchargez le livre hors ligne et imprimez-le depuis un navigateur.'):
        t('Check available space and retry.', 'Vérifiez l’espace disponible et réessayez.'))
    } finally {
      setBusy(false)
    }
  }
  async function inspect() {
    if (payload) {
      setPayload('')
      return
    }
    setBusy(true)
    say('')
    try {
      const res = await studioFetch('/api/articles/' + a.id + '/' + a.cms + '?revision=' + a.revision, {
        cache: 'no-store',
      })
      if (!res.ok) throw Error()
      setPayload(JSON.stringify(await res.json(), null, 2))
    } catch {
      say(
        t(
          'Refresh the approved version and check the date.',
          'Actualisez la version approuvée et vérifiez la date.',
        ),
      )
    } finally {
      setBusy(false)
    }
  }
  const body = mode !== 'headline' && mode !== 'excerpt'
  return (
    <section className="ar-transfer">
      {book ? <InspectorFold title={t('Book files', 'Fichiers du livre')} icon={BookOpen} summary={paper}>
        <dl className="bk-edition">
          <dt>{t('Paper','Papier')}</dt><dd>{paper}</dd>
          <dt>{t('Language','Langue')}</dt><dd>{a.locale==='fr'?'Français':'English'}</dd>
          {cover&&<><dt>{t('Spine','Dos')}</dt><dd>{cover.spineMM} mm</dd></>}
          {cover?.isbn&&<><dt>ISBN-13</dt><dd>{cover.isbn}</dd></>}
        </dl>
        {error && <p>{error}</p>}
        <div className="bk-file-set">
          <strong>{t('Interior','Intérieur')}</strong>
          {!canPDF ? <p>PDF · {rights.exportPlans('pdf',1)}</p> : native && !canZIP ?
            <p>ZIP · {rights.exportPlans('zip',1)}</p> : native?<p>{t('For a PDF, extract book.html from the offline ZIP and print it from your browser.',
            'Pour un PDF, extrayez book.html du ZIP et imprimez-le depuis votre navigateur.')}</p>:
            <button data-access="export.pdf" type="button" className="ar-primary" onClick={()=>save('print')} disabled={busy||!!error}>
            <Printer size={15}/>{t('Print or save pages as PDF','Imprimer ou enregistrer les pages en PDF')}
          </button>}
        </div>
      </InspectorFold> : (
        <InspectorFold title={t('Copy to your CMS', 'Copier vers le CMS')} icon={Clipboard}>
          <h3>
            {t('Copy format', 'Format de copie')}
            <StudioHelp fr={fr} icon={Clipboard} tone="blue" title={t('How to paste an article', 'Comment coller un article')}
              footer={t('Copy uses public links. The ZIP includes local photos.', 'La copie utilise les liens publics. Le ZIP contient les photos locales.')}>
              {t(
                'Create a draft on your site. Paste the title and formatted body separately. If formatting changes, try HTML in the source editor. Check images, links and spacing before publishing.',
                'Créez un brouillon sur le site. Collez séparément le titre et le contenu enrichi. Si le rendu change, essayez le mode HTML. Vérifiez les images, les liens et les espaces avant publication.',
              )}
            </StudioHelp>
          </h3>
          <div className="ar-copy">
            <select
              aria-label={t('Copy format', 'Format de copie')}
              value={mode}
              onChange={(e) => {
                setMode(e.target.value as Mode)
                say('')
                setFallback(false)
              }}
            >
              <option value="rich">{t('Formatted body', 'Contenu enrichi')}</option>
              <option value="headline">{t('Headline', 'Titre')}</option>
              <option value="excerpt">{t('Excerpt', 'Extrait')}</option>
              <option value="html">HTML</option>
              <option value="markdown">Markdown</option>
              <option value="plain">{t('Plain text', 'Texte brut')}</option>
            </select>
            <button disabled={!value || !!(body && error)} onClick={copy}>
              <Copy size={15} />
              {t('Copy', 'Copier')}
            </button>
          </div>
          {(fallback || mode === 'html' || mode === 'markdown' || mode === 'plain') && (
            <textarea
              aria-label={t('Text to copy', 'Texte à copier')}
              readOnly
              value={value}
              rows={5}
              onFocus={(e) => e.target.select()}
            />
          )}
          {(mode === 'markdown' || mode === 'plain') && <p>{t(
            'Text formats simplify layout and styling. Use HTML for colours, alignment and page breaks.',
            'Les formats texte simplifient la mise en page et les styles. Choisissez HTML pour conserver les couleurs, l’alignement et les sauts de page.',
          )}</p>}
          {error && body && <p>{error}</p>}
          {hasLocalPhotos && (
            <p>{t(
              'Upload local photos to your CMS and add their public links for the CMS preview. You can export the photos in the article ZIP.',
              'Importez les photos locales dans votre CMS et ajoutez leurs liens publics pour l’aperçu CMS. Le ZIP de l’article permet d’exporter les photos.',
            )}</p>
          )}
        </InspectorFold>
      )}
      {book&&dimensions&&<InspectorFold title={t('Cover spread','Couverture dépliée')} icon={FileDown}>
        <div className="bk-file-set">
          <strong>{dimensions.width} × {dimensions.height} mm</strong>
          <button data-access="export.pdf" type="button" onClick={()=>save('coverPDF')} disabled={busy || !canPDF}>
            <FileDown size={15}/>{t('Cover PDF','Couverture PDF')}
          </button>
          {!native&&<button data-access="export.pdf" onClick={()=>save('cover')} disabled={busy}>
            <Download size={15}/>{t('Download cover spread','Télécharger la couverture')}
          </button>}
          <p>{t('Print at actual size. Confirm the spine width with your printer.','Imprimez à taille réelle. Confirmez la largeur du dos avec votre imprimeur.')}</p>
        </div>
      </InspectorFold>}
      <InspectorFold title={t('Reading copy','Exemplaire de lecture')} icon={BookOpen}>
        <div className="bk-file-set">
          <div className="bk-reading-file">
            <button onClick={() => save('book')} disabled={busy || !!error || (native && !canZIP)}>
              <BookOpen size={15} />
              {native ? t('Offline book ZIP', 'Livre hors ligne ZIP') : t('Download offline book', 'Télécharger le livre hors ligne')}
            </button>
            <StudioHelp fr={fr} icon={BookOpen} tone="blue" title={t('Read or print offline', 'Lire ou imprimer hors ligne')}>
              {t(
                'Download the current draft without a website. The book includes local photos and shows online media as text. Open it in a browser to print or save as PDF.',
                'Téléchargez le brouillon sans site web. Le livre intègre les photos locales et présente les médias en ligne sous forme de texte. Ouvrez-le dans un navigateur pour imprimer ou enregistrer en PDF.',
              )}
            </StudioHelp>
          </div>
        </div>
      </InspectorFold>
      <InspectorFold title={t('Editable archive','Archive modifiable')} icon={Download} summary="ZIP">
        <div className="bk-file-set">
          {invalidSite && (
            <p>
              {t(
                'Enter a complete HTTPS site address without parameters or clear it before exporting the article ZIP.',
                'Saisissez une adresse HTTPS complète sans paramètres ou effacez-la avant d’exporter le ZIP de l’article.',
              )}
            </p>
          )}
          {changed && (
            <p>
              {t('Save the draft before exporting the ZIP.', 'Enregistrez le brouillon avant d’exporter le ZIP.')}
            </p>
          )}
          {!canZIP && <p>ZIP · {rights.exportPlans('zip',1)}</p>}
          <button onClick={() => save('zip')} disabled={!canZIP || busy || !!error || invalidSite || changed}>
            <Download size={15} />
            {book ? t('Export book ZIP', 'Exporter le livre ZIP') : t('Export article ZIP', 'Exporter l’article ZIP')}
          </button>
        </div>
      </InspectorFold>
      {!book && features.planner && a.status === 'queued' && Date.parse(a.scheduledAt) > now && (
        <InspectorFold title={t('Calendar reminder', 'Rappel calendrier')} icon={CalendarPlus} summary="ICS">
          <button data-access="action.articles.calendar_reminder" disabled={busy} onClick={() => save('calendar')}>
            <CalendarPlus size={16} />
            {t('Calendar reminder', 'Rappel calendrier')}
          </button>
        </InspectorFold>
      )}
      {previewEligible && (
        <InspectorFold title={t('CMS request preview', 'Aperçu de la requête CMS')} icon={FileCode}>
          <button data-access="action.articles.cms_request_preview" disabled={busy} aria-expanded={!!payload} onClick={inspect}>
            <FileCode size={16} />
            {t('CMS request preview', 'Aperçu de la requête CMS')}
          </button>
          {payload && (
            <>
              <p>
                {t(
                  'Preview only. No account connection or outgoing request.',
                  'Aperçu uniquement. Aucun compte connecté ni envoi.',
                )}
              </p>
              <textarea data-access="action.articles.request_preview"
                aria-label={t('Request preview', 'Aperçu de la requête')}
                readOnly
                rows={9}
                value={payload}
              />
            </>
          )}
        </InspectorFold>
      )}
      {notice && <p role="status">{notice}</p>}
    </section>
  )
}
