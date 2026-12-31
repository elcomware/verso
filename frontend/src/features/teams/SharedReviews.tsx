import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeft, Download, RefreshCw } from 'lucide-react'
import { formatInfo, type Project } from '../projects/model'
import { saveBlob, studioFetch, workspaceProject } from '../../adapters/platform'
import { Preview } from '../rendering/Preview'
import { paint } from '../rendering/render'
import { usePolicy } from '../../app/Policy'
import { markPreferences, prepareWatermark, rulesForMark } from '../export/watermark'
import { hasMark } from '../export/watermarkPolicy'
import { Dialog } from '../../ui/UI'
import type { EditorProps } from '../../app/types'
import { reviewMessages } from './reviewMessages'
import { observeAccountChange, ReviewPreviews, ReviewRequests } from '../review/reviewPreviews'
import './sharedReviews.css'

class ShareError extends Error {}

const api = '/api/account/reviews'
type Item = {
  id: string
  owner: string
  recipient: string
  project: string
  name: string
  revision: number
  expiresAt: string
  pages: {id: string; number: number; download: boolean}[]
}

export function SharePages({x, back, close}: {x: EditorProps; back: () => void; close: () => void}) {
  const doc = x.p
  const { plan, enabled } = usePolicy()
  const permitted = enabled('export.jpg','Free') && !x.organisationName
  const [recipient, setEmail] = useState('')
  const [hours, setHours] = useState(24)
  const [busy, wait] = useState(false)
  const [error, fail] = useState('')
  const [selected, set] = useState<Record<string,boolean>>({[doc.pages[0].id]:false})
  const lock = useRef(false)
  const count = Object.keys(selected).length
  const text = reviewMessages(doc.locale === 'fr')

  const marks = markPreferences(doc.id)
  const visibleMarks = [
    rulesForMark(plan).visible(marks.hidden) && 'Verso',
    hasMark(marks.mark) && (marks.mark.name || text.myLogo),
  ].filter(Boolean)

  async function grant() {
    if (lock.current || !count || count > 4 || !recipient.trim()) return
    lock.current = true
    wait(true)
    fail('')
    const changed = text.changed
    try {
      const path = workspaceProject(doc.id)
      const [local, pair] = await Promise.all([studioFetch(path),studioFetch(path+'/revisions')])
      if (!local.ok || !pair.ok) throw new ShareError(changed)
      const saved: Project = await local.json()
      const {dirty,behind,cloud,local:revision} = await pair.json()
      if (dirty || behind || revision !== x.lastRevision?.() || saved.revision !== revision ||
          saved.id !== doc.id || saved.pages.some(p => p.edition === 'account-brand')) throw new ShareError(changed)
      // Render the persisted copy. Editor-only overlays and unselected pages
      // never become part of the payload.
      const pages = []
      // Snapshot the sender's choices once. The recipient sees these pixels,
      // even if they have different brand settings on their own device.
      const applyMark = await prepareWatermark(plan, saved.id, marks)
      const [w,h] = formatInfo(saved.format)
      for (const page of saved.pages) {
        if (!Object.hasOwn(selected,page.id)) continue
        const canvas = document.createElement('canvas')
        await paint(canvas,page,saved.format,saved.locale,Math.min(1,640/Math.max(w,h)))
        applyMark(canvas)
        const preview = canvas.toDataURL('image/jpeg',0.84)
        let original: string | undefined
        if (permitted && selected[page.id]) {
          await paint(canvas,page,saved.format,saved.locale)
          applyMark(canvas)
          original = canvas.toDataURL('image/jpeg',0.94)
        }
        pages.push({id: page.id,preview,original})
      }
      if (pages.length !== count || x.lastRevision?.() !== revision) throw new ShareError(changed)
      const body = JSON.stringify({project:doc.id,revision:cloud,recipient:recipient.trim(),hours,pages})
      if (new Blob([body]).size > 12*1024*1024)
        throw new ShareError(text.tooLarge)
      const response = await studioFetch(api,{method:'POST',headers:{'Content-Type':'application/json'},body})
      if (response.status===409) throw new ShareError(changed)
      if (!response.ok) throw new ShareError(text.grantDenied)
      close()
      x.notify(text.shared)
    } catch (e) {
      fail(e instanceof ShareError ? e.message : text.retry)
    } finally {lock.current=false;wait(false)}
  }

  return <form className="ps-consent share-pages" onSubmit={e=>{e.preventDefault();void grant()}}>
    <button disabled={busy} type="button" onClick={back}><ArrowLeft size={16}/>{text.back}</button>
    <label>{text.email}
      <input type="email" required autoComplete="off" value={recipient} disabled={busy} onChange={e=>setEmail(e.target.value)}/>
    </label>
    <label>{text.duration}
      <select value={hours} disabled={busy} onChange={e=>setHours(Number(e.target.value))}>
        <option value={1}>1 h</option><option value={24}>24 h</option><option value={168}>{text.week}</option>
      </select>
    </label>
    <p>{x.organisationName
      ? text.teamIntro(x.organisationName)
      : text.personalIntro}</p>
    {!!visibleMarks.length && <p>{text.watermarks} · {visibleMarks.join(' + ')}</p>}
    <fieldset disabled={busy}>
      {doc.pages.map((p,i) => {
        const included = Object.hasOwn(selected,p.id)
        return <div key={p.id}>
          <Preview p={p} format={doc.format} lang={doc.locale} scale={0.12}/>
          <label><input type="checkbox" aria-label={text.sharePage + ' ' + (i+1)}
            checked={included} disabled={!included && count>=4} onChange={e=>{
              const next = {...selected}
              if (e.target.checked) next[p.id]=false
              else delete next[p.id]
              set(next)
            }}/>Page {i+1}</label>
          {permitted && included && <label><input type="checkbox" aria-label={text.allowDownload + ' ' + (i+1)}
            checked={selected[p.id]} onChange={e=>set({...selected,[p.id]:e.target.checked})}/>{text.allowDownload}</label>}
        </div>
      })}
    </fieldset>
    <p>{x.organisationName
      ? text.teamHint
      : text.personalHint}</p>
    {error && <p role="alert">{error}</p>}
    <button className="ps-allow" disabled={busy || !count || !recipient.trim()} type="submit">{busy?text.sharing:text.grant}</button>
  </form>
}

type ReviewProps = {email: string; fr: boolean}

export function SharedReviews(props: ReviewProps) {
  return <AccountReviews key={props.email} {...props} />
}

function AccountReviews({email, fr}: ReviewProps) {
  const {can} = usePolicy()
  const [cache] = useState(() => new ReviewPreviews())
  const grants = useRef<string[]>([])
  const [remember, optIn] = useState(false)
  const [items, set] = useState<Item[]>([])
  const [selected, choose] = useState('')
  const [confirm, ask] = useState('')
  const [index, page] = useState(0)
  const [epoch, refresh] = useState(0)
  const [error, fail] = useState('')
  const [busy, wait] = useState(false)
  const [image, show] = useState<{key:string;src:string}>()
  const text = reviewMessages(fr)
  const unavailable = text.unavailable
  const active = items.find(r => r.id===selected)
  const current = active?.pages[index]
  const base = active && current ? api+'/'+encodeURIComponent(active.id)+'/'+encodeURIComponent(current.id) : ''

  const proof = active && current ? JSON.stringify([base, active.revision, active.expiresAt]) : ''
  const suspended = useRef(document.hidden)
  const [requests] = useState(() => new ReviewRequests())

  function closeProof() {
    requests.cancel('preview')
    requests.cancel('action')
    wait(false)
    choose('')
    show(undefined)
    fail('')
  }

  useLayoutEffect(() => {
    function clear() {
      requests.clear()
      cache.clear()
      grants.current = []
      set([])
      closeProof()
      ask('')
      optIn(false)
    }
    function suspend() {
      suspended.current = true
      clear()
    }
    function resume() {
      if (!suspended.current || document.hidden) return
      suspended.current = false
      refresh(k => k + 1)
    }
    function visibility() {
      if (document.hidden) suspend()
      else resume()
    }
    const stop = observeAccountChange(() => {
      clear()
      // Verify the workspace generation. A change will reload the guest or
      // new profile through studioFetch, even if no dialog was open.
      refresh(k => k + 1)
    })
    window.addEventListener('pagehide', suspend)
    window.addEventListener('pageshow', resume)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      stop()
      requests.clear()
      cache.clear()
      window.removeEventListener('pagehide', suspend)
      window.removeEventListener('pageshow', resume)
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [cache, requests])

  useEffect(() => {
    async function update() {
      if (suspended.current || document.hidden) return
      const signal = requests.begin('list')
      try {
        const r = await studioFetch(api, {cache: 'no-store', signal})
        if (!r.ok) throw Error()
        const rows: Item[] = await r.json()
        if (signal.aborted || document.hidden) return
        const open = rows.filter(r => (r.owner === email || r.recipient === email) &&
          Date.parse(r.expiresAt) > Date.now())
        if (grants.current.some(id => !open.some(r => r.id === id))) cache.clear()
        grants.current = open.map(r => r.id)
        set(open)
        if (selected && !open.some(r => r.id === selected)) closeProof()
      } catch {
        if (signal.aborted) return
        cache.clear()
        set([])
        closeProof()
        fail(unavailable)
      }
    }
    void update()
    const timer = setInterval(update, 20000)
    return () => {
      clearInterval(timer)
      requests.cancel('list')
    }
  }, [epoch, selected, unavailable, cache, requests, email])

  useEffect(() => {
    if (!items.length) return
    const until = Math.min(...items.map(r => Date.parse(r.expiresAt)))
    const timer = setTimeout(() => {
      cache.clear()
      const now = Date.now()
      if (active && Date.parse(active.expiresAt) <= now) closeProof()
      set(old => old.filter(r => Date.parse(r.expiresAt) > now))
      refresh(k => k + 1)
    }, Math.max(0, until - Date.now()))
    return () => clearTimeout(timer)
  }, [items, active, cache])

  // Changing pages or receiving a new revision also cancels a pending
  // original. Never apply a response from a previous selection.
  useLayoutEffect(() => {
    if (!proof) return
    wait(false)
    return () => {
      requests.cancel('action')
      requests.cancel('preview')
    }
  }, [proof, current?.download, requests])

  useEffect(() => {
    if (!active || !current || suspended.current || document.hidden) return
    const signal = requests.begin('preview')
    const until = Date.parse(active.expiresAt)
    const allowed = async () => {
      const response = await studioFetch(api, {cache: 'no-store', signal})
      if (!response.ok) return false
      const rows: Item[] = await response.json()
      return rows.some(row => row.id === active.id && row.revision === active.revision &&
        row.recipient === email && Date.parse(row.expiresAt) > Date.now() &&
        row.pages.some(p => p.id === current.id))
    }
    const requestImage = async (): Promise<string> => {
      const r = await studioFetch(base + '/preview', {cache: 'no-store', signal})
      if (!r.ok) throw Error()
      const data = await r.json()
      if (!data.image.startsWith('data:image/jpeg;base64,')) throw Error()
      return data.image
    }
    async function load() {
      const src = remember ? await cache.read(proof, allowed, requestImage, signal) : await requestImage()
      if (signal.aborted || document.hidden) return
      if (Date.now() >= until) throw Error()
      show({key: proof, src})
    }
    load().catch(() => {
      if (signal.aborted) return
      cache.clear()
      show(undefined)
      fail(unavailable)
    })
    return () => requests.cancel('preview')
  }, [proof, current?.download, epoch, remember, email, unavailable, cache, requests])

  async function revoke(id: string) {
    if (!can('reviews.share') || busy || suspended.current) return
    const signal = requests.begin('action')
    wait(true)
    try {
      const r = await studioFetch(api + '/' + encodeURIComponent(id), {method: 'DELETE', signal})
      if (signal.aborted) return
      if (!r.ok) throw Error()
      cache.clear()
      set(old => old.filter(r => r.id !== id))
      ask('')
      refresh(k => k + 1)
    } catch {
      if (!signal.aborted) fail(unavailable)
    } finally {
      if (!signal.aborted) wait(false)
    }
  }

  async function download() {
    if (!active || !current?.download || busy || suspended.current) return
    const signal = requests.begin('action')
    wait(true)
    try {
      const r = await studioFetch(base + '/original', {cache: 'no-store', signal})
      if (!r.ok) throw Error()
      const {image} = await r.json()
      if (signal.aborted || document.hidden) return
      if (Date.parse(active.expiresAt) <= Date.now() || !image.startsWith('data:image/jpeg;base64,')) throw Error()
      const data = Uint8Array.from(atob(image.split(',')[1]), c => c.charCodeAt(0))
      await saveBlob(new Blob([data], {type: 'image/jpeg'}), 'Review-page-' + current.number + '.jpg')
    } catch {
      if (signal.aborted) return
      cache.clear()
      show(undefined)
      fail(unavailable)
    } finally {
      if (!signal.aborted) wait(false)
    }
  }
  const reload=()=>{
    requests.clear()
    cache.clear()
    fail('')
    show(undefined)
    refresh(k=>k+1)
  }
  const refreshButton=<button className="sb" disabled={busy} onClick={reload}><RefreshCw size={15}/>{text.refresh}</button>
  return <section className="shared-reviews">
    <div className="sx"><h2>{text.title}</h2>{refreshButton}</div>
    <label className="review-memory">
      <input type="checkbox" checked={remember} onChange={e=>{
        cache.clear()
        optIn(e.target.checked)
      }}/>
      <span>{text.optIn}
      <small>{text.memoryNotice}</small></span>
    </label>
    {error && !active && <p role="alert">{error}</p>}
    {items.map(r=>{
      const owner = r.owner===email
      return <article key={r.id}>
        <div><b>{r.name}</b>
          <small>{owner?text.sharedWith + ' ' + r.recipient:text.from + ' ' + r.owner} · #{r.revision}</small>
          <small>{text.expires + ' ' + new Date(r.expiresAt).toLocaleString(fr?'fr':'en-GB')}</small>
        </div>
        {owner ? !can('reviews.share') ? null : confirm===r.id ? <>
          <button disabled={busy} className="sb" onClick={()=>ask('')}>{text.cancel}</button>
          <button disabled={busy} className="sb dark" onClick={()=>revoke(r.id)}>{text.confirm}</button>
        </> : <button className="sb" onClick={()=>ask(r.id)}>{text.revoke}</button>
        : <button className="sb" onClick={()=>{page(0);fail('');choose(r.id)}}>{text.review + ' ' + r.name}</button>}
      </article>
    })}
    {active && current && <Dialog title={active.name} close={closeProof} width={595}>
      <div className="shared-proof">
        <div>{active.owner} · #{active.revision}</div>
        <small>{fr?'Projet en lecture seule. Les pages autorisées sont disponibles en image uniquement.':
          'View-only project. Only approved pages can be downloaded as images.'}</small>
        <div className="sx">{active.pages.map((p,i)=>
          <button key={p.id} className={'sb'+(index===i?' dark':'')} aria-pressed={index===i} onClick={()=>{fail('');page(i)}}>Page {p.number}</button>)}
        </div>
        {image?.key===proof && <img src={image.src} alt={'Page '+current.number}/>}
        {error && <p role="alert">{error}</p>}
        <div className="sx">{refreshButton}
          {current.download && <button className="sb" disabled={busy} onClick={download}><Download size={15}/>{text.downloadPage + ' ' + current.number}</button>}
        </div>
      </div>
    </Dialog>}
  </section>
}
