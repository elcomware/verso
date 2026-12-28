import type { Locale } from '../projects/model'
import { agendaMessages, type AgendaText } from './agendaMessages'
import { QueueError, queueMessage } from './queueMessages'
import { identityAvailable, type SocialNetwork } from './ConnectedAccounts'
import { useEffect, useRef, useState } from 'react'
import { SearchCheck } from 'lucide-react'
import { studioFetch } from '../../adapters/platform'
import { id as newId } from '../projects/model'
import { usePolicy } from '../../app/Policy'
import { retryTime } from './plannerReceipt'
import './plannerReview.css'

type Delivery = {
  id: string
  status: string
  account?: string
  channel: string
  caption: string
  checkedAt?: string
  retryAt?: string
  replacedBy?: string
  auto?: boolean
  approval?: unknown
  manualFallback?: boolean
}

type Props = {
  lang?: Locale
  item: Delivery
  channels: SocialNetwork[]
  onRefresh: (matched: boolean) => void
}

function providerField(item: Delivery, t: AgendaText) {
  switch (item.channel) {
    case 'linkedin':
      return {
        label: t('linkedin'),
        example: 'urn:li:share:123456',
        format: /^urn:li:(share|ugcPost):[0-9]{1,40}$/,
      }
    case 'bluesky':
      return {
        label: t('bluesky'),
        example: 'at://did:plc:abc/app.bsky.feed.post/123',
        format: /^at:\/\/did:[a-z0-9]+:[A-Za-z0-9._:%-]+\/app\.bsky\.feed\.post\/[a-zA-Z0-9_~:-]{1,128}$/,
      }
    case 'mastodon':
      return { label: t('mastodon'), example: '1234567890', format: /^[0-9]{1,40}$/ }
    case 'facebook': {
      const page = /^Page ([1-9][0-9]{0,29})$/.exec(item.account || '')?.[1]
      if (!page || !item.caption.trim()) return
      return {
        label: t('facebook'),
        example: page + '_123456',
        format: new RegExp('^' + page + '_[1-9][0-9]{0,29}$'),
      }
    }
  }
}

function ReceiptCheck({
  item,
  field,
  lang,
  onRefresh,
}: Pick<Props, 'item' | 'onRefresh'> & { lang: Locale; field: NonNullable<ReturnType<typeof providerField>> }) {
  const { t } = agendaMessages(lang)
  const mediaError = t('mediaError')
  const unconfirmed = t('unconfirmed')
  const [image, setImage] = useState('')
  const [ready, setReady] = useState(false)
  const [candidate, setCandidate] = useState('')
  const [reviewed, setReviewed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const pending = useRef(false)
  const path = '/api/deliveries/' + encodeURIComponent(item.id)
  const receipt = candidate.trim()
  const valid = field.format.test(receipt)
  useEffect(() => {
    let current = true
    studioFetch(path + '/media', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw Error(mediaError)
        const data = await response.json()
        if (typeof data?.image !== 'string' || !/^data:image\/(png|jpeg);base64,/.test(data.image))
          throw Error(mediaError)
        if (current) setImage(data.image)
      })
      .catch(() => {
        if (current) setMessage(mediaError)
      })
    return () => {
      current = false
    }
  }, [path, mediaError])

  async function check() {
    if (pending.current || !valid || !ready || !reviewed || retryTime(item) > Date.now()) return
    pending.current = true
    setBusy(true)
    setMessage('')
    let matched = false
    try {
      const response = await studioFetch(path + '/reconcile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ account: item.account, receipt, reviewedMedia: true }),
      })
      const data = await response.json()
      matched = response.ok && data?.status === 'published' && data.receipt === receipt && !data.error
      // Only a refreshed queue can show a verified publication. Never modify
      // the delivery, publish again or retry a check based on this response.
      if (matched) setMessage(t('refreshing'))
      else if (response.ok && data?.status === 'unknown')
        setMessage(t('notFound'))
      else if (!response.ok && data?.code) setMessage(queueMessage(new QueueError(data.code), lang))
      else setMessage(unconfirmed)
    } catch {
      setMessage(unconfirmed)
    } finally {
      setReviewed(false)
      setBusy(false)
      pending.current = false
      onRefresh(matched)
    }
  }

  return (
    <div className="pr-fields">
      <span>
        {t('findPost')} <strong>{item.account}</strong> {t('compare')}
      </span>
      {image && (
        <img
          src={image}
          alt={t('comparison')}
          onLoad={() => setReady(true)}
          onError={() => {
            setReady(false)
            setMessage(mediaError)
          }}
        />
      )}
      {!ready && !message && <span role="status">{t('loadingImage')}</span>}
      <label>
        {field.label}
        <input
          type="text"
          maxLength={2048}
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          autoComplete="off"
          value={candidate}
          placeholder={field.example}
          disabled={busy}
          aria-invalid={!!candidate && !valid}
          onChange={(event) => {
            setCandidate(event.target.value)
            setReviewed(false)
            if (ready) setMessage('')
          }}
        />
      </label>
      {candidate && !valid && (
        <span className="pr-help" role="status">
          {t('useFormat')} · {field.example}
        </span>
      )}
      <label className="pr-confirm">
        <input
          type="checkbox"
          checked={reviewed}
          disabled={!ready || !valid || busy}
          onChange={(event) => setReviewed(event.target.checked)}
        />
        <span>{t('match')} {item.account}.</span>
      </label>
      {message && (
        <span role="status" className="pr-help">
          {message}
        </span>
      )}
      <button
        type="button"
        className="pr-verify"
        onClick={check}
        disabled={!ready || !valid || !reviewed || busy}
      >
        {busy ? t('checking') : t('verify')}
      </button>
    </div>
  )
}

function ManualHandoff({ item, onRefresh, t }: Pick<Props, 'item' | 'onRefresh'> & { t: AgendaText }) {
  const { enabled } = usePolicy()
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  if (!enabled('publish.manual') || !enabled('network.' + item.channel)) return null
  const prepare = async () => {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setFailed(false)
    const id = newId()
    try {
      const response = await studioFetch('/api/deliveries/' + encodeURIComponent(item.id) + '/handoff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      })
      const job = response.ok && (await response.json())
      if (!job || job.id !== id || job.channel !== item.channel || job.auto !== false ||
          job.status !== 'manual' || job.account !== '') throw Error()
      onRefresh(false)
    } catch {
      setFailed(true)
      pending.current = false
      setBusy(false)
    }
  }
  return (
    <div className="pr-check">
      <span>
        {t('manualCopy')}
      </span>
      <button type="button" disabled={busy} onClick={prepare}>
        {t('prepare')}
      </button>
      {failed && (
        <span role="status" className="pr-help">
          {t('failedHandoff')}
        </span>
      )}
    </div>
  )
}

export function PlannerReview({ item, channels, onRefresh, lang }: Props) {
  const { fr } = usePolicy()
  const language = lang ?? (fr ? 'fr' : 'en')
  const { t, dateTime, cooldown, reconnectReceipt } = agendaMessages(language)
  const [open, setOpen] = useState(false)
  const held = retryTime(item) > Date.now()
  const unknown = item.status === 'unknown'
  if (item.manualFallback && item.status === 'failed' && item.auto && !item.approval && !held && !item.replacedBy)
    return <ManualHandoff t={t} key={item.id} item={item} onRefresh={onRefresh} />
  if (!unknown && !item.checkedAt && !held) return null
  const field = providerField(item, t)
  const connected = channels.some((c) => c.id === item.channel && identityAvailable(c,item.account))
  return (
    <div className="pr-check">
      {item.checkedAt && <span>{t('lastCheck')} · {dateTime(item.checkedAt)}</span>}
      {held && <span>{cooldown(item.retryAt!)}</span>}
      {unknown && (
        <>
          <span>{t('checkRequired')}</span>
          {item.auto &&
            item.account &&
            !item.replacedBy &&
            (!field ? (
              <span>
                {item.channel === 'facebook' && !item.caption.trim()
                  ? t('facebookCaption')
                  : t('noReceiptCheck')}
              </span>
            ) : !connected ? (
              <span>{reconnectReceipt(item.account)}</span>
            ) : (
              !held && (
                <>
                  <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
                    <SearchCheck size={17} />
                    {open ? t('closeCheck') : t('checkProvider')}
                  </button>
                  {open && (
                    <ReceiptCheck
                      lang={language}
                      key={JSON.stringify([item.id, item.channel, item.account])}
                      item={item}
                      field={field}
                      onRefresh={onRefresh}
                    />
                  )}
                </>
              )
            ))}
        </>
      )}
    </div>
  )
}
