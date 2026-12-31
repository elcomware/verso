import { useState } from 'react'
import { usePolicy } from '../../app/Policy'
import { useModalFocus } from '../../ui/useModalFocus'
import { saveBlob } from '../../adapters/files'
import { bookStructure, defaultLayout, validBookLayout, type BookLayout } from './bookDesign'
import { bookCoverSVG } from './bookCover'
import { articleIssue } from './articleText'
import { articleBook } from './articleBook'
import type { Article } from './articlePlan'
import './bookOutput.css'

export type BookAction = 'contents' | 'print' | 'epub'
type Props = {
  a: Article
  fr: boolean
  mode: BookAction
  close: () => void
  choose: (i: number) => void
  update: (layout: BookLayout) => void
}

export function BookOutput({ a, fr, mode, close, choose, update }: Props) {
  const ref = useModalFocus(),
    rights = usePolicy()
  const t = (en: string, french: string) => (fr ? french : en)
  const layout = a.layout || defaultLayout
  const sheets = bookStructure(a.blocks, fr, layout)
  const count = sheets.at(-1)?.sheet || 1
  const headings = a.blocks.flatMap((b, i) =>
    b.kind === 'h2' ? [{ i, title: b.text.trim(), folio: sheets[i].folio }] : [],
  )
  const [paper, setPaper] = useState(layout.paper || 'A4')
  const [first, setFirst] = useState('1'),
    [last, setLast] = useState(String(count))
  const [name, setName] = useState(a.title.replace(/[\\/:*?"<>|]/g, '-').slice(0, 80))
  const [cover, setCover] = useState(!!layout.cover),
    [toc, setToc] = useState(layout.toc)
  const [busy, setBusy] = useState(false),
    [status, setStatus] = useState('')
  const contents = mode === 'contents',
    print = mode === 'print'
  const title = contents
    ? t('Contents', 'Sommaire')
    : print
      ? t('Print book', 'Imprimer le livre')
      : t('Export digital book', 'Exporter le livre numérique')
  const error =
    !headings.length || headings.some((h) => !h.title)
      ? t('Add a title to each chapter.', 'Ajoutez un titre à chaque chapitre.')
      : ''
  const issue = contents
    ? error
    : articleIssue(a.blocks, fr, true) ||
      (!a.title.trim() || !validBookLayout(layout)
        ? t('Check the title and layout.', 'Vérifiez le titre et la mise en page.')
        : !rights.exportable(print ? 'pdf' : 'zip', 1)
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
    if (contents) {
      if (!layout.toc) update({ ...layout, toc: true })
      setStatus(t('Contents up to date', 'Sommaire à jour'))
      return
    }
    setBusy(true)
    setStatus('')
    try {
      if (print) {
        const { printInterior } = await import('./bookPrint')
        const whole = +first === 1 && +last === count
        await printInterior(
          articleBook(
            { ...a, layout: { ...layout, paper, toc: toc && whole } },
            fr,
            'book',
            whole ? undefined : { first: +first, last: +last },
          ),
        )
      } else {
        const { digitalBook } = await import('./digitalBook')
        const result = await saveBlob(
          await digitalBook(a, fr, cover, toc),
          name.trim().replace(/\.epub$/i, '') + '.epub',
        )
        if (result === 'saved') setStatus(t('EPUB exported', 'EPUB exporté'))
      }
    } catch {
      setStatus(
        t(
          'Export failed. Check the book and try again.',
          'Échec de l’export. Vérifiez le livre et réessayez.',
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
      <strong>{title}</strong>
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
            {print ? paper : a.title} · {headings.length} {t('chapters', 'chapitres')}
          </figcaption>
        </figure>
        {contents ? (
          <div className="wr-contents">
            <h2>{title}</h2>
            {headings.map((h) => (
              <button key={h.i} onClick={() => choose(h.i)}>
                <span>{h.title}</span>
                <b>{h.folio}</b>
              </button>
            ))}
          </div>
        ) : (
          <div className="wr-output-fields">
            {print ? (
              <>
                <b>
                  {t(
                    'Save as PDF in the print dialog',
                    'Enregistrer en PDF dans la fenêtre d’impression',
                  )}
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
              </>
            ) : (
              <>
                <b>EPUB 3 · {t('Reflowable text', 'Texte adaptable')}</b>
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
              </>
            )}
            {(!print || (+first === 1 && +last === count)) && (
              <label>
                <input type="checkbox" checked={toc} onChange={(e) => setToc(e.target.checked)} />
                {t('Include table of contents', 'Inclure le sommaire')}
              </label>
            )}
            <small>
              {t(
                'Audio, video and external media appear as text or links.',
                'Les contenus audio, vidéo et externes apparaissent sous forme de texte ou de liens.',
              )}
            </small>
          </div>
        )}
      </div>
      <div className="wr-output-actions">
        <span role="status">{issue || status}</span>
        <button disabled={busy} onClick={close}>
          {contents ? t('Back to book', 'Retour au livre') : t('Cancel', 'Annuler')}
        </button>
        <button disabled={!!issue || busy} onClick={submit}>
          {contents
            ? t('Update contents', 'Actualiser le sommaire')
            : print
              ? t('Print', 'Imprimer')
              : t('Export book', 'Exporter le livre')}
        </button>
      </div>
    </dialog>
  )
}
