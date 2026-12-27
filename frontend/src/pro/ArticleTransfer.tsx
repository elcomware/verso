import { useState } from 'react'
import { CalendarPlus, Clipboard, Download, FileCode, Copy } from 'lucide-react'
import { saveBlob, studioFetch } from '../platform'
import { StudioHelp } from './StudioHelp'
import { articleIssue, htmlBody, markdownBody, textBody } from './articleText.ts'
import { articleFile, articleSite, calendarReminder, type Article } from './articlePlan'

type Props = { article: Article; fr: boolean; now: number; canPublish: boolean; changed: boolean }
type Mode = 'rich' | 'plain' | 'html' | 'markdown' | 'headline' | 'excerpt'
export function ArticleTransfer({ article: a, fr, now, canPublish, changed }: Props) {
  const t = (en: string, f: string) => (fr ? f : en)
  const [mode, setMode] = useState<Mode>('rich')
  const [notice, say] = useState('')
  const [fallback, setFallback] = useState(false)
  const [payload, setPayload] = useState('')
  const [busy, setBusy] = useState(false)
  const error = articleIssue(a.blocks, fr)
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
  const previewEligible =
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
  async function save(calendar: boolean) {
    setBusy(true)
    say('')
    try {
      let blob: Blob
      if (calendar) blob = new Blob([calendarReminder(a, fr)], { type: 'text/calendar' })
      else {
        const { zipSync, strToU8 } = await import('fflate')
        const guide = [
          t('Open the intended site and create a draft.', 'Ouvrez le site et créez un brouillon.'),
          a.site,
          t('Title', 'Titre'),
          a.title,
          t('Excerpt', 'Extrait'),
          a.excerpt,
          t('Slug', 'Identifiant'),
          a.slug,
          t('Target time in UTC', 'Heure prévue en UTC'),
          a.scheduledAt,
          a.zone,
          t(
            'Paste body.html in the HTML editor or use the Markdown or plain text version.',
            'Collez body.html dans l’éditeur HTML ou utilisez la version Markdown ou texte.',
          ),
          t(
            'Verify the order, alt text, photo rights and links. Check for an existing scheduled copy before publishing once.',
            'Vérifiez l’ordre, les descriptions, les droits et les liens. Vérifiez le planning avant de publier une seule fois.',
          ),
          t('This export does not send or schedule anything.', 'Cet export ne publie et ne programme rien.'),
        ].join('\n\n')
        const zip = zipSync({
          'README.txt': strToU8(
            guide +
              '\n\n' +
              t(
                'Import article.json in Studio to review a new draft. No approval transfers.',
                'Importez article.json dans Studio pour relire une nouvelle copie sans validation.',
              ),
          ),
          'article.json': strToU8(articleFile(a)),
          'body.html': strToU8(html),
          'body.md': strToU8(md),
          'body.txt': strToU8(plain),
        })
        blob = new Blob([new Uint8Array(zip)], { type: 'application/zip' })
      }
      const result = await saveBlob(
        blob,
        'article-' + a.id.slice(0, 12) + '-r' + a.revision + (calendar ? '.ics' : '.zip'),
      )
      say(
        result === 'cancelled'
          ? t('Cancelled.', 'Annulé.')
          : calendar
            ? t(
                'Import the reminder in your calendar. Update it manually if you change or cancel this date.',
                'Importez le rappel dans votre agenda. Modifiez-le si la date change ou est annulée.',
              )
            : t(
                'Export requested. The package contains text and links only.',
                'Export demandé. Le dossier contient uniquement du texte et des liens.',
              ),
      )
    } catch {
      say(t('Check available space and retry.', 'Vérifiez l’espace disponible et réessayez.'))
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
      <h3>
        <Clipboard size={17} />
        {t('Copy to your CMS', 'Copier vers le CMS')}
        <StudioHelp fr={fr} icon={Clipboard} tone="blue" title={t('How to paste an article', 'Comment coller un article')}
          footer={t('Only links to images are included.', 'Les images sont fournies sous forme de liens.')}>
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
      {error && body && <p>{error}</p>}
      {invalidSite && (
        <p>
          {t(
            'Enter a complete HTTPS site address without parameters or clear it before exporting.',
            'Saisissez une adresse HTTPS complète sans paramètres ou effacez-la avant d’exporter.',
          )}
        </p>
      )}
      {changed && (
        <p>
          {t('Save the draft before exporting the ZIP.', 'Enregistrez le brouillon avant d’exporter le ZIP.')}
        </p>
      )}
      <button onClick={() => save(false)} disabled={busy || !!error || invalidSite || changed}>
        <Download size={15} />
        {t('Export article ZIP', 'Exporter l’article ZIP')}
      </button>
      {a.status === 'queued' && Date.parse(a.scheduledAt) > now && (
        <button disabled={busy} onClick={() => save(true)}>
          <CalendarPlus size={16} />
          {t('Calendar reminder', 'Rappel calendrier')}
        </button>
      )}
      {previewEligible && (
        <>
          <button disabled={busy} aria-expanded={!!payload} onClick={inspect}>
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
              <textarea
                aria-label={t('Request preview', 'Aperçu de la requête')}
                readOnly
                rows={9}
                value={payload}
              />
            </>
          )}
        </>
      )}
      {notice && <p role="status">{notice}</p>}
    </section>
  )
}
