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
  Image as ImageIcon,
  LoaderCircle,
  Send,
  X,
} from 'lucide-react'
import {
  accountList,
  ConnectedAccounts,
  type Target,
} from './ConnectedAccounts'
import { CaptionField } from '../publishing/CaptionField'
import { matchingStyles } from '../publishing/captionEdit'
import { issue, RepeatControls } from './ScheduleTools'
import { SocialPost } from '../publishing/SocialPost'
import {
  type Piece,
  expandSchedule,
  initialRule,
  wallInZone,
} from './socialSchedule'
import { organisationZone } from '../../adapters/platform'
import { id as newId, type Locale } from '../projects/model'
import { channelFor, type PostCaptions } from '../publishing/copy'
import { StudioVariants, type Preview, type Variant } from './StudioVariants'
import { checkQueueReceipt } from './plannerReceipt'
import type { ApprovalSource, Audience } from './DeliveryApproval'
import { PlannerQueue, type Delivery } from './PlannerQueue'
import { mediaBlob } from './plannerMedia'
import { PublishChannels } from './PublishChannels'
import { StudioHelp } from '../workspace/StudioHelp'
import { PaneGrip, PreviewSize, ExportPreview, ConfirmImmediate } from './StudioPanes'
import './planner.css'
import './publishStudio.css'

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

type Message = { text: string; error?: boolean }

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
  const [channelError, setChannelError] = useState('')
  const [queue, setQueue] = useState<Delivery[] | null>(null)
  const [queueError, setQueueError] = useState('')
  const [previewDevice, setPreviewDevice] = useState<import('../publishing/SocialPost').PostPreviewDevice>('desktop')
  const [confirming, confirm] = useState(false)
  const [showQueue, setShowQueue] = useState(false)
  // Preview choice is separate from delivery selection and consent.
  const [viewing, view] = useState(previewProfile ?? preferredNetwork?.toLowerCase() ?? '')
  const previewPicker = useRef<HTMLSelectElement>(null)
  const previewSingle = useRef<HTMLSpanElement>(null)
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
  // A null override explicitly opts out of a saved destination caption.
  const [variants, setVariants] = useState<Record<string, Variant | null>>({})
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
  const counts = [automatic.length ? automatic.length + (fr?' auto':' automatic') : '', manual ? manual + (fr?' manuel':' manual') : '']
    .filter(Boolean)
    .join(' · ')

  function switchView(toQueue: boolean) {
    setShowQueue(toQueue)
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

  const direct = automatic.filter(c => !later && !variants[c.id]?.when)
  async function submit(confirmed = false) {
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
    if (!needsApproval && direct.length && !confirmed) {
      confirm(true)
      return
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
    setNotice({
      text: needsApproval
        ? fr
          ? 'En attente de validation locale. Examinez chaque envoi ci-dessous.'
          : 'Waiting for local approval. Review each delivery below.'
        : 'Added to the queue · ' + counts + (manual ? '. Download manual posts below.' : '.'),
    })
  }

  const scheduled = later || selected.some((c) => variants[c.id]?.when)
  const buttonText = needsApproval
    ? fr
      ? 'Préparer la validation'
      : 'Prepare for review'
    : direct.length
      ? (fr ? 'Publier maintenant' : 'Publish now')
      : scheduled
        ? (fr ? 'Programmer la publication' : 'Schedule post')
        : (fr ? 'Ajouter à la file' : 'Add to queue')

  return createPortal(
    <dialog
      ref={dialog}
      className={'ew-planner'+(showQueue?'':' ep-studio')}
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
      {confirming && <ConfirmImmediate fr={fr} direct={direct} total={selected.length}
        close={()=>confirm(false)} confirm={()=>{confirm(false);void submit(true)}}/>}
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
            {fr?'Planificateur':'Post planner'}
          </h2>
          {!showQueue && <span className="ep-title">{name}</span>}
          <nav aria-label={fr?'Vues du planificateur':'Planner views'}>
            <button data-access="action.planner.compose"
              type="button"
              disabled={busy}
              aria-pressed={!showQueue}
              onClick={() => switchView(false)}
            >
              {fr?'Rédiger':'Compose'}
            </button>
            <button data-access="action.planner.queue" type="button" disabled={busy} aria-pressed={showQueue} onClick={() => switchView(true)}>
              {fr?'File':'Queue'}
              {!!queue?.length && <span>{queue.length}</span>}
            </button>
          </nav>
          {!showQueue && <ExportPreview fr={fr} name={name} busy={busy} setBusy={setBusy}
            image={visual?.url} report={setNotice}/>}
          <button
            className="ep-close"
            type="button"
            aria-label={fr?'Fermer le planificateur':'Close planner'}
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
          <PlannerQueue {...{queue,queueError,busy,channels,allowAutomatic,fr,zone,setBusy,setNotice,loadQueue,describe,switchView}}/>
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
              <PublishChannels image={preview?.url} {...{name,fr,busy,selection,destinations,channels,channelError,profiles,
                toggle,accounts,loadChannels,allowAutomatic}}/>
              <PaneGrip side="left" fr={fr}/>
              <section className="ep-preview" data-preview-device={previewDevice} aria-label={fr ? 'Aperçu de la publication' : 'Post preview'}>
                <div className="ep-preview-tools">
                  {choices.length===1 && shown?<span ref={previewSingle} tabIndex={-1} className="ep-preview-single">
                    {fr?'Aperçu : ':'Preview: '}{shown.name}
                  </span>:<label>
                    <span>{fr ? 'Aperçu' : 'Preview'}</span>
                    <select data-access="action.planner.preview_destination" ref={previewPicker} aria-label={fr ? 'Destination de l’aperçu' : 'Preview destination'}
                      value={shown?.id ?? ''} disabled={busy || !choices.length}
                      onChange={(event) => view(event.target.value)}>
                      {choices.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                  </label>}
                  <button data-access="action.planner.edit_caption" type="button" className="ep-plain" disabled={busy} onClick={editCaption}>
                    {fr ? 'Modifier la légende' : 'Edit caption'}
                  </button>
                  <PreviewSize fr={fr} device={previewDevice} change={setPreviewDevice}/>
                </div>
                <SocialPost
                  network={network}
                  author={profile?.name || shown?.account || previewAuthor}
                  avatar={profile || shown?.account ? undefined : previewAvatar}
                  handle={profile?.handle} individual={profile?.kind==='profile'}
                  fr={fr}
                  title={name}
                  previewDevice={previewDevice}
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
                    {active.variant?.alt !== undefined ? (fr ? 'Texte alternatif partagé' : 'Shared alt text') : (fr?'Texte alternatif':'Alt text')}
                    <textarea
                      value={description}
                      disabled={busy}
                      rows={3}
                      placeholder={fr?'Décrivez l’image pour les lecteurs d’écran':'Describe the image for screen readers'}
                      onChange={(event) => {
                        setDescription(event.target.value)
                        clearApproval()
                      }}
                    />
                  </label>
                </div>
              </section>
              <PaneGrip side="right" fr={fr}/>
              <section className="ep-options">
                <div className="ep-section"><h3>{fr?'Détails':'Post details'}</h3>
                  <span>{needsApproval?(fr?'À valider':'For review'):scheduled?(fr?'Planification':'Scheduling'):(fr?'Brouillon':'Draft')}</span>
                </div>
                <CaptionField field={field} fr={fr} labelClass="ep-label" rows={4} queued
                  label={<span>
                    {fr ? 'Légende partagée' : 'Shared caption'}
                    <small>{Array.from(plain).length.toLocaleString()} {fr ? 'caractères' : 'characters'}</small>
                  </span>}
                  text={copy} styles={sharedStyles} network={network} disabled={busy}
                  placeholder={fr ? 'Rédigez la légende…' : 'Write a caption…'}
                  onFocus={previewShared}
                  change={draft=>{setCopy(draft.text);setSharedStyles(draft.styles);clearApproval()}}/>
                <StudioVariants {...{fr,busy,variantFor,savedCaption,updateVariant,customTargets,plain,
                  view,shown,series,postingZone,description,chooseImage,customField}}/>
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
                      {fr?'Maintenant':'Now'}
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
                      {fr?'Programmer':'Schedule'}
                    </button>
                  </div>
                </div>
                {later && (
                  <label className="ep-date">
                    <span>{fr?'Heure locale':'Local time'} · {postingZone}</span>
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
                    <legend>{fr?'Publication automatique':'Automatic publishing'}</legend>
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
                          {fr?'Publier en public sur':'Publish this post publicly on'} {channel.name} {fr?'avec':'as'} <strong>{channel.account}</strong>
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
                const destination=previewPicker.current??previewSingle.current
                destination?.focus({ preventScroll: true })
                destination?.scrollIntoView({ block: 'center' })
              }}>{fr ? 'Aperçu' : 'Preview'}</button>
              <button type="submit" className="ep-primary" disabled={busy || !selected.length || !preview}>
                {busy ? (
                  <LoaderCircle className="ep-spin" size={16} />
                ) : scheduled ? (
                  <CalendarClock size={16} />
                ) : (
                  <Send size={16} />
                )}
                {busy ? (fr?'En cours…':'Working…') : buttonText}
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
