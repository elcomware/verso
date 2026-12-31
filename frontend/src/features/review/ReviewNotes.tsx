import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { id, type Locale } from '../projects/model'
import { studioFetch } from '../../adapters/platform'
import { displayMoment } from './reviewComments'
import './reviewNotes.css'

export type CampaignPosition = {
  available: boolean
  pageId: string
  atMs: number
  locale: Locale
  pause: () => void
  jump: (ms: number, locale: Locale) => void
}
type Input = Pick<CampaignPosition, 'pageId' | 'atMs' | 'locale'> & { id: string; fingerprint: string }
type Note = Input & { text: string; pageNumber: number }
type Thread = { delivery: string; fingerprint: string; revision: number; status: string; startMs?: number; notes: Note[] }
type Reference = { delivery: string; fingerprint: string; revision: number }

export async function fetchThread(ref: Reference, note?: Input & { text: string }) {
  const path = '/api/deliveries/' + encodeURIComponent(ref.delivery) + '/comments'
  const r = await studioFetch(
    path,
    note
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(note) }
      : { cache: 'no-store' },
  )
  if (!r.ok) throw Error()
  const data: Thread = await r.json()
  if (
    data.delivery !== ref.delivery ||
    data.fingerprint !== ref.fingerprint ||
    data.revision !== ref.revision ||
    !Array.isArray(data.notes) ||
    data.notes.some((n) => n.fingerprint !== ref.fingerprint) ||
    (note &&
      !data.notes.some(
        (n) =>
          n.id === note.id &&
          n.atMs === note.atMs &&
          n.text === note.text.trim() &&
          n.pageId === note.pageId &&
          n.locale === note.locale,
      ))
  )
    throw Error()
  return data
}

export function ReviewNotes({
  delivery,
  fingerprint,
  revision,
  fr,
  position,
  stillPageId,
  requestChanges,
  drafting,
  disabled,
}: Reference & {
  fr?: boolean
  position?: CampaignPosition
  stillPageId?: string
  requestChanges?: boolean
  drafting: (editing: boolean) => void
  disabled: boolean
}) {
  const [draft, pin] = useState<Input>()
  const field = useRef<HTMLTextAreaElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const editing = useRef(false)
  const generation = useRef(0)
  useLayoutEffect(() => {
    if (draft) field.current?.focus()
    else if (editing.current) trigger.current?.focus()
    editing.current = !!draft
  }, [draft])
  function dismiss() {
    write('')
    pin(undefined)
    drafting(false)
    fail(false)
  }
  const [text, write] = useState('')
  const [notes, set] = useState<Note[]>()
  const [busy, wait] = useState(false)
  const [error, fail] = useState(false)
  const [visible, show] = useState(!!position || !!stillPageId)
  const [start, anchor] = useState<number>()
  const [refresh, reload] = useState(0)
  const t = (en: string, french: string) => (fr ? french : en)
  useEffect(() => {
    if (!visible) return
    const request = ++generation.current
    fail(false)
    fetchThread({ delivery, fingerprint, revision })
      .then((thread) => {
        if (request !== generation.current) return
        set(thread.notes)
        anchor(thread.status === 'awaiting' && Number.isInteger(thread.startMs) ? thread.startMs : undefined)
      })
      .catch(() => {
        if (request === generation.current) fail(true)
      })
    return () => {
      generation.current++
    }
  }, [visible, delivery, fingerprint, revision, refresh])
  // A reviewer can discuss the frozen image without reading the project.
  // Only the matching server revision supplies this page's actual start.
  const target = position ?? (stillPageId && start !== undefined
    ? { pageId: stillPageId, atMs: start, locale: fr ? 'fr' as const : 'en' as const }
    : undefined)
  async function post() {
    if (!target || !draft || !text.trim() || busy || disabled) return
    generation.current++
    wait(true)
    fail(false)
    try {
      const next = await fetchThread({ delivery, fingerprint, revision }, { ...draft, text })
      set(next.notes)
      dismiss()
    } catch {
      fail(true)
      window.dispatchEvent(new Event('studio:queuechange'))
    } finally {
      wait(false)
    }
  }
  function begin() {
    if (!target) return
    position?.pause()
    drafting(true)
    pin({ id: id(), pageId: target.pageId, atMs: target.atMs, locale: target.locale, fingerprint })
  }
  return (
    <section
      className="ri-notes"
      aria-busy={busy}
      aria-label={t('Campaign comments', 'Commentaires de campagne')}
    >
      {!position && !stillPageId && (
        <button type="button" className="sb" aria-expanded={visible} onClick={() => show(!visible)}>
          {visible
            ? t('Hide comments', 'Masquer les commentaires')
            : t('View comments', 'Voir les commentaires')}
        </button>
      )}
      {target && !draft && (
        <button
          type="button"
          className="sb"
          ref={trigger}
          disabled={disabled || !notes || notes.length >= 100}
          onClick={begin}
        >
          {position
            ? t('Comment at ', 'Commenter à ') + displayMoment(position.atMs)
            : requestChanges ? t('Request changes', 'Demander des modifications') : t('Comment on this delivery', 'Commenter cet envoi')}
        </button>
      )}
      {draft && target && (
        <>
          <label>
            {t('Comment at ', 'Commenter à ')}
            {displayMoment(draft.atMs)} · {draft.locale.toUpperCase()}
            <textarea
              ref={field}
              maxLength={600}
              rows={2}
              disabled={busy}
              value={text}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          <small>
            {t(
              'Saved with this review only. The editable project stays unchanged.',
              'Ce commentaire reste dans la validation. Le projet modifiable reste intact.',
            )}
          </small>
          <div>
            <button
              className="sb dark"
              type="button"
              disabled={busy || !text.trim()}
              onClick={() => void post()}
            >
              {requestChanges ? t('Save request','Enregistrer la demande') : t('Save comment', 'Enregistrer')}
            </button>
            <button className="sb" type="button" disabled={busy} onClick={dismiss}>
              {t('Cancel', 'Annuler')}
            </button>
          </div>
        </>
      )}
      {visible && error && (
        <div role="alert">
          {draft
            ? t(
                'Save not confirmed. Retry the same comment or refresh to check.',
                'Enregistrement non confirmé. Réessayez ou actualisez pour vérifier.',
              )
            : t(
                'Comments unavailable. Check the connection and request.',
                'Commentaires indisponibles. Vérifiez la connexion et la demande.',
              )}
          <button className="sb" type="button" onClick={() => reload((n) => n + 1)}>
            {t('Refresh', 'Actualiser')}
          </button>
        </div>
      )}
      {visible && notes?.length === 0 && !position && (
        <small>{t('No campaign comments.', 'Aucun commentaire de campagne.')}</small>
      )}
      {visible && notes?.length === 100 && (
        <small>{t('Comment limit reached.', 'Limite de commentaires atteinte.')}</small>
      )}
      {visible &&
        notes?.map((note) => {
          const label =
            'Page ' + note.pageNumber + ' · ' + displayMoment(note.atMs) + ' · ' + note.locale.toUpperCase()
          return (
            <div key={note.id}>
              {position ? (
                <button className="sb" type="button" onClick={() => position.jump(note.atMs, note.locale)}>
                  {label}
                </button>
              ) : (
                <small>{label}</small>
              )}
              <p lang={note.locale} dir="auto">
                {note.text}
              </p>
            </div>
          )
        })}
    </section>
  )
}
