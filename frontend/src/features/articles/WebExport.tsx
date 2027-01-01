import { useModalFocus } from '../../ui/useModalFocus'
import { useState } from 'react'
import { FileCode, FileText, Globe, Printer, X } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { saveBlob } from '../../adapters/platform'
import { projectExtension } from '../../ports/nativeFiles'
import { writingFile } from '../projects/verso'
import { articleBook, articleBundle } from './articleBook'
import { standaloneArticle } from './standaloneArticle'
import { articleIssue, markdown, photoName } from './articleText'
import type { Article } from './articlePlan'

export function WebExport({
  article: a,
  fr,
  changed,
  close,
}: {
  article: Article
  fr: boolean
  changed: boolean
  close: () => void
}) {
  const t = (en: string, f: string) => (fr ? f : en)
  const rights = usePolicy()
  const ref = useModalFocus()
  const [name, rename] = useState(() =>
    Array.from(a.title.replace(/[\\/:*?"<>|\p{Cc}]/gu, '-').trim() || 'Article')
      .slice(0, 56)
      .join(''),
  )
  const [busy, setBusy] = useState(false)
  const [notice, say] = useState('')
  const [packaged,setPackaged]=useState(false)
  const choices = [
    ['html', Globe, 'HTML', packaged?t('Web page and separate media files','Page web et médias séparés'):t('Standalone offline web page','Page web autonome hors ligne'), packaged?'.zip':'.html'],
    [
      'md',
      FileCode,
      'Markdown',
      packaged?t('Formatted text and separate media files','Texte formaté et médias séparés'):t('Text and public links','Texte et liens publics'),
      packaged?'.zip':'.md',
    ],
    ['pdf', Printer, 'PDF', t('Print or save as PDF', 'Imprimer ou enregistrer en PDF'), '.pdf'],
    [
      'project',
      FileText,
      t('Verso project', 'Projet Verso'),
      t('Editable draft with media', 'Brouillon modifiable avec médias'),
      projectExtension,
    ],
  ] as const
  const [format, choose] = useState<(typeof choices)[number][0]>('html')
  const [include, setInclude] = useState(false)
  // A reviewer name on a scheduled post is not an author credit.
  const [author, credit] = useState(a.editorial?.author||'')
  const [date, setDate] = useState(() => {
    if(a.editorial?.date)return a.editorial.date
    const saved = Date.parse(a.updated)
    return new Date(Number.isFinite(saved) ? saved : Date.now()).toISOString().slice(0, 10)
  })
  const signed = include && format !== 'project'
  const byline = signed ? [author.trim(), date].filter(Boolean).join(' · ') : ''
  const gate = format === 'project' ? null : format === 'pdf' ? 'pdf' : 'zip'
  const issue =
    articleIssue(a.blocks, fr) ||
    (signed && (!author.trim() || !date) && t('Enter an author and date.', 'Indiquez un auteur et une date.')) ||
    (!name.trim() ||
    /[/\\:*?"<>|\p{Cc}]/u.test(name) ||
    /^\.+$/.test(name.trim()) ||
    new Blob([name]).size > 230
      ? t('Choose a valid file name.', 'Choisissez un nom de fichier valide.')
      : changed
        ? t('Save the draft before exporting.', 'Enregistrez le brouillon avant l’export.')
        : gate && !rights.exportable(gate, 1)
          ? rights.exportPlans(gate, 1)
          : '')
  async function save() {
    if (issue || busy) return
    setBusy(true)
    say('')
    try {
      if (format === 'pdf') {
        const { printInterior } = await import('./bookPrint')
        await printInterior(articleBook(a, fr,'book',undefined,byline), name.trim())
        say(
          t(
            'Choose Save as PDF in the print window.',
            'Choisissez Enregistrer en PDF dans la fenêtre d’impression.',
          ),
        )
        return
      }
      let blob: Blob
      if (format === 'project') blob = await writingFile(a)
      else if(!packaged)blob=standaloneArticle(a,fr,format,byline)
      else {
        const { zipSync } = await import('fflate')
        const bundle = articleBundle(a, fr)
        // Only publish the chosen format and referenced assets, never the private draft or CMS settings.
        const body = 'body.' + format
        const files: Record<string, Uint8Array> = {
          [body]: format==='html'
            ? new TextEncoder().encode(articleBook(a,fr,'package',undefined,byline))
            : byline
              ? new TextEncoder().encode(markdown(byline)+'\n\n'+new TextDecoder().decode(bundle[body]))
              : bundle[body],
        }
        for (const b of a.blocks) if (b.src) files[photoName(b)] = bundle[photoName(b)]
        blob = new Blob([new Uint8Array(zipSync(files))], { type: 'application/zip' })
      }
      const result = await saveBlob(
        blob,
        name.trim() + (format === 'project' ? projectExtension : packaged ? '.zip' : format==='html'?'.html':'.md'),
      )
      say(result === 'cancelled' ? t('Cancelled.', 'Annulé.') : t('Export complete.', 'Export terminé.'))
    } catch {
      say(
        t(
          'Could not export. Check the document and available space.',
          'Échec de l’export. Vérifiez le document et l’espace disponible.',
        ),
      )
    } finally {
      setBusy(false)
    }
  }
  return (
    <dialog
      ref={ref}
      className="wr-transfer-dialog"
      aria-labelledby="wr-export-title"
      onKeyDown={(e) => e.stopPropagation()}
      onCancel={(e) => {
        e.preventDefault()
        e.stopPropagation()
        if (!busy) close()
      }}
    >
      <header>
        <h2 id="wr-export-title">{t('Export article', 'Exporter l’article')}</h2>
        <button disabled={busy} aria-label={t('Close', 'Fermer')} onClick={close}>
          <X size={18} />
        </button>
      </header>
      <fieldset disabled={busy}>
        <label>
          {t('File name', 'Nom du fichier')}
          <input
            maxLength={100}
            value={name}
            onChange={(e) => {
              rename(e.target.value)
              say('')
            }}
          />
        </label>
        {choices.map(([id, Icon, label, detail, suffix]) => (
          <label key={id} data-active={format === id}>
            <input
              type="radio"
              name="article-export"
              aria-label={label}
              checked={format === id}
              onChange={() => {
                choose(id)
                say('')
              }}
            />
            <Icon size={18} />
            <span>
              <strong>{label}</strong>
              <small>{detail}</small>
            </span>
            <small>{suffix}</small>
          </label>
        ))}
        {(format==='html'||format==='md')&&<label className="wr-signature">
          <input type="checkbox" checked={packaged} onChange={e=>{setPackaged(e.target.checked);say('')}}/>
          {t('Package media as separate files (.zip)','Médias en fichiers séparés (.zip)')}
        </label>}
        {format!=='project'&&<>
          <label className="wr-signature">
            <input type="checkbox" checked={include} onChange={e=>{setInclude(e.target.checked);say('')}}/>
            {t('Include byline and date','Inclure la signature et la date')}
          </label>
          {signed&&<div className="wr-byline">
            <label>{t('Author','Auteur')}
              <input value={author} maxLength={160} onChange={e=>{credit(e.target.value.replace(/\p{Cc}/gu,''));say('')}}/>
            </label>
            <label>{t('Date','Date')}
              <input type="date" value={date} onChange={e=>{setDate(e.target.value);say('')}}/>
            </label>
          </div>}
        </>}
      </fieldset>
      <p role="status">{issue || notice || (format==='md'&&!packaged?t('Local media becomes descriptive text.','Les médias locaux deviennent du texte descriptif.'):t('Ready to export', 'Prêt pour l’export'))}</p>
      <footer>
        <button disabled={busy} onClick={close}>
          {t('Cancel', 'Annuler')}
        </button>
        <button className="wr-export" onClick={save} disabled={busy || !!issue}>
          {format === 'pdf'
            ? t('Print', 'Imprimer')
            : t('Export ', 'Exporter ') + choices.find((c) => c[0] === format)![2]}
        </button>
      </footer>
    </dialog>
  )
}
