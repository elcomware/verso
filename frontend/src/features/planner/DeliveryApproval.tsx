import { StyledCaption } from '../publishing/StyledCaption'
import { useEffect, useRef, useState } from 'react'
import { ReviewNotes, fetchThread, type CampaignPosition } from '../review/ReviewNotes'
import { studioFetch } from '../../adapters/platform'
import { usePolicy } from '../../app/Policy'
import './deliveryApproval.css'

export type ApprovalSource = { projectId: string; pageId: string; revision: number }
export type Audience = 'public' | 'limited'
export type Approval = ApprovalSource & {
  target?: import('./ConnectedAccounts').Target
  audience: Audience
  channel: string
  account?: string
  auto: boolean
  output: string
  fingerprint: string
  approver?: string
  approvedAt?: string
  invalidatedAt?: string
}
type Props = {
  item: { styles?:import('./socialSchedule').Piece[]; id: string; caption: string; alt: string; status: string; approval?: Approval }
  refresh?: () => void
  fr?: boolean
  requestChanges?:boolean
  position?: CampaignPosition
  onApproved?: () => void
}

export function DeliveryApproval({ item, refresh, fr, position, onApproved, requestChanges }: Props) {
  const { can } = usePolicy()
  const approver = can('jobs.approve')
  const [open, show] = useState(false)
  const [withdrawing, confirmWithdrawal] = useState(false)
  const [image, preview] = useState('')
  const [name, rename] = useState('')
  const [reviewed, review] = useState(false)
  const [drafting, setDrafting] = useState(false)
  const blocked = drafting || position?.available === false
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const pending = approver && item.status === 'awaiting'
  const [offline, disconnected] = useState(!navigator.onLine)
  const [stale, requireReview] = useState(!navigator.onLine)
  const connection = useRef(0)
  // Discard confirmation and in-flight previews on disconnect. No approval
  // request is ever queued for background submission or automatically retried.
  function discard() {
    connection.current++
    show(false)
    review(false)
    preview('')
    requireReview(true)
  }
  useEffect(() => {
    if (!pending) return
    const offline = () => {
      disconnected(true)
      discard()
    }
    const online = () => {
      disconnected(false)
      window.dispatchEvent(new Event('studio:queuechange'))
    }
    window.addEventListener('offline', offline)
    window.addEventListener('online', online)
    return () => {
      window.removeEventListener('offline', offline)
      window.removeEventListener('online', online)
    }
  }, [pending])
  const a = item.approval
  if (!a) return null
  const t = (en: string, french: string) => (fr ? french : en)
  const url = '/api/deliveries/' + encodeURIComponent(item.id)
  const eligible = approver && ['queued', 'manual'].includes(item.status)
  const audience = a.audience === 'public' ? t('Public', 'Public') : t('Limited audience', 'Public restreint')
  async function inspect() {
    if (!approver || !a || blocked || !navigator.onLine) return
    position?.pause()
    const epoch = connection.current
    fail('')
    wait(true)
    review(false)
    show(true)
    try {
      if (stale) {
        const thread = await fetchThread({
          delivery: item.id,
          fingerprint: a.fingerprint,
          revision: a.revision,
        })
        if (thread.status !== 'awaiting') {
          window.dispatchEvent(new Event('studio:queuechange'))
          throw Error()
        }
      }
      const r = await studioFetch(url + '/media', { cache: 'no-store' })
      if (!r.ok) throw Error()
      const { image } = await r.json()
      if (typeof image !== 'string' || !/^data:image\/(png|jpeg);base64,/.test(image)) throw Error()
      const photo = new Image()
      photo.src = image
      await photo.decode()
      if (epoch !== connection.current || !navigator.onLine) return
      requireReview(false)
      preview(image)
    } catch {
      fail(t('The saved image is unavailable. Refresh the queue.', 'Image indisponible. Actualisez la file.'))
    } finally {
      wait(false)
    }
  }
  async function decide(action: 'approve' | 'withdraw') {
    if (
      !approver ||
      !a ||
      busy ||
      (action === 'approve' && (blocked || !image || !name.trim() || !reviewed || stale || !navigator.onLine))
    )
      return
    fail('')
    wait(true)
    try {
      const r = await studioFetch(url + '/' + action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fingerprint: a.fingerprint,
          ...(action === 'approve' ? { approver: name.trim(), reviewed } : {}),
        }),
      })
      const data = await r.json()
      if (
        !r.ok ||
        data.id !== item.id ||
        data.fingerprint !== a.fingerprint ||
        !(action === 'approve' ? ['queued', 'manual'] : ['held']).includes(data.status)
      )
        throw Error()
      show(false)
      confirmWithdrawal(false)
      preview('')
      review(false)
      rename('')
      if (action === 'approve') onApproved?.()
    } catch {
      if (action === 'approve') discard()
      fail(
        t(
          'Decision not confirmed. Check the project, schedule and queue before trying again.',
          'Décision non confirmée. Vérifiez le projet, la date et la file avant de réessayer.',
        ),
      )
    } finally {
      wait(false)
      window.dispatchEvent(new Event('studio:queuechange'))
      refresh?.()
    }
  }
  const stamp = (date: string) => new Date(date).toLocaleString(fr ? 'fr' : 'en')
  return (
    <section className="delivery-approval" aria-busy={busy} lang={fr ? 'fr' : 'en'}>
      <strong>
        {t('Local revision ', 'Révision locale ')}
        {a.revision} · {a.output === 'image/png' ? 'PNG' : 'JPEG'} · {audience}
      </strong>
      <small>
        {a.channel}
        {a.account ? ' · ' + a.account : ''}{a.target && ' · '+a.target.name+' · '+a.target.handle} ·{' '}
        {a.auto ? t('Automatic posting', 'Publication automatique') : t('Manual handoff', 'Envoi manuel')} ·{' '}
        {a.fingerprint.slice(0, 12)}
      </small>
      {a.approvedAt && (
        <span>
          {t('Local approval by ', 'Approbation locale de ')}
          {a.approver} · {stamp(a.approvedAt)}
        </span>
      )}
      {a.invalidatedAt && (
        <span>
          {t('Review invalidated', 'Validation annulée')} · {stamp(a.invalidatedAt)}
        </span>
      )}
      <ReviewNotes
        delivery={item.id}
        fingerprint={a.fingerprint}
        revision={a.revision}
        fr={fr}
        position={can('jobs.comment') ? position : undefined}
        requestChanges={requestChanges}
        stillPageId={(requestChanges || !can('projects.read')) && can('jobs.comment') && item.status === 'awaiting' ? a.pageId : undefined}
        disabled={busy || position?.available === false}
        drafting={(editing) => {
          if (editing) review(false)
          setDrafting(editing)
        }}
      />
      {!approver && item.status === 'awaiting' && (
        <small>{t('Waiting for an authorised approver.', 'En attente d’une approbation autorisée.')}</small>
      )}
      {position && (
        <small>
          {t(
            'Comments refer to the campaign. Approval covers the saved image, text, audience and destination.',
            'Les commentaires concernent la campagne. Vous validez l’image enregistrée, le texte, le public et la destination.',
          )}
        </small>
      )}
      {pending && stale && (
        <span role="status">
          {offline
            ? t(
                'Offline. Reconnect to review and confirm this delivery.',
                'Hors ligne. Reconnectez-vous pour vérifier et confirmer cet envoi.',
              )
            : t(
                'Review the saved output again and reconfirm before approval.',
                'Vérifiez à nouveau le contenu et confirmez votre approbation.',
              )}
        </span>
      )}
      {pending && !open && (
        <button type="button" className="sb" disabled={offline || busy || blocked} onClick={inspect}>
          {t('Review saved output', 'Examiner le contenu enregistré')}
        </button>
      )}
      {pending && open && (
        <>
          {image && <img src={image} alt={item.alt || t('Saved output', 'Contenu enregistré')} />}
          <p>{item.styles?.length ? <StyledCaption parts={item.styles}/> : item.caption || t('No caption', 'Sans légende')}</p>
          <p>
            {t('Alt text', 'Texte alternatif')} · {item.alt || t('None', 'Aucun')}
          </p>
          <label>
            {t('Your name', 'Votre nom')}
            <input
              type="text"
              autoComplete="off"
              maxLength={60}
              disabled={busy}
              value={name}
              onChange={(e) => {
                rename(e.target.value)
                review(false)
              }}
            />
          </label>
          <small>
            {t(
              'This name is recorded on this device. It does not verify a client’s identity.',
              'Ce nom est enregistré sur cet appareil. Il ne vérifie pas l’identité d’un client.',
            )}
          </small>
          <label className="delivery-confirm">
            <input
              type="checkbox"
              checked={reviewed}
              disabled={busy || blocked || !image || !name.trim()}
              onChange={(e) => review(e.target.checked)}
            />
            {a.auto
              ? t(
                  'I approve public posting of this image and copy to ',
                  'J’autorise la publication de cette image et du texte sur ',
                ) + (a.account || '')
              : t(
                  'I approve this image, copy, audience and destination for manual handoff.',
                  'Je valide cette image, le texte, le public et la destination pour un envoi manuel.',
                )}
          </label>
          <div>
            <button
              type="button"
              className="sb dark"
              disabled={busy || blocked || !reviewed}
              onClick={() => void decide('approve')}
            >
              {t('Approve delivery', 'Approuver l’envoi')}
            </button>
            <button
              type="button"
              className="sb"
              disabled={busy}
              onClick={() => {
                show(false)
                preview('')
                review(false)
              }}
            >
              {t('Close review', 'Fermer')}
            </button>
          </div>
        </>
      )}
      {eligible && (
        <>
          <small>
            {t(
              'To change the media, copy, audience, destination or time, withdraw and prepare a new delivery.',
              'Pour modifier le média, le texte, le public, la destination ou l’heure, annulez la validation et préparez un nouvel envoi.',
            )}
          </small>
          {withdrawing ? (
            <div>
              <button type="button" className="sb" disabled={busy} onClick={() => confirmWithdrawal(false)}>
                {t('Keep approval', 'Conserver l’approbation')}
              </button>
              <button
                type="button"
                className="sb dark"
                disabled={busy}
                onClick={() => void decide('withdraw')}
              >
                {t('Confirm withdrawal', 'Confirmer le retrait')}
              </button>
            </div>
          ) : (
            <button type="button" className="sb" disabled={busy} onClick={() => confirmWithdrawal(true)}>
              {t('Withdraw approval and hold', 'Retirer l’approbation et suspendre')}
            </button>
          )}
        </>
      )}
      {error && <span role="alert">{error}</span>}
    </section>
  )
}
