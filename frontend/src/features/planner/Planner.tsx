import { destinationsFor, type Destination as Channel, type ScheduledDraft } from './releaseOptions'
import { queueRequest as request } from './queueRequest'
import { queueMessage } from './queueMessages'
import { features } from '../../app/release'
import { usePolicy } from '../../app/Policy'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  AlertCircle,
  CalendarClock,
  Check,
  Clock3,
  Download,
  FileText,
  Image as ImageIcon,
  Inbox,
  LoaderCircle,
  RefreshCw,
  Send,
  X,
} from 'lucide-react'
import {
  accountList,
  ConnectedAccounts,
  identityAvailable,
  type SocialNetwork,
  type Target,
} from './ConnectedAccounts'
import { CaptionField } from '../publishing/CaptionField'
import { matchingStyles } from '../publishing/captionEdit'
import { issue, RepeatControls } from './ScheduleTools'
import { SocialPost } from '../publishing/SocialPost'
import { StyledCaption } from '../publishing/StyledCaption'
import {
  type Piece,
  expandSchedule,
  initialRule,
  wallInZone,
} from './socialSchedule'
import { saveBlob, organisationZone } from '../../adapters/platform'
import { id as newId, type Locale } from '../projects/model'
import { channelFor, type PostCaptions } from '../publishing/copy'
import { WritingCount } from '../publishing/PostCopy'
import { StudioHelp } from '../workspace/StudioHelp'
import { ProviderMark } from '../../ui/ProviderMark'
import { checkQueueReceipt, retryTime, suggestedTime } from './plannerReceipt'
import { PlannerReview } from './PlannerReview'
import { DeliveryApproval, type Approval, type ApprovalSource, type Audience } from './DeliveryApproval'
import './planner.css'

type PlannerProps = {
  draft?:ScheduledDraft
  saveSource: () => Promise<ApprovalSource>
  editorialNote?: string
  channelCaptions?: PostCaptions
  preferredNetwork?: string
  previewProfile?: string
  manualCopy?: Piece[]
  previewAuthor?: string
  previewAvatar?: string
  locale?: Locale
  allowAutomatic: boolean
  close: () => void
  name: string
  caption: string
  alt: string
  image: () => Promise<string>
}

type Delivery = {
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
type Preview = { url: string; width: number; height: number; bytes: number }
type Variant = { copy: string; styles?: Piece[]; alt?: string; when: string; image?: Preview }
type Message = { text: string; error?: boolean }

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

function mediaBlob(url: string) {
  const match = /^data:(image\/(?:jpeg|png));base64,/.exec(url)
  if (!match) throw new Error('The saved media is unavailable.')
  const raw = atob(url.slice(match[0].length))
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i)
  return new Blob([bytes], { type: match[1] })
}

async function prepare(image: PlannerProps['image']): Promise<Preview> {
  const url = await image()
  const bytes = mediaBlob(url).size
  if (bytes > 8 * 1024 * 1024) throw new Error('Choose an image under 8 MB.')
  const thumbnail = new Image()
  thumbnail.src = url
  await thumbnail.decode()
  return { url, bytes, width: thumbnail.naturalWidth, height: thumbnail.naturalHeight }
}

export default function Planner(props: PlannerProps) {
  return features.planner ? <PlannerDialog {...props} /> : null
}

function PlannerDialog({
  draft,
  saveSource,
  editorialNote,
  channelCaptions,
  preferredNetwork,
  previewProfile,
  manualCopy,
  previewAuthor,
  previewAvatar,
  locale,
  allowAutomatic,
  close,
  name,
  caption,
  alt,
  image,
}: PlannerProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const rights = usePolicy()
  const snapshot = useRef(image)
  const [preview, setPreview] = useState<Preview>()
  const [previewError, setPreviewError] = useState('')
  const [channels, setChannels] = useState<Channel[]>([])
  const [profiles, setProfiles] = useState<Target[]>([])
  const [showAccounts, accounts] = useState(false)
  const [seriesCancel, confirmSeries] = useState('')
  const [channelError, setChannelError] = useState('')
  const [queue, setQueue] = useState<Delivery[] | null>(null)
  const [queueError, setQueueError] = useState('')
  const [showQueue, setShowQueue] = useState(false)
  // Preview choice is separate from delivery selection and consent.
  const [viewing, view] = useState(previewProfile ?? preferredNetwork?.toLowerCase() ?? '')
  const previewPicker = useRef<HTMLSelectElement>(null)
  const customField = useRef<HTMLTextAreaElement>(null)
  const [selection, setSelection] = useState<string[]>(()=>draft?[draft.channel]:[])
  const [approvals, setApprovals] = useState<Record<string, string>>({})
  const [namedReview, askApproval] = useState(false)
  const [audience, setAudience] = useState<Audience>('public')
  const fr = locale === 'fr'
  const describe = (error: unknown) => queueMessage(error, locale)
  const [copy, setCopy] = useState(caption)
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  const [postingZone, setPostingZone] = useState(() => {
    const configured = draft?.zone || organisationZone()
    if (configured) {
      try {
        wallInZone(new Date(), configured)
        return configured
      } catch {
        /* This device may have an older time zone database. */
      }
    }
    return zone
  })
  const [rule, setRule] = useState(()=>draft?{...initialRule,fold:draft.fold}:initialRule)
  const field = useRef<HTMLTextAreaElement>(null)
  const preferred=channelFor(preferredNetwork)
  const customCopy=preferred && channelCaptions?.[preferred.id]!==undefined
  const [sharedStyles,setSharedStyles]=useState<Piece[]|undefined>(()=>customCopy?undefined:matchingStyles(caption,manualCopy))
  const plain=copy
  const [description, setDescription] = useState(alt)
  const [later, setLater] = useState(!!draft)
  const series = later && rule.frequency !== 'once'
  const needsApproval = !!draft?.reviewAgain || namedReview || series
  const [when, setWhen] = useState(() =>
    draft?.time ?? wallInZone(new Date(Math.ceil((Date.now() + 3600000) / 900000) * 900000), postingZone),
  )
  const [notice, setNotice] = useState<Message>()
  const [busy, setBusy] = useState(false)
  const [confirm, setConfirm] = useState('')
  // A null override explicitly opts out of a saved destination caption.
  const [variants, setVariants] = useState<Record<string, Variant | null>>({})
  const [change, setChange] = useState<{ id: string; when: string; approved: boolean }>()
  const refreshNumber = useRef(0)

  const loadQueue = useCallback(async () => {
    const current = ++refreshNumber.current
    try {
      const items = await request<Delivery[]>('/api/deliveries')
      if (current !== refreshNumber.current) return
      setQueue(items || [])
      setQueueError('')
    } catch (error) {
      if (current === refreshNumber.current) setQueueError(describe(error))
    }
  }, [])

  const loadChannels = useCallback(async () => {
    setChannelError('')
    try {
      const { channels: all, targets } = await accountList()
      setChannels(all)
      setProfiles(targets)
    } catch (error) {
      setChannelError(describe(error))
    }
  }, [])

  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    element.focus()
    const timer = window.setTimeout(() => {
      void loadChannels()
      void loadQueue()
      prepare(snapshot.current)
        .then(setPreview)
        .catch((error) => setPreviewError(describe(error)))
    }, 0)
    return () => {
      window.clearTimeout(timer)
      element.close()
    }
  }, [loadChannels, loadQueue])

  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) void loadQueue()
    }
    const timer = window.setInterval(refresh, 5000)
    window.addEventListener('online', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('online', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [loadQueue])

  const destinations=destinationsFor(channels,profiles)
  const selected = destinations.filter((channel) => selection.includes(channel.id))
  const connected = selected.filter((channel) => channel.connected && channel.account)
  const permitsAuto = (id: string) =>
    allowAutomatic &&
    rights.enabled(variants[id]?.when || later ? 'publish.automatic' : 'publish.now', 'Ultimate')
  const automatic = connected.filter(
    (channel) => permitsAuto(channel.id) && approvals[channel.id] === channel.account,
  )
  const manual = selected.length - automatic.length
  const due = queue?.filter((item) => item.status === 'manual') || []
  const counts = [automatic.length ? automatic.length + ' automatic' : '', manual ? manual + ' manual' : '']
    .filter(Boolean)
    .join(' · ')

  function switchView(toQueue: boolean) {
    setShowQueue(toQueue)
    setChange(undefined)
    setConfirm('')
    setNotice(undefined)
    if (toQueue) void loadQueue()
  }

  function clearApproval() {
    setApprovals({})
    setNotice(undefined)
  }

  function updateVariant(key: string, value?: Variant | null) {
    view(key)
    setVariants((prev) => {
      const next = { ...prev }
      if (value !== undefined) next[key] = value
      else delete next[key]
      return next
    })
    setApprovals((current) => ({ ...current, [key]: '' }))
    setNotice(undefined)
  }

  async function chooseImage(key: string, variant: Variant, file: File) {
    setBusy(true)
    try {
      if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 8 * 1024 * 1024)
        throw Error('Choose a JPEG or PNG under 8 MB.')
      const reader = new FileReader()
      const image = await prepare(
        () =>
          new Promise<string>((resolve, reject) => {
            reader.onerror = () => reject(Error('This file cannot be read.'))
            reader.onload = () => resolve(String(reader.result))
            reader.readAsDataURL(file)
          }),
      )
      if (image.width > 8192 || image.height > 8192 || image.width * image.height > 16_000_000)
        throw Error('Use at most 16 megapixels and 8192 pixels per side.')
      updateVariant(key, { ...variant, image, alt: '' })
    } catch (error) {
      setNotice({ text: describe(error), error: true })
    } finally {
      setBusy(false)
    }
  }

  function savedCaption(id: string) {
    const channel = channelFor(destinations.find((c) => c.id === id)?.network || id)
    return channel && channelCaptions?.[channel.id]
  }

  function variantFor(key: string): Variant | undefined {
    if (Object.hasOwn(variants, key)) return variants[key] ?? undefined
    const saved = savedCaption(key)
    const sameNetwork=preferred && (destinations.find(c=>c.id===key)?.network||key)===preferred.id
    return saved !== undefined ? {copy:saved,when:'',styles:sameNetwork&&customCopy?matchingStyles(saved,manualCopy):undefined} : undefined
  }

  // Resolve every field the same way for the live post and its queue entry.
  function content(channel?: Channel) {
    const variant = channel && variantFor(channel.id)
    const auto = !!channel && automatic.includes(channel)
    return {
      variant, auto,
      caption: variant?.copy ?? plain,
      styles: auto ? undefined : variant ? matchingStyles(variant.copy,variant.styles) : matchingStyles(copy,sharedStyles),
      alt: variant?.alt ?? description,
    }
  }

  const choices = selected.length ? selected : destinations
  const shown = choices.find((c) => c.id === viewing)
    ?? choices.find((c) => c.network === viewing)
    ?? (viewing===previewProfile && preferredNetwork ? choices.find(c=>c.id===preferredNetwork || c.network===preferredNetwork) : undefined)
    ?? choices[0]
  const active = content(shown)
  const network = shown?.network || shown?.id || preferredNetwork?.toLowerCase() || 'linkedin'
  const profile = profiles.find((p) => p.id === shown?.profileID && p.channel === network)
  const visual = active.variant?.image ?? preview
  const customTargets = selected.length ? selected : shown && (viewing || active.variant) ? [shown] : []
  function previewShared() {
    const shared = selected.find((c) => !variantFor(c.id))
    if (shared) view(shared.id)
  }
  function editCaption() {
    const node = active.variant ? customField.current : field.current
    node?.focus({ preventScroll: true })
    node?.scrollIntoView({ block: 'center' })
  }
  function toggle(channel: Channel) {
    if (selection.includes(channel.id)) updateVariant(channel.id)
    else view(channel.id)
    setNotice(undefined)
    setSelection((current) =>
      current.includes(channel.id) ? current.filter((key) => key !== channel.id) : [...current, channel.id],
    )
    setApprovals((current) => ({ ...current, [channel.id]: '' }))
  }

  async function submit() {
    if (busy || !selected.length || !preview) return
    const now = new Date()
    const submissions = selected.map((channel) => {
      const { variant, caption, styles, alt, auto } = content(channel)
      const wall = series ? when : variant?.when || (later ? when : '')
      const schedule = wall
        ? expandSchedule(wall, postingZone, later ? rule : { ...initialRule, fold: rule.fold })
        : undefined
      const date = schedule ? (schedule.error ? null : schedule.rows[0]?.at) : now
      return {
        channel,
        date,
        schedule,
        auto, caption, styles, alt,
        media: variant?.image ?? preview,
      }
    })
    for (const { channel, date, auto } of submissions) {
      if (
        !rights.enabled('network.' + (channel.network || channel.id)) ||
        (!auto && !rights.enabled('publish.manual')) ||
        (date && date > now && !rights.enabled('publish.schedule')) ||
        (approvals[channel.id] && !auto)
      ) {
        setNotice({
          error: true,
          text: 'Check plan access for ' + channel.name + ' and the chosen delivery time.',
        })
        return
      }
    }
    if(draft?.automatic && selected.some(c=>c.id===draft.channel) && !automatic.some(c=>c.id===draft.channel)){
      setNotice({error:true,text:fr?'Autorisez l’envoi automatique ou recommencez avec un rappel.':
        'Approve automatic posting for this account or start again with a reminder.'})
      return
    }
    if (!name.trim()) {
      setNotice({ error: true, text: 'Name your project before adding a post.' })
      return
    }
    for (const { channel, date, schedule, auto, caption, alt, media } of submissions) {
      if (!date || (later && !when)) {
        setNotice({
          error: true,
          text: channel.name + ' · ' + (schedule ? issue(schedule, fr) : postingZone),
        })
        return
      }
      if (new Blob([caption]).size > 32000 || new Blob([alt]).size > 8000) {
        setNotice({ error: true, text: 'Shorten the caption or alt text for ' + channel.name + '.' })
        return
      }
      if (channel.network && channel.connected && !auto) {
        setNotice({
          error: true,
          text: fr
            ? 'Pour un envoi manuel, choisissez un profil manuel.'
            : 'Choose a saved manual profile to post without an automatic connection.',
        })
        return
      }
      if (auto && (channel.network || channel.id) === 'bluesky' && media.bytes > 2000000) {
        setNotice({
          error: true,
          text: 'For Bluesky, use an image under 2 MB or turn off automatic posting.',
        })
        return
      }
    }
    setBusy(true)
    setNotice(undefined)
    let review
    if (needsApproval) {
      try {
        const source = await saveSource()
        if (!source.revision)
          throw Error(fr ? 'Enregistrez le projet avant validation.' : 'Save this project before review.')
        review = { ...source, audience: automatic.length ? 'public' : audience }
      } catch (error) {
        setBusy(false)
        setNotice({ error: true, text: describe(error) })
        return
      }
    }
    if(draft && !await draft.checkSource().catch(()=>false)){
      setBusy(false)
      setNotice({error:true,text:fr?'Le projet a changé. Ouvrez à nouveau la planification.':
        'The saved project changed. Close and reopen scheduling to review the latest version.'})
      return
    }
    const failures: string[] = []
    const failedIds: string[] = []
    // Keep the JPEG in only one in-flight request at a time on phones.
    for (const { channel, date, schedule, auto, caption, styles, alt, media } of submissions) {
      if (!date) continue
      try {
        const job = {
          review,
          id: newId(),
          project: name,
          channel: channel.network || channel.id,
          profileID: channel.profileID,
          styles,
          following: series
            ? schedule!.rows
                .slice(1)
                .map((m) => ({ id: newId(), scheduledAt: m.at.toISOString(), localTime: m.wall }))
            : undefined,
          scheduledAt: date.toISOString(),
          auto,
          account: auto ? channel.account : '',
          caption,
          alt,
          image: media.url,
          localTime: wallInZone(date, postingZone),
          timeZone: postingZone,
        }
        const receipt = await request('/api/deliveries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(job),
        })
        checkQueueReceipt(receipt, job)
      } catch (error) {
        failedIds.push(channel.id)
        failures.push(channel.name + ' — ' + describe(error))
      }
    }
    setVariants((prev) => Object.fromEntries(Object.entries(prev).filter(([id]) => failedIds.includes(id))))
    setSelection(failedIds)
    setApprovals({})
    window.dispatchEvent(new Event('studio:queuechange'))
    await loadQueue()
    setBusy(false)
    if (failures.length) {
      setNotice({ error: true, text: failures.join(' · ') + ' Check the queue before trying again.' })
      return
    }
    setShowQueue(true)
    setConfirm('')
    setNotice({
      text: needsApproval
        ? fr
          ? 'En attente de validation locale. Examinez chaque envoi ci-dessous.'
          : 'Waiting for local approval. Review each delivery below.'
        : 'Added to the queue · ' + counts + (manual ? '. Download manual posts below.' : '.'),
    })
  }

  async function update(item: Delivery, action: 'confirm' | 'replace') {
    if (!rights.can(action === 'confirm' ? 'jobs.publish' : 'jobs.write')) return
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
          : { posted: true }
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

  const scheduled = later || selected.some((c) => variants[c.id]?.when)
  const buttonText = needsApproval
    ? fr
      ? 'Préparer la validation'
      : 'Prepare for review'
    : scheduled
      ? 'Schedule post'
      : automatic.length
        ? 'Publish now'
        : 'Add to queue'

  return createPortal(
    <dialog
      ref={dialog}
      className="ew-planner"
      aria-labelledby="ew-planner-heading"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) close()
      }}
      onKeyDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation()
        if (event.target === dialog.current && !busy) close()
      }}
    >
      {showAccounts && (
        <ConnectedAccounts
          fr={fr}
          close={() => {
            accounts(false)
            clearApproval()
            void loadChannels()
            void loadQueue()
          }}
        />
      )}
      <div className="ep-shell">
        <header className="ep-head">
          <h2 id="ew-planner-heading">
            <CalendarClock size={21} />
            Post planner
          </h2>
          <nav aria-label="Planner views">
            <button data-access="action.planner.compose"
              type="button"
              disabled={busy}
              aria-pressed={!showQueue}
              onClick={() => switchView(false)}
            >
              Compose
            </button>
            <button data-access="action.planner.queue" type="button" disabled={busy} aria-pressed={showQueue} onClick={() => switchView(true)}>
              Queue
              {!!queue?.length && <span>{queue.length}</span>}
            </button>
          </nav>
          <button
            className="ep-close"
            type="button"
            aria-label="Close planner"
            disabled={busy}
            onClick={close}
          >
            <X size={20} />
          </button>
        </header>
        {notice && (
          <p
            className={'ep-message' + (notice.error ? ' ep-danger' : '')}
            role={notice.error ? 'alert' : 'status'}
          >
            {notice.error ? <AlertCircle size={16} /> : <Check size={16} />}
            {notice.text}
          </p>
        )}

        {!!due.length && (
          <div className="ep-message ep-manual" role="status">
            <Clock3 size={16} />
            {due.length === 1 ? 'One manual post is due' : due.length + ' manual posts are due'}
            {!showQueue && (
              <button data-access="action.planner.view_queue" type="button" disabled={busy} onClick={() => switchView(true)}>
                View queue
              </button>
            )}
          </div>
        )}
        {showQueue ? (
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
                    {item.status !== 'cancelled' &&
                      item.status !== 'unknown' &&
                      item.status !== 'sending' && (
                        <div className="ep-actions">
                          {rights.can('jobs.publish') && item.status === 'manual' && (
                            <button
                              className="ep-plain"
                              type="button"
                              disabled={busy}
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
        ) : (
          <form
            className="ep-compose"
            onSubmit={(event) => {
              event.preventDefault()
              event.stopPropagation()
              void submit()
            }}
          >
            <div className="ep-body">
              <section className="ep-preview" aria-label={fr ? 'Aperçu de la publication' : 'Post preview'}>
                <div className="ep-preview-tools">
                  <label>
                    <span>{fr ? 'Aperçu' : 'Preview'}</span>
                    <select data-access="action.planner.preview_destination" ref={previewPicker} aria-label={fr ? 'Destination de l’aperçu' : 'Preview destination'}
                      value={shown?.id ?? ''} disabled={busy || !choices.length}
                      onChange={(event) => view(event.target.value)}>
                      {choices.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </label>
                  <button data-access="action.planner.edit_caption" type="button" className="ep-plain" disabled={busy} onClick={editCaption}>
                    {fr ? 'Modifier la légende' : 'Edit caption'}
                  </button>
                </div>
                <SocialPost
                  network={network}
                  author={profile?.name || shown?.account || previewAuthor}
                  avatar={profile || shown?.account ? undefined : previewAvatar}
                  handle={profile?.handle} individual={profile?.kind==='profile'}
                  fr={fr}
                  title={name}
                  compact
                  audience={needsApproval && !automatic.length && audience === 'limited'
                    ? (fr ? 'Restreint' : 'Limited') : 'Public'}
                  text={active.caption}
                  media={
                    <div className="ep-poster">
                      {visual ? (
                        <img src={visual.url} alt={active.alt || (fr ? 'Page actuelle' : 'Current page')} />
                      ) : previewError ? (
                        <ImageIcon size={30} />
                      ) : (
                        <LoaderCircle className="ep-spin" aria-label="Preparing preview" size={25} />
                      )}
                    </div>
                  }
                />
                <div className="ep-detail">
                  <h3>{name}</h3>
                  {editorialNote && (
                    <p className="ep-error" role="note">
                      {editorialNote}
                    </p>
                  )}
                  {visual && (
                    <p className="ep-note">
                      {visual.url.startsWith('data:image/png') ? 'PNG' : 'JPEG'} · {visual.width} × {visual.height} px
                    </p>
                  )}
                  {previewError && (
                    <p role="alert" className="ep-error">
                      {previewError}
                    </p>
                  )}
                  <label className="ep-label">
                    {active.variant?.alt !== undefined ? (fr ? 'Texte alternatif partagé' : 'Shared alt text') : 'Alt text'}
                    <textarea
                      value={description}
                      disabled={busy}
                      rows={3}
                      placeholder="Describe the image for screen readers"
                      onChange={(event) => {
                        setDescription(event.target.value)
                        clearApproval()
                      }}
                    />
                  </label>
                </div>
              </section>
              <section className="ep-options">
                <fieldset disabled={busy}>
                  <legend>Destinations</legend>
                  <div className="sp-accounts">
                    <span className="ep-note">
                      {fr ? 'Comptes de cet espace' : 'Accounts in this workspace'}
                    </span>
                    <button data-access="publish.profiles" className="ep-plain" type="button" onClick={() => accounts(true)}>
                      {fr ? 'Comptes associés' : 'Connected accounts'}
                    </button>
                  </div>
                  {channelError && (
                    <p className="ep-error" role="alert">
                      {channelError}{' '}
                      <button type="button" className="ep-plain" onClick={loadChannels}>
                        Retry
                      </button>
                    </p>
                  )}
                  {!channels.length && !channelError && <p className="ep-note">Loading destinations…</p>}
                  <div className="ep-channels">
                    {destinations
                      .filter((c) => !c.network)
                      .map((channel) => {
                        const checked = selection.includes(channel.id)
                        return (
                          <button
                            key={channel.id}
                            type="button"
                            aria-pressed={checked}
                            data-access={'network.' + (channel.network || channel.id)}
                            onClick={() => toggle(channel)}
                            title={channel.connected ? channel.account : 'Manual handoff'}
                          >
                            <span className="ep-checkbox">
                              {checked && <Check size={12} strokeWidth={3} />}
                            </span>
                            <ProviderMark id={channel.id} decorative member={profiles.some(p => p.channel === channel.id)} />
                            {channel.name}
                            {channel.connected && <span aria-hidden="true" className="ep-connected" />}
                          </button>
                        )
                      })}
                  </div>
                  {destinations.some((c) => c.network) && (
                    <div className="sp-targets">
                      {destinations
                        .filter((c) => c.network)
                        .map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            data-access={'network.' + c.network}
                            aria-pressed={selection.includes(c.id)}
                            onClick={() => toggle(c)}
                          >
                            <span className="ep-checkbox">
                              {selection.includes(c.id) && <Check size={12} />}
                            </span>
                            <ProviderMark id={c.network || c.id} decorative member={!!c.profileID}
                              handle={profiles.find(p => p.id === c.profileID)?.handle} />
                            {c.name} ·{' '}
                            {c.connected ? (fr ? 'Associé' : 'Connected') : fr ? 'Manuel' : 'Manual'}
                          </button>
                        ))}
                    </div>
                  )}
                  {!!channels.length && (
                    <p className="ep-note">
                      {!channels.some((c) => c.connected) || !allowAutomatic
                        ? fr
                          ? 'Publication manuelle uniquement. Terminez dans l’application du réseau.'
                          : 'Manual handoff only. Finish posting in the social app.'
                        : fr
                          ? 'Les points verts indiquent les comptes associés. Validez chaque envoi automatique.'
                          : 'Green dots mark connected accounts. Approve each automatic post.'}
                    </p>
                  )}
                </fieldset>
                <CaptionField field={field} fr={fr} labelClass="ep-label" rows={4} queued
                  label={<span>
                    {fr ? 'Légende partagée' : 'Shared caption'}
                    <small>{Array.from(plain).length.toLocaleString()} {fr ? 'caractères' : 'characters'}</small>
                  </span>}
                  text={copy} styles={sharedStyles} network={network} disabled={busy}
                  placeholder={fr ? 'Rédigez la légende…' : 'Write a caption…'}
                  onFocus={previewShared}
                  change={draft=>{setCopy(draft.text);setSharedStyles(draft.styles);clearApproval()}}/>
                {customTargets.some((c) => variantFor(c.id)) && (
                  <p className="ep-note">
                    {locale === 'fr'
                      ? 'Les publications personnalisées utilisent leur propre légende ci-dessous.'
                      : 'Custom posts use their own captions below.'}
                  </p>
                )}
                {customTargets.length > 0 && (
                  <fieldset className="ep-variants" disabled={busy}>
                    <legend>Customise by destination</legend>
                    {customTargets.map((channel) => {
                      const key = channel.id
                      const variant = variantFor(key)
                      return (
                        <div key={key} onFocus={() => view(key)} data-preview={shown?.id === key}>
                          <label>
                            <input
                              type="checkbox"
                              checked={!!variant}
                              onChange={(e) =>
                                updateVariant(
                                  key,
                                  e.target.checked
                                    ? { copy: savedCaption(key) ?? plain, when: '' }
                                    : null,
                                )
                              }
                            />{' '}
                            Custom post for {channel.name}
                          </label>
                          <WritingCount
                            text={variant?.copy ?? plain}
                            channel={channel.network || key}
                            fr={locale === 'fr'}
                          />
                          {variant && (
                            <div className="ep-variant">
                              {savedCaption(key) !== undefined && (
                                <small>
                                  {locale === 'fr'
                                    ? 'Version du projet. Les modifications ici concernent cet envoi uniquement.'
                                    : 'Project version. Changes here apply to this delivery only.'}
                                </small>
                              )}
                              <CaptionField field={shown?.id===key?customField:undefined} custom queued
                                label={'Caption for '+channel.name} rows={4} disabled={busy} fr={fr}
                                text={variant.copy} styles={variant.styles} network={channel.network||key}
                                change={draft=>updateVariant(key,{...variant,copy:draft.text,styles:draft.styles})}/>
                              <label>
                                Image for {channel.name}
                                <input
                                  type="file"
                                  accept="image/jpeg,image/png"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0]
                                    if (file) void chooseImage(key, variant, file)
                                    e.target.value = ''
                                  }}
                                />
                              </label>
                              {variant.image ? (
                                <div>
                                  <button data-access="action.planner.use_original_image"
                                    type="button"
                                    onClick={() =>
                                      updateVariant(key, {
                                        ...variant,
                                        image: undefined,
                                        alt: undefined,
                                      })
                                    }
                                  >
                                    Use original image
                                  </button>
                                </div>
                              ) : (
                                <small>Uses the current page</small>
                              )}
                              <label>
                                Alt text for {channel.name}
                                <textarea
                                  rows={2}
                                  value={variant.alt ?? description}
                                  onChange={(e) => updateVariant(key, { ...variant, alt: e.target.value })}
                                />
                              </label>
                              {!series && (
                                <>
                                  <label>
                                    Time for {channel.name} · {postingZone}
                                    <input
                                      type="datetime-local"
                                      value={variant.when}
                                      onChange={(e) =>
                                        updateVariant(key, { ...variant, when: e.target.value })
                                      }
                                    />
                                  </label>
                                  <small>Leave blank to follow the shared delivery time.</small>
                                </>
                              )}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </fieldset>
                )}
                <div className="ep-timing">
                  <div className="sp-accounts">
                    <b>{fr ? 'Envoi' : 'Delivery'}</b>
                    <StudioHelp
                      fr={fr}
                      title={fr ? 'Programmer une publication' : 'How scheduling works'}
                      icon={CalendarClock}
                      footer={fr
                        ? 'Pour une série, validez chaque date pour chaque compte.'
                        : 'For repeat posts, approve each date for each account.'}
                    >
                      {fr
                        ? 'Choisissez une date, une heure et un fuseau horaire. Pour un profil manuel, cette heure fixe le rappel. Pour publier automatiquement, il faut un compte associé autorisé, une offre compatible et votre accord.'
                        : 'Choose a date, time and time zone. For a manual profile, this sets a reminder. Automatic posting requires an authorised account, an eligible plan and your approval.'}
                    </StudioHelp>
                  </div>
                  <div className="ep-segment">
                    <button data-access="action.planner.now"
                      type="button"
                      disabled={busy}
                      aria-pressed={!later}
                      onClick={() => {
                        setLater(false)
                        clearApproval()
                      }}
                    >
                      Now
                    </button>
                    <button
                      type="button"
                      disabled={busy} data-access="publish.schedule"
                      aria-pressed={later}
                      onClick={() => {
                        setLater(true)
                        clearApproval()
                      }}
                    >
                      Schedule
                    </button>
                  </div>
                </div>
                {later && (
                  <label className="ep-date">
                    <span>Local time · {postingZone}</span>
                    <input
                      type="datetime-local"
                      value={when}
                      required
                      disabled={busy}
                      onChange={(event) => {
                        setWhen(event.target.value)
                        clearApproval()
                      }}
                    />
                  </label>
                )}
                {later && (
                  <RepeatControls
                    fr={fr}
                    busy={busy}
                    zone={postingZone}
                    when={when}
                    rule={rule}
                    changeZone={(z) => {
                      setPostingZone(z)
                      setRule({ ...rule, fold: '' })
                      clearApproval()
                    }}
                    setRule={(r) => {
                      setRule(r)
                      if (r.frequency !== 'once')
                        setVariants((prev) =>
                          Object.fromEntries(Object.entries(prev).map(([k, v]) => [k, v && { ...v, when: '' }])),
                        )
                      clearApproval()
                    }}
                    destinations={selected.length}
                  />
                )}
                {connected.length > 0 && !allowAutomatic && (
                  <p className="ep-note">
                    Automatic publishing requires{' '}
                    {rights.matrix
                      ? rights.unlock(later ? 'publish.automatic' : 'publish.now')
                      : 'Ultimate'}
                    . Check your plan for other options.
                  </p>
                )}
                {connected.length > 0 && allowAutomatic && (
                  <fieldset className="ep-approval" disabled={busy}>
                    <legend>Automatic publishing</legend>
                    {connected.map((channel) => (
                      <label key={channel.id} data-access={variants[channel.id]?.when||later?'publish.automatic':'publish.now'}>
                        <input
                          type="checkbox"
                          disabled={!permitsAuto(channel.id) || (needsApproval && audience === 'limited')}
                          checked={approvals[channel.id] === channel.account}
                          onChange={(event) =>
                            setApprovals({
                              ...approvals,
                              [channel.id]: event.target.checked ? channel.account : '',
                            })
                          }
                        />
                        <span>
                          Publish this post publicly on {channel.name} as <strong>{channel.account}</strong>
                        </span>
                      </label>
                    ))}
                    <p className="ep-note">
                      {fr
                        ? 'Laissez l’application ou le serveur en marche à l’heure prévue.'
                        : 'Keep this app or its server running at delivery time.'}{' '}
                      {connected.some((c) => c.network)
                        ? fr
                          ? 'Pour un rappel, sélectionnez un profil manuel.'
                          : 'For a reminder, select a manual profile.'
                        : fr
                          ? 'Les comptes non cochés reçoivent un rappel.'
                          : 'Unchecked accounts get a manual handoff.'}
                    </p>
                  </fieldset>
                )}
                {selected.length > 0 && (
                  <fieldset className="ep-approval" disabled={busy}>
                    <legend>{fr ? 'Validation locale' : 'Local review'}</legend>
                    <label>
                      <input data-access="action.planner.require_named_approval_before_delivery"
                        type="checkbox"
                        disabled={series||draft?.reviewAgain}
                        checked={needsApproval}
                        onChange={(e) => {
                          askApproval(e.target.checked)
                          clearApproval()
                        }}
                      />
                      {fr
                        ? 'Exiger une approbation nominative avant tout envoi'
                        : 'Require named approval before delivery'}
                    </label>
                    {needsApproval && (
                      <>
                        <label>
                          {fr ? 'Public visé' : 'Audience'}
                          <select data-access="action.planner.audience"
                            value={automatic.length ? 'public' : audience}
                            disabled={!!automatic.length}
                            onChange={(e) => {
                              setAudience(e.target.value as Audience)
                              clearApproval()
                            }}
                          >
                            <option value="public">Public</option>
                            <option value="limited">
                              {fr ? 'Restreint · manuel' : 'Limited · manual only'}
                            </option>
                          </select>
                        </label>
                        <p className="ep-note">
                          {fr
                            ? 'Chaque envoi attend une validation sur cet appareil. Toute modification enregistrée du projet suspend les envois en attente.'
                            : 'Review each saved output on this device. Saving project changes puts pending deliveries on hold.'}
                        </p>
                        {audience === 'limited' && !automatic.length && (
                          <p className="ep-note">
                            {fr
                              ? 'Sélectionnez ce public sur le réseau lors de la publication.'
                              : 'Choose this audience on the network when posting manually.'}
                          </p>
                        )}
                      </>
                    )}
                  </fieldset>
                )}
              </section>
            </div>
            <footer className="ep-footer">
              <span>{counts || (fr ? 'Choisissez une destination' : 'Select at least one destination')}</span>
              <button data-access="tool.preview" className="ep-preview-jump" type="button" disabled={busy || !shown} onClick={() => {
                previewPicker.current?.focus({ preventScroll: true })
                previewPicker.current?.scrollIntoView({ block: 'center' })
              }}>{fr ? 'Aperçu' : 'Preview'}</button>
              <button type="submit" className="ep-primary" disabled={busy || !selected.length || !preview}>
                {busy ? (
                  <LoaderCircle className="ep-spin" size={16} />
                ) : scheduled ? (
                  <CalendarClock size={16} />
                ) : (
                  <Send size={16} />
                )}
                {busy ? 'Adding…' : buttonText}
              </button>
            </footer>
          </form>
        )}
      </div>
    </dialog>,
    document.body,
  )
}

// Poll a count only. The editor need not retrieve the entire history or copy.
export function useDueReminders(active: boolean) {
  const [count, setCount] = useState(0)
  useEffect(() => {
    if (!features.planner || !active) return
    let disposed = false
    const check = async () => {
      if (document.hidden) return
      try {
        const result = await request<{ due: number }>('/api/deliveries/due')
        if (!disposed) setCount(result.due || 0)
      } catch {
        if (!disposed) setCount(0)
      }
    }
    void check()
    const timer = window.setInterval(check, 15000)
    document.addEventListener('visibilitychange', check)
    return () => {
      disposed = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [active])
  return count
}
