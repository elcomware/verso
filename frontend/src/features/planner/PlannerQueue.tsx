import { useState } from 'react'
import { Clock3, Download, FileText, Inbox, RefreshCw, Send } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { id as newId } from '../projects/model'
import { queueRequest as request } from './queueRequest'
import { saveBlob } from '../../adapters/platform'
import { identityAvailable, type SocialNetwork, type Target } from './ConnectedAccounts'
import { StyledCaption } from '../publishing/StyledCaption'
import type { Piece } from './socialSchedule'
import { StudioHelp } from '../workspace/StudioHelp'
import { checkQueueReceipt, retryTime, suggestedTime } from './plannerReceipt'
import { mediaBlob } from './plannerMedia'
import { PlannerReview } from './PlannerReview'
import { ManualLinkField } from './ManualLinkField'
import { ManualPostEvidence } from './DeliveryEvidence'
import { invalidManualPostLink,manualPostLink } from './manualPostLink'
import { DeliveryApproval, type Approval } from './DeliveryApproval'

export type Delivery = {
  styles?: Piece[]
  target?: Target
  seriesId?: string
  approval?: Approval
  alt: string
  id: string
  channel: string
  project: string
  scheduledAt: string
  timeZone: string
  localTime: string
  verifiedAt?: string
  retryAt?: string
  checkedAt?: string
  confirmedAt?: string
  manualPostLink?: string
  replacedBy?: string
  status:
    | 'awaiting'
    | 'held'
    | 'confirmed'
    | 'queued'
    | 'sending'
    | 'published'
    | 'failed'
    | 'unknown'
    | 'cancelled'
    | 'manual'
  receipt: string
  error: string
  caption: string
  account?: string
  auto?: boolean
}
const statuses = {
  awaiting: 'Needs approval',
  held: 'On hold',
  confirmed: 'Posted manually',
  queued: 'Queued',
  sending: 'Sending',
  published: 'Published',
  failed: 'Failed',
  unknown: 'Unconfirmed',
  cancelled: 'Cancelled',
  manual: 'Manual handoff',
}

function localTime(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}

function future(wall: string) {
  const date = new Date(wall)
  return Number.isFinite(date.getTime()) && localTime(date) === wall && date.getTime() > Date.now()
    ? date
    : null
}

type Props={
  queue:Delivery[]|null; queueError:string; channels:SocialNetwork[]; fr:boolean; zone:string
  allowAutomatic:boolean; busy:boolean; setBusy:(v:boolean)=>void
  setNotice:(value?:{text:string;error?:boolean})=>void; loadQueue:()=>Promise<void>
  describe:(error:unknown)=>string; switchView:(v:boolean)=>void
}

export function PlannerQueue({queue,queueError,channels,fr,zone,allowAutomatic,busy,setBusy,
  setNotice,loadQueue,describe,switchView}:Props){
  const rights=usePolicy()
  const [seriesCancel, confirmSeries] = useState('')
  const [confirm, setConfirm] = useState('')
  const [postLinks,setPostLinks]=useState<Record<string,string>>({})
  const [change, setChange] = useState<{ id: string; when: string; approved: boolean }>()
  async function update(item: Delivery, action: 'confirm' | 'replace') {
    if (!rights.can(action === 'confirm' ? 'jobs.publish' : 'jobs.write')) return
    const manualLink=postLinks[item.id]??''
    if(action==='confirm'&&(item.status!=='manual'||invalidManualPostLink(item.channel,manualLink)))return
    const date = change && change.id === item.id && future(change.when)
    if (action === 'replace' && (!date || +date < retryTime(item) || (item.auto && !change?.approved))) {
      setNotice({ error: true, text: 'Check the time and approval for this destination.' })
      return
    }
    setBusy(true)
    try {
      const body =
        action === 'replace' && date
          ? {
              id: newId(),
              scheduledAt: date.toISOString(),
              localTime: localTime(date),
              timeZone: zone,
              account: item.account,
              auto: item.auto,
            }
          : { posted: true, ...(manualPostLink(item.channel,manualLink)?{manualPostLink:manualPostLink(item.channel,manualLink)}:{}) }
      const receipt = await request('/api/deliveries/' + encodeURIComponent(item.id) + '/' + action, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      checkQueueReceipt(
        receipt,
        body.id ? { ...body, profileID: item.target?.id, channel: item.channel } : { id: item.id, status: 'confirmed' },
      )
      setChange(undefined)
      if(action==='confirm')setPostLinks(previous=>({...previous,[item.id]:''}))
      setNotice({
        text: action === 'confirm' ? 'Manual publication recorded.' : 'New delivery time saved.',
      })
    } catch (error) {
      setNotice({ error: true, text: describe(error) })
    } finally {
      window.dispatchEvent(new Event('studio:queuechange'))
      await loadQueue()
      setBusy(false)
    }
  }

  async function cancel(item: Delivery) {
    if (!rights.can('jobs.cancel')) return
    setBusy(true)
    setConfirm('')
    try {
      const receipt = await request('/api/deliveries/' + encodeURIComponent(item.id), {
        method: 'DELETE',
      })
      checkQueueReceipt(receipt, { id: item.id, status: 'cancelled' })
      setNotice({ text: 'Delivery cancelled.' })
    } catch (error) {
      setNotice({ error: true, text: describe(error) })
    } finally {
      window.dispatchEvent(new Event('studio:queuechange'))
      await loadQueue()
      setBusy(false)
    }
  }

  async function download(item: Delivery, media: boolean) {
    setBusy(true)
    setNotice(undefined)
    try {
      const prefix = (item.project + '-' + item.channel + (item.target ? '-' + item.target.handle : ''))
        .replace(/[^\p{L}\p{N} _-]+/gu, '')
        .trim()
      const file = media
        ? mediaBlob(
            (await request<{ image: string }>('/api/deliveries/' + encodeURIComponent(item.id) + '/media'))
              .image,
          )
        : new Blob([item.caption], { type: 'text/plain;charset=utf-8' })
      const result = await saveBlob(
        file,
        prefix + (media ? (file.type === 'image/png' ? '.png' : '.jpg') : '-caption.txt'),
      )
      // Wails requests a share sheet asynchronously. Only a separate manual
      // confirmation can mark this reminder as posted.
      const text =
        result === 'cancelled'
          ? fr
            ? 'Export annulé.'
            : 'Export cancelled.'
          : result === 'shared'
            ? fr
              ? 'Partage demandé. Confirmez après publication.'
              : 'Share requested. Confirm after posting.'
            : fr
              ? 'Téléchargement demandé.'
              : 'File handed off for download.'
      setNotice({ text })
    } catch (error) {
      setNotice({ error: true, text: describe(error) })
    } finally {
      setBusy(false)
    }
  }

  async function cancelSeries(item: Delivery) {
    if (busy || !item.seriesId || !rights.can('jobs.cancel')) return
    setBusy(true)
    try {
      const result = await request<{ seriesId: string; cancelled: number }>(
        '/api/deliveries/' + encodeURIComponent(item.id) + '/cancel-series',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ seriesId: item.seriesId }),
        },
      )
      if (result.seriesId !== item.seriesId || !(result.cancelled > 0))
        throw Error('Check the queue before trying again.')
      setNotice({ text: result.cancelled + (fr ? ' envois annulés.' : ' deliveries cancelled.') })
      confirmSeries('')
      window.dispatchEvent(new Event('studio:queuechange'))
      await loadQueue()
    } catch (e) {
      setNotice({ error: true, text: describe(e) })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="ep-queue">
      <div className="ep-queue-header">
        <div className="sp-accounts">
          <h3>{fr ? 'Tous les envois' : 'All deliveries'}</h3>
          <StudioHelp
            fr={fr}
            title={fr ? 'Finaliser une publication manuelle' : 'How to finish a manual post'}
            icon={Send}
            tone="blue"
            footer={fr
              ? 'Une confirmation manuelle ne vérifie pas la publication sur le réseau.'
              : 'Manual confirmation does not verify the post with the network.'}
          >
            {fr
              ? 'À l’heure du rappel, téléchargez le visuel et la légende. Vérifiez le compte et le public dans l’application du réseau, puis publiez. Revenez ensuite confirmer la publication dans cette file.'
              : 'When the reminder is due, download the image and caption. Check the account and audience in the social app, publish there, then return to this queue to confirm.'}
          </StudioHelp>
        </div>
        <button type="button" className="ep-plain" disabled={busy} onClick={loadQueue}>
          <RefreshCw size={14} />
          Refresh
        </button>
      </div>
      <p className="ep-note">
        {fr ? 'Heures affichées en' : 'Times in'} {zone}.{' '}
        {queue?.some((item) => item.auto && ['awaiting', 'queued', 'sending'].includes(item.status))
          ? fr
            ? 'Pour les envois automatiques, laissez l’application ou le serveur en marche.'
            : 'Keep the app or server running for automatic posts.'
          : fr
            ? 'Pour un rappel, publiez dans l’application du réseau.'
            : 'For reminders, publish in the social app.'}
      </p>
      {queueError && (
        <p className="ep-error" role="alert">
          {queueError}
        </p>
      )}
      {!queue && !queueError && <p role="status">Loading deliveries…</p>}
      {queue && !queue.length && !queueError && (
        <div className="ep-empty">
          <Inbox size={38} strokeWidth={1.4} />
          <h3>Your queue is empty</h3>
          <p>Choose destinations for this page to add your first post.</p>
          <button data-access="action.planner.compose_a_post" type="button" className="ep-primary" onClick={() => switchView(false)}>
            Compose a post
          </button>
        </div>
      )}
      {queue
        ?.slice()
        .sort((a, b) => Number(b.status === 'manual') - Number(a.status === 'manual'))
        .map((item) => {
          const channel = channels.find((entry) => entry.id === item.channel)?.name || item.channel
          const waiting = item.status === 'awaiting' || item.status === 'held'
          const cancellable = waiting || item.status === 'manual' || item.status === 'queued'
          const canMove =
            rights.can('jobs.write') &&
            !item.approval &&
            rights.enabled('publish.schedule') &&
            rights.enabled('network.' + item.channel) &&
            rights.enabled(
              item.auto ? 'publish.automatic' : 'publish.manual',
              item.auto ? 'Ultimate' : 'Free',
            ) &&
            !item.replacedBy &&
            (cancellable || item.status === 'failed') &&
            (!item.auto ||
              (allowAutomatic &&
                channels.some((c) => c.id === item.channel && identityAvailable(c, item.account))))
          const time = new Date(item.scheduledAt)
          return (
            <article
              key={item.id}
              className="ep-delivery"
              aria-label={channel + ' · ' + item.project}
            >
              <div className="ep-delivery-top">
                <h4>
                  {channel}
                  {item.account && <span>{item.account}</span>}
                  {item.target && (
                    <span>
                      {item.target.name} · {item.target.handle}
                    </span>
                  )}
                </h4>
                <span className={'ep-status ep-' + item.status}>
                  {item.status === 'queued' && item.auto === false
                    ? 'Manual · scheduled'
                    : fr && waiting
                      ? item.status === 'held'
                        ? 'Suspendu'
                        : 'À approuver'
                      : statuses[item.status] || item.status}
                </span>
              </div>
              <div className="ep-meta">
                <strong>{item.project}</strong>
                <time dateTime={item.scheduledAt}>
                  <Clock3 size={13} />
                  {time.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
                </time>
                {item.timeZone && item.timeZone !== zone && (
                  <span>
                    Originally {item.localTime.replace('T', ' ')} · {item.timeZone}
                  </span>
                )}
              </div>
              {item.seriesId && (
                <div className="sp-accounts">
                  <small>
                    {fr ? 'Série' : 'Series'} · {item.seriesId.slice(0, 8)}
                  </small>
                  {cancellable &&
                    rights.can('jobs.cancel') &&
                    +time > Date.now() &&
                    (seriesCancel === item.id ? (
                      <div className="sp-confirm">
                        <p>
                          {fr
                            ? 'Annuler cet envoi et les suivants pour ce compte ?'
                            : 'Cancel this and later posts in this series for this account?'}
                        </p>
                        <button type="button" disabled={busy} onClick={() => confirmSeries('')}>
                          {fr ? 'Conserver' : 'Keep posts'}
                        </button>
                        <button
                          type="button"
                          className="ep-cancel"
                          disabled={busy}
                          onClick={() => cancelSeries(item)}
                        >
                          {fr ? 'Confirmer la série' : 'Confirm series cancellation'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="ep-plain"
                        disabled={busy}
                        onClick={() => confirmSeries(item.id)}
                      >
                        {fr ? 'Annuler à partir d’ici' : 'Cancel from here'}
                      </button>
                    ))}
                </div>
              )}
              {item.styles?.length ? (
                <StyledCaption
                  parts={item.styles}
                  fr={fr}
                  copyLabel={
                    rights.can('jobs.publish') && item.status === 'manual'
                      ? fr
                        ? 'Copier le texte enrichi'
                        : 'Copy formatted caption'
                      : undefined
                  }
                />
              ) : (
                item.caption && <p className="ep-snippet">{item.caption}</p>
              )}
              {item.receipt && (
                <p className="ep-receipt">
                  Receipt <code>{item.receipt}</code>
                </p>
              )}
              {item.verifiedAt && (
                <p className="ep-receipt">
                  Verified by provider · {new Date(item.verifiedAt).toLocaleString()}
                </p>
              )}
              {item.confirmedAt && (
                <p className="ep-note">
                  Confirmed by you · {new Date(item.confirmedAt).toLocaleString()}
                </p>
              )}
              {item.status==='confirmed'&&!item.auto&&!item.receipt&&<ManualPostEvidence channel={item.channel} link={item.manualPostLink} fr={fr}/>}
              {item.replacedBy && <p className="ep-note">Replaced by a new delivery</p>}
              {item.error && <p className="ep-error">{item.error}</p>}
              {item.approval && (
                <DeliveryApproval
                  key={item.approval.fingerprint}
                  item={item}
                  refresh={() => {
                    setNotice(undefined)
                    void loadQueue()
                  }}
                  fr={fr}
                />
              )}
              {rights.can('jobs.publish') && (
                <PlannerReview item={item} channels={channels} onRefresh={() => void loadQueue()} />
              )}
              {canMove && change?.id === item.id && (
                <div className="ep-reschedule">
                  <label>
                    New time · {zone}
                    <input
                      type="datetime-local"
                      value={change.when}
                      disabled={busy}
                      onChange={(e) =>
                        setChange({ ...change, when: e.target.value, approved: false })
                      }
                    />
                  </label>
                  {item.auto && (
                    <label>
                      <input
                        type="checkbox"
                        disabled={busy}
                        checked={change.approved}
                        onChange={(e) => setChange({ ...change, approved: e.target.checked })}
                      />{' '}
                      Approve public posting as {item.account} at the new time
                    </label>
                  )}
                  <button
                    className="ep-primary"
                    type="button"
                    disabled={
                      busy ||
                      !future(change.when) ||
                      Date.parse(change.when) < retryTime(item) ||
                      (!!item.auto && !change.approved)
                    }
                    onClick={() => update(item, 'replace')}
                  >
                    Save new time
                  </button>
                  <button type="button" disabled={busy} onClick={() => setChange(undefined)}>
                    Keep original
                  </button>
                </div>
              )}
              {rights.can('jobs.publish')&&item.status==='manual'&&<ManualLinkField channel={item.channel}
                value={postLinks[item.id]??''} change={value=>setPostLinks(previous=>({...previous,[item.id]:value}))} fr={fr} disabled={busy}/>}
              {item.status !== 'cancelled' &&
                item.status !== 'unknown' &&
                item.status !== 'sending' && (
                  <div className="ep-actions">
                    {rights.can('jobs.publish') && item.status === 'manual' && (
                      <button
                        className="ep-plain"
                        type="button"
                        disabled={busy||invalidManualPostLink(item.channel,postLinks[item.id]??'')}
                        onClick={() => update(item, 'confirm')}
                      >
                        I posted this
                      </button>
                    )}
                    {canMove && change?.id !== item.id && (
                      <button
                        className="ep-plain"
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setConfirm('')
                          setChange({
                            id: item.id,
                            when: localTime(suggestedTime(item)),
                            approved: false,
                          })
                        }}
                      >
                        {item.status === 'failed' ? 'Retry delivery' : 'Reschedule'}
                      </button>
                    )}
                    {!waiting && (
                      <button
                        type="button"
                        className="ep-plain"
                        disabled={busy}
                        onClick={() => download(item, true)}
                      >
                        <Download size={14} />
                        Image
                      </button>
                    )}
                    {!waiting && item.caption && (
                      <button data-access="action.planner.caption"
                        type="button"
                        className="ep-plain"
                        disabled={busy}
                        onClick={() => download(item, false)}
                      >
                        <FileText size={14} />
                        Caption
                      </button>
                    )}
                    {rights.can('jobs.cancel') &&
                      cancellable &&
                      (confirm === item.id ? (
                        <div className="ep-confirm">
                          <button type="button" disabled={busy} onClick={() => setConfirm('')}>
                            Keep
                          </button>
                          <button
                            type="button"
                            className="ep-cancel"
                            disabled={busy}
                            onClick={() => cancel(item)}
                          >
                            Confirm cancellation
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="ep-cancel"
                          disabled={busy}
                          onClick={() => setConfirm(item.id)}
                        >
                          Cancel delivery
                        </button>
                      ))}
                  </div>
                )}
            </article>
          )
        })}
    </section>
  )
}
