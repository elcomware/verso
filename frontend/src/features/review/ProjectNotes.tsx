import { profileKeys } from '../../adapters/profileKeys.ts'
import { useEffect, useRef, useState } from 'react'
import { Check, Clock3, FileText, LockKeyhole, RotateCcw } from 'lucide-react'
import { id } from '../projects/model'
import { localNamespace } from '../../adapters/platform'
import {
  commentAnchor,
  displayMoment,
  locateComment,
  maxCommentLength,
  maxComments,
  parseMoment,
  type ReviewComment,
} from './reviewComments'
import { frameClock } from '../animation/timing'
import type { EditorProps } from '../../app/types'
import './projectNotes.css'

export type ReviewClock = {
  playhead?: number
  seekNote?: (seconds: number) => void
  pauseNotes?: () => void
}

export function ProjectNotes({
  x,
  playhead,
  seekNote,
  close,
}: ReviewClock & {
  x: EditorProps
  close: () => void
}) {
  const { p, i } = x
  const fr = p.locale === 'fr'
  const t = (en: string, french: string) => (fr ? french : en)
  const comments = p.reviewComments ?? []
  const clock = frameClock(p.pages)
  const endMs = Math.round(clock.duration * 1000)
  const [timed, setTimed] = useState(playhead !== undefined)
  const [position, setPosition] = useState(() =>
    displayMoment(Math.min(endMs - 1, Math.round((playhead ?? clock.cuts[i]?.start ?? 0) * 1000))),
  )
  const [text, write] = useState('')
  const [personal, setPersonal] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, fail] = useState('')
  const [retrySave, allowRetry] = useState(false)
  const [notice, report] = useState('')
  const saving = useRef(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])
  // Legacy personal notes are never copied into a portable project, nor are
  // unscoped legacy keys opened from a signed-in workspace.
  const scope = localNamespace()
  const localKey = scope === profileKeys.device ? 'studio:notes:' + p.id : scope + ':notes:' + p.id
  const [privateText, setPrivateText] = useState(() => {
    try {
      return localStorage.getItem(localKey) ?? ''
    } catch {
      return ''
    }
  })

  const anchor = commentAnchor(p, i, timed ? parseMoment(position) : undefined)
  function pin(index: number, ms?: number) {
    return 'Page ' + (index + 1) + (ms == null ? '' : ' · ' + displayMoment(ms))
  }
  function switchTab(value: boolean) {
    setPersonal(value)
    fail('')
    report('')
  }
  async function persist(change?: (revision: number) => ReviewComment[]) {
    if (saving.current) return
    saving.current = true
    let applied = !change
    setBusy(true)
    fail('')
    report('')
    try {
      // Flush the artwork first. The project's revision field only records
      // the revision it opened with. Autosaves advance the live store instead.
      await x.save()
      if (!mounted.current) return
      if (change) {
        const revision = x.lastRevision?.()
        if (!revision)
          throw Error(t('Save the project before commenting.', 'Enregistrez le projet avant de commenter.'))
        x.edit({ reviewComments: change(revision) })
        applied = true
        await x.save()
      }
      report(t('Saved with this project.', 'Enregistré dans ce projet.'))
    } catch (e) {
      allowRetry(applied)
      fail(e instanceof Error ? e.message : t('Unable to save.', 'Enregistrement impossible.'))
    } finally {
      saving.current = false
      setBusy(false)
    }
  }
  function add() {
    if (!text.trim() || !anchor || comments.length >= maxComments) return
    void persist((revision) => {
      const item: ReviewComment = {
        ...anchor,
        id: id(),
        text: text.trim(),
        createdMs: Date.now(),
        revision,
        locale: p.locale,
        state: 'open',
      }
      write('')
      return [item, ...comments]
    })
  }

  return (
    <section className="project-notes" lang={p.locale} aria-busy={busy}>
      <div role="group" aria-label={t('Note storage', 'Stockage des notes')} className="note-switch">
        <button data-access="action.review.comments" disabled={busy} aria-pressed={!personal} onClick={() => switchTab(false)}>
          {t('Comments', 'Commentaires')} · {comments.filter((c) => c.state === 'open').length}
        </button>
        <button data-access="action.review.private_note" disabled={busy} aria-pressed={personal} onClick={() => switchTab(true)}>
          <LockKeyhole aria-hidden />
          {t('Private note', 'Note privée')}
        </button>
      </div>
      {personal ? (
        <>
          <small>
            {t(
              'Only on this device, outside the project and its backups.',
              'Sur cet appareil uniquement, hors du projet et de ses sauvegardes.',
            )}
          </small>
          <textarea data-access="action.review.notes"
            aria-label="Notes"
            rows={5}
            maxLength={5000}
            value={privateText}
            onChange={(e) => {
              setPrivateText(e.target.value)
              report('')
            }}
          />
          <button
            className="note-save"
            onClick={() => {
              try {
                localStorage.setItem(localKey, privateText)
                fail('')
                report(t('Saved on this device.', 'Enregistré sur cet appareil.'))
              } catch {
                fail(
                  t(
                    'Storage is full. Copy this note before closing.',
                    'Stockage plein. Copiez la note avant de fermer.',
                  ),
                )
              }
            }}
          >
            {t('Save note', 'Enregistrer la note')}
          </button>
        </>
      ) : (
        <>
          <small>
            {t(
              'Comments travel with the editable project, including backups and sync.',
              'Les commentaires accompagnent le projet modifiable, les sauvegardes et la synchronisation.',
            )}
          </small>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              add()
            }}
          >
            <div
              className="note-anchor"
              role="group"
              aria-label={t('Attach comment to', 'Joindre le commentaire à')}
            >
              <button type="button" aria-pressed={!timed} disabled={busy} onClick={() => setTimed(false)}>
                <FileText aria-hidden />
                {pin(i)}
              </button>
              <button type="button" aria-pressed={timed} disabled={busy} onClick={() => setTimed(true)}>
                <Clock3 aria-hidden />
                {t('Time', 'Instant')}
              </button>
              {timed && (
                <input data-access="action.review.timestamp"
                  value={position}
                  disabled={busy}
                  aria-label={t('Timestamp', 'Horodatage')}
                  aria-invalid={!anchor}
                  onChange={(e) => setPosition(e.target.value)}
                  placeholder="00:08"
                  maxLength={9}
                />
              )}
            </div>
            {!anchor && (
              <small role="alert">
                {t('Enter a time from 00:00 up to, but before ', 'Saisissez un instant de 00:00 à ')}
                {displayMoment(endMs)}
                {fr ? ' exclu.' : '.'}
              </small>
            )}
            <textarea data-access="action.review.review_comment"
              disabled={busy}
              value={text}
              rows={2}
              aria-label={t('Review comment', 'Commentaire')}
              placeholder={t('What needs attention?', 'Quel point faut-il revoir ?')}
              maxLength={maxCommentLength}
              onChange={(e) => {
                write(e.target.value)
                report('')
              }}
            />
            <div className="note-row">
              {anchor && <small>{pin(anchor.pageNumber - 1, anchor.moment?.atMs)}</small>}
              <button data-access="action.review.add_comment"
                type="submit"
                className="note-save"
                disabled={!anchor || busy || !text.trim() || comments.length >= maxComments}
              >
                {t('Add comment', 'Commenter')}
              </button>
            </div>
            {comments.length >= maxComments && (
              <small role="alert">{t('Comment limit reached.', 'Limite de commentaires atteinte.')}</small>
            )}
          </form>
        </>
      )}
      {error && (
        <div role="alert">
          {error}{' '}
          {!personal && retrySave && (
            <button disabled={busy} onClick={() => void persist()}>
              {t('Retry save', 'Réessayer')}
            </button>
          )}
        </div>
      )}
      {notice && <small role="status">{notice}</small>}
      {!personal &&
        comments.map((c) => {
          const at = locateComment(p, c)
          const done = c.state === 'resolved'
          const original = pin(c.pageNumber - 1, c.moment?.atMs)
          const location = at && pin(at.index, c.moment ? at.ms : undefined)
          return (
            <article key={c.id} className="note-entry" data-state={c.state}>
              <div className="note-row">
                <button
                  disabled={!at || busy}
                  title={
                    at && c.moment && !seekNote
                      ? t(
                          'Go to this page. Use the video editor for the exact time.',
                          'Aller à cette page. Ouvrez le montage vidéo pour voir cet instant précis.',
                        )
                      : undefined
                  }
                  onClick={() => {
                    if (!at) return
                    if (seekNote) seekNote(at.ms / 1000)
                    else x.select(at.index)
                    close()
                  }}
                >
                  {c.moment ? <Clock3 aria-hidden /> : <FileText aria-hidden />}
                  {location ?? t('No longer in this edit', 'Absent du montage')}
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    void persist(() =>
                      comments.map((item) =>
                        item.id === c.id ? { ...item, state: done ? 'open' : 'resolved' } : item,
                      ),
                    )
                  }
                >
                  {done ? <RotateCcw aria-hidden /> : <Check aria-hidden />}
                  {done ? t('Reopen', 'Rouvrir') : t('Resolve', 'Résoudre')}
                </button>
              </div>
              <p lang={c.locale} dir="auto">
                {c.text}
              </p>
              <small>
                {done && t('Resolved · ', 'Résolu · ')}
                {c.projectId === p.id
                  ? t('Local revision ', 'Révision locale ')
                  : t('Source revision ', 'Révision source ')}
                {c.revision}
                {location !== original && ' · ' + original}
                {' · ' + c.locale.toUpperCase() + ' · '}
                <time dateTime={new Date(c.createdMs).toISOString()}>
                  {new Date(c.createdMs).toLocaleString(fr ? 'fr' : 'en', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}
                </time>
              </small>
            </article>
          )
        })}
    </section>
  )
}
