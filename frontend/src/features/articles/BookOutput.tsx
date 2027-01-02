import { X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { usePolicy } from '../../app/Policy'
import { useModalFocus } from '../../ui/useModalFocus'
import { desktop } from '../../adapters/platform'
import { saveBlob } from '../../adapters/files'
import { bookStructure, defaultLayout, fullPagePhoto, mainChapterCount, validBookLayout } from './bookDesign'
import { bookCoverSVG } from './bookCover'
import { articleIssue } from './articleText'
import { printSheet, sheetSize } from './printSheet'
import type { Article } from './articlePlan'
import './bookOutput.css'

export type BookAction = 'contents' | 'print' | 'epub'
type Props = {
  a: Article
  fr: boolean
  mode: Exclude<BookAction, 'contents'>
  close: () => void
}

export function BookOutput({ a, fr, mode, close }: Props) {
  const ref = useModalFocus(),
    rights = usePolicy()
  const t = (en: string, french: string) => (fr ? french : en)
  const layout = a.layout || defaultLayout
  const sheets = bookStructure(a.blocks, fr, layout)
  const count = sheets.at(-1)?.sheet || 1
  const chapters = mainChapterCount(sheets)
  const headings = a.blocks.flatMap((b, i) =>
    b.kind === 'h2' ? [{ i, title: b.text.trim(), folio: sheets[i].folio }] : [],
  )
  const [paper, setPaper] = useState(layout.paper || 'A4')
  const [first, setFirst] = useState('1'),
    [last, setLast] = useState(String(count))
  const [name, setName] = useState(a.title.replace(/[\\/:*?"<>|]/g, '-').slice(0, 80))
  const [cover, setCover] = useState(!!layout.cover),
    [toc, setToc] = useState(layout.toc)
  const [format, setFormat] = useState<'epub'|'html'>('epub')
  const [recordings, setRecordings] = useState(true)
  const [includeTranscripts,setIncludeTranscripts]=useState(true)
  const [bleed, setBleed] = useState(false)
  const [marks, setMarks] = useState(false)
  const sheet = sheetSize(paper, bleed, marks)
  // GTK's print dialog applies its own page size and printer margins even on named CSS pages.
  const systemPaper = desktop && navigator.userAgent.includes('Linux')
  const portable = mode === 'print' && systemPaper && (bleed || marks || !!layout.margins || a.blocks.some(fullPagePhoto))
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState('')
  useEffect(()=>setStatus(''),[format,name,cover,toc,recordings,includeTranscripts,paper,first,last,bleed,marks])
  const print = mode === 'print'
  const title = print
    ? t('Print book', 'Imprimer le livre')
    : t('Export digital book', 'Exporter le livre numérique')
  const error =
    !headings.length || headings.some((h) => !h.title)
      ? t('Add a title to each chapter.', 'Ajoutez un titre à chaque chapitre.')
      : ''
  const issue = articleIssue(a.blocks, fr, true) ||
      (!a.title.trim() || !validBookLayout(layout)
        ? t('Check the title and layout.', 'Vérifiez le titre et la mise en page.')
        : !rights.exportable(print ? 'pdf' : 'zip', 1) || (portable && !rights.exportable('zip', 1))
          ? t('Not available on this plan.', 'Indisponible avec cette offre.')
          : print
            ? !Number.isInteger(+first) ||
              !Number.isInteger(+last) ||
              +first < 1 ||
              +last > count ||
              +last < +first
              ? t('Check the page range.', 'Vérifiez les pages.')
              : ''
            : error ||
              (!name.trim() || /[\\/:*?"<>|]/.test(name)
                ? t('Check the file name.', 'Vérifiez le nom du fichier.')
                : ''))
  async function submit() {
    if (busy || issue) return
    setBusy(true)
    setStatus('')
    try {
      if (print) {
        const { printInterior } = await import('./bookPrint')
        const source = printSheet(a, fr, {
          paper, cover, toc, bleed, marks, first:+first, last:+last, count,
          fitJacket:systemPaper && !portable,
        })
        const proof = await printInterior(source, a.title, sheet.trim, portable)
        if(portable) {
          const {zipSync,strToU8}=await import('fflate')
          const zip=zipSync({'print.html':strToU8(source)})
          const result=await saveBlob(new Blob([new Uint8Array(zip)],{type:'application/zip'}),'Verso-print.zip')
          setStatus(result==='saved' ? t('Open print.html in Chromium and choose Save as PDF.','Ouvrez print.html dans Chromium et choisissez Enregistrer en PDF.') : t('Cancelled.','Annulé.'))
          return
        }
        setStatus(proof.fallback
          ? t('A system font was substituted. Check the print preview.', 'Une police système a été utilisée. Vérifiez l’aperçu.')
          : t('Choose Save as PDF in the print window.', 'Choisissez Enregistrer en PDF dans la fenêtre d’impression.'))
      } else {
        const blob = format==='html'
          ? (await import('./offlineDigitalBook')).offlineDigitalBook(a,fr,{cover,contents:toc,embedRecordings:recordings,includeTranscripts})
          : await (await import('./digitalBook')).digitalBook(a,fr,cover,toc)
        const result = await saveBlob(blob,name.trim().replace(/\.(epub|zip)$/i,'')+(format==='html'?'.zip':'.epub'))
        if (result === 'saved') setStatus(format==='html'
          ? t('Extract the ZIP and open index.html to read offline.','Extrayez le ZIP et ouvrez index.html pour lire hors ligne.')
          : t('EPUB exported', 'EPUB exporté'))
      }
    } catch {
      setStatus(
        t(
            print?'Could not print. Check the layout, fonts and images.':'Export failed. Check the book and try again.',
            print?'Impression impossible. Vérifiez la mise en page, les polices et les images.':'Échec de l’export. Vérifiez le livre et réessayez.',
        ),
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <dialog
      ref={ref}
      className="wr-book-output"
      aria-label={title}
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.stopPropagation()
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <header className="wr-output-heading"><strong>{title}</strong><button type="button" aria-label={t("Close output","Fermer la sortie")} title={t("Close output","Fermer la sortie")} disabled={busy} onClick={close}><X size={17}/></button></header>
      <div className="wr-output-grid">
        <figure>
          {layout.cover ? (
            <img
              alt={t('Front cover', 'Première de couverture')}
              src={
                'data:image/svg+xml;charset=utf-8,' +
                encodeURIComponent(
                  bookCoverSVG(
                    layout.cover,
                    a.title,
                    layout.author,
                    print ? paper : layout.paper,
                    'front',
                  ),
                )
              }
            />
          ) : (
            <b>{a.title}</b>
          )}
          <figcaption>
            {print ? <>{paper} · {count} {t('editorial pages','pages éditoriales')}</> : <>{a.title} · {chapters} {chapters===1?t('chapter','chapitre'):t('chapters','chapitres')}</>}
          </figcaption>
        </figure>
          <div className="wr-output-fields">
            {print ? (
              <>
                <b>
                  {portable ? t('Save the exact print layout', 'Enregistrer la mise en page exacte') : systemPaper ?
                    t('Print to File · Confirm paper in Page Setup', 'Imprimer dans un fichier · Confirmez le papier dans Mise en page') :
                    t('Save as PDF in the print dialog','Enregistrer en PDF dans la fenêtre d’impression')}
                </b>
                <label>
                  {t('Paper', 'Papier')}
                  <select
                    aria-label={t('Paper', 'Papier')}
                    value={paper}
                    onChange={(e) => setPaper(e.target.value as typeof paper)}
                  >
                    {['A4', 'A5', 'Letter'].map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                </label>
                <small>
                  {t('Trim','Format fini')} · {sheet.trim} × {sheet.height} mm
                  <br/>
                  {t('Print sheet','Feuille')} · {sheet.widthMM} × {sheet.heightMM} mm
                  <br/>
                  {t('Editorial pages', 'Pages éditoriales')} · 1–{count}
                </small>
                <div>
                  {[first, last].map((value, i) => (
                    <label key={i}>
                      {i ? t('Last page', 'Dernière page') : t('First page', 'Première page')}
                      <input
                        type="number"
                        value={value}
                        min="1"
                        max={count}
                        onChange={(e) => (i ? setLast : setFirst)(e.target.value)}
                      />
                    </label>
                  ))}
                </div>
                {layout.cover&&+first===1&&<label>
                  <input type="checkbox" checked={cover} onChange={e=>setCover(e.target.checked)}/>
                  {t('Include cover', 'Inclure la couverture')}
                </label>}
                <label>
                  <input type="checkbox" checked={marks} onChange={e=>setMarks(e.target.checked)}/>
                  {t('Show crop marks','Afficher les traits de coupe')}
                </label>
                <label>
                  <input type="checkbox" checked={bleed} onChange={e=>setBleed(e.target.checked)}/>
                  {t('Add 3 mm bleed','Ajouter 3 mm de fond perdu')}
                </label>
                {systemPaper && <small>{portable ?
                  t('The system dialog may override bleed, marks and custom margins. Extract the ZIP, open print.html in Chromium and use Save as PDF.',
                  'Le système peut modifier le fond perdu, les traits de coupe et les marges personnalisées. Extrayez le ZIP puis imprimez print.html en PDF dans Chromium.') :
                  t('The system controls paper size and printable margins. Confirm this sheet in Page Setup.',
                    'Le système contrôle le format et les marges imprimables. Confirmez cette feuille dans Mise en page.')}</small>}
                <small>{t('Fonts, images and layout are checked before printing. Use actual size and turn off browser headers.',
                  'Les polices, images et la mise en page sont vérifiées avant impression. Imprimez à taille réelle sans en-têtes.')}</small>
              </>
            ) : (
              <>
                <label>
                  {t('Format','Format')}
                  <select aria-label={t('Format','Format')} value={format} onChange={e=>setFormat(e.target.value as typeof format)}>
                    <option value="epub">EPUB 3 · {t('Reflowable text','Texte adaptable')}</option>
                    <option value="html">{t('Offline HTML book (.zip)','Livre HTML hors ligne (.zip)')}</option>
                  </select>
                </label>
                <label>
                  {t('File name', 'Nom du fichier')}
                  <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={cover}
                    disabled={!layout.cover}
                    onChange={(e) => setCover(e.target.checked)}
                  />
                  {t('Include cover', 'Inclure la couverture')}
                </label>
                {format==='html'&&<>
                  <label>
                    <input type="checkbox" checked={recordings} onChange={e=>setRecordings(e.target.checked)}/>
                    {t('Embed local audio and video','Intégrer les fichiers audio et vidéo locaux')}
                  </label>
                  <label>
                    <input type="checkbox" checked={includeTranscripts} onChange={e=>setIncludeTranscripts(e.target.checked)}/>
                    {t('Include attached transcripts','Inclure les transcriptions jointes')}
                  </label>
                </>}
              </>
            )}
            {(!print || (+first === 1 && +last === count)) && (
              <label>
                <input type="checkbox" checked={toc} onChange={(e) => setToc(e.target.checked)} />
                {!print&&format==='html'?t('Link table of contents','Lier le sommaire'):t('Include table of contents', 'Inclure le sommaire')}
              </label>
            )}
            <small>
              {!print&&format==='html'
                ? t('Unzip and open index.html in a browser. Existing captions are retained; external media appears as descriptive text.',
                  'Extrayez le ZIP et ouvrez index.html dans un navigateur. Les légendes sont conservées ; les médias externes restent sous forme de texte.')
                : t('Audio, video and external media appear as text or links.',
                  'Les contenus audio, vidéo et externes apparaissent sous forme de texte ou de liens.')}
            </small>
          </div>
      </div>
      <div className="wr-output-actions">
        <span role="status">{issue || status}</span>
        <button disabled={busy} onClick={close}>
          {t('Cancel', 'Annuler')}
        </button>
        <button disabled={!!issue || busy} onClick={submit}>
          {busy&&print ? t('Checking…','Vérification…') : portable ? t('Save print layout (.zip)','Enregistrer la mise en page (.zip)') : print ? t('Print', 'Imprimer') : t('Export book', 'Exporter le livre')}
        </button>
      </div>
    </dialog>
  )
}
