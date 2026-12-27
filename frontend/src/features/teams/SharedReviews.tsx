import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, Download, RefreshCw } from 'lucide-react'
import { formatInfo, type Project } from '../../model'
import { saveBlob, studioFetch, workspaceProject } from '../../platform'
import { Preview } from '../../Preview'
import { paint } from '../../render'
import { usePolicy } from '../../Policy'
import { markPreferences, prepareWatermark, rulesForMark } from '../../watermark'
import { hasMark } from '../../watermarkPolicy'
import { Dialog } from '../../pro/UI'
import type { EditorProps } from '../../pro/types'
import { observeAccountChange, ReviewPreviews } from '../../pro/reviewPreviews'
import './sharedReviews.css'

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
  const t = (en: string, fr: string) => doc.locale === 'fr' ? fr : en

  const marks = markPreferences(doc.id)
  const visibleMarks = [
    rulesForMark(plan).visible(marks.hidden) && 'Social Studio',
    hasMark(marks.mark) && (marks.mark.name || t('My logo', 'Mon logo')),
  ].filter(Boolean)

  async function grant() {
    if (lock.current || !count || count > 4 || !recipient.trim()) return
    lock.current = true
    wait(true)
    fail('')
    const changed = t('The draft changed. Sync again before sharing.', 'Le projet a changé. Synchronisez-le avant de le partager.')
    try {
      const path = workspaceProject(doc.id)
      const [local, pair] = await Promise.all([studioFetch(path),studioFetch(path+'/revisions')])
      if (!local.ok || !pair.ok) throw Error(changed)
      const saved: Project = await local.json()
      const {dirty,behind,cloud,local:revision} = await pair.json()
      if (dirty || behind || revision !== x.lastRevision?.() || saved.revision !== revision ||
          saved.id !== doc.id || saved.pages.some(p => p.edition === 'account-brand')) throw Error(changed)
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
      if (pages.length !== count || x.lastRevision?.() !== revision) throw Error(changed)
      const body = JSON.stringify({project:doc.id,revision:cloud,recipient:recipient.trim(),hours,pages})
      if (new Blob([body]).size > 12*1024*1024)
        throw Error(t('Choose fewer downloads. This review exceeds 12 MiB.', 'Choisissez moins de téléchargements. Limite de 12 Mio.'))
      const response = await studioFetch(api,{method:'POST',headers:{'Content-Type':'application/json'},body})
      if (response.status===409) throw Error(changed)
      if (!response.ok) throw Error(t('Check the reviewer’s Studio email and your sharing permissions.', 'Vérifiez l’adresse du compte Studio et vos droits de partage.'))
      close()
      x.notify(t('Review shared','Aperçus partagés'))
    } catch (e) {
      fail(e instanceof Error && !(e instanceof TypeError) ? e.message : t('Check your connection and try again.', 'Vérifiez votre connexion et réessayez.'))
    } finally {lock.current=false;wait(false)}
  }

  return <form className="ps-consent share-pages" onSubmit={e=>{e.preventDefault();void grant()}}>
    <button disabled={busy} type="button" onClick={back}><ArrowLeft size={16}/>{t('Back to sync','Retour à la synchronisation')}</button>
    <label>{t('Reviewer email','E-mail de la personne invitée')}
      <input type="email" required autoComplete="off" value={recipient} disabled={busy} onChange={e=>setEmail(e.target.value)}/>
    </label>
    <label>{t('Access duration','Durée de l’accès')}
      <select value={hours} disabled={busy} onChange={e=>setHours(Number(e.target.value))}>
        <option value={1}>1 h</option><option value={24}>24 h</option><option value={168}>{t('7 days','7 jours')}</option>
      </select>
    </label>
    <p>{x.organisationName
      ? t('Share up to four still previews with an active reviewer in ', 'Partagez jusqu’à quatre aperçus fixes avec un réviseur actif de ')+x.organisationName+t('. No downloads, layers or source files.', '. Sans téléchargement, calques ni fichiers sources.')
      : t('Select up to four still previews. Downloads include a full-size JPEG. No layers or source files are shared.', 'Choisissez jusqu’à quatre aperçus fixes. Les téléchargements incluent un JPEG en pleine résolution. Les calques et fichiers sources restent privés.')}</p>
    {!!visibleMarks.length && <p>{t('Watermarks on shared images', 'Filigranes sur les images partagées')} · {visibleMarks.join(' + ')}</p>}
    <fieldset disabled={busy}>
      {doc.pages.map((p,i) => {
        const included = Object.hasOwn(selected,p.id)
        return <div key={p.id}>
          <Preview p={p} format={doc.format} lang={doc.locale} scale={0.12}/>
          <label><input type="checkbox" aria-label={t('Share page ','Partager la page ')+(i+1)}
            checked={included} disabled={!included && count>=4} onChange={e=>{
              const next = {...selected}
              if (e.target.checked) next[p.id]=false
              else delete next[p.id]
              set(next)
            }}/>Page {i+1}</label>
          {permitted && included && <label><input type="checkbox" aria-label={t('Allow download ','Autoriser le téléchargement ')+(i+1)}
            checked={selected[p.id]} onChange={e=>set({...selected,[p.id]:e.target.checked})}/>{t('Allow download','Autoriser le téléchargement')}</label>}
        </div>
      })}
    </fieldset>
    <p>{x.organisationName
      ? t('Use the email of a member who has accepted the Reviewer role. Manage access in Projects → Shared with me. No email is sent.', 'Saisissez l’adresse d’un membre ayant accepté le rôle de réviseur. Gérez les accès dans Projets → Partagés avec moi. Aucun e-mail ne sera envoyé.')
      : t('The reviewer needs a Studio account. Manage access in Projects → Shared with me. No email is sent.', 'Un compte Studio est requis. Gérez l’accès dans Projets → Partagés avec moi. Aucun e-mail ne sera envoyé.')}</p>
    {error && <p role="alert">{error}</p>}
    <button className="ps-allow" disabled={busy || !count || !recipient.trim()} type="submit">{busy?t('Sharing…','Partage…'):t('Grant access','Accorder l’accès')}</button>
  </form>
}

export function SharedReviews({email,fr}: {email: string;fr: boolean}) {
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
  const t = (en:string, french:string) => fr ? french : en
  const unavailable = t('Access unavailable. Refresh the list or check your connection.', 'Accès indisponible. Actualisez la liste ou vérifiez votre connexion.')
  const active = items.find(r => r.id===selected)
  const current = active?.pages[index]
  const base = active && current ? api+'/'+encodeURIComponent(active.id)+'/'+encodeURIComponent(current.id) : ''

  useEffect(() => {
    function reset() {
      cache.clear()
      set([])
      show(undefined)
      choose('')
      ask('')
      optIn(false)
    }
    const stop = observeAccountChange(reset)
    window.addEventListener('pagehide', reset)
    return () => {
      stop()
      cache.clear()
      window.removeEventListener('pagehide', reset)
    }
  },[cache,email])

  useEffect(() => {
    let live=true
    let request = 0
    async function update() {
      const id=++request
      try {
        const r=await studioFetch(api,{cache:'no-store'})
        if (!r.ok) throw Error()
        const rows: Item[] = await r.json()
        if (!live || id!==request || document.hidden) return
        const open=rows.filter(r=>Date.parse(r.expiresAt)>Date.now())
        if (grants.current.some(id=>!open.some(r=>r.id===id))) cache.clear()
        grants.current=open.map(r=>r.id)
        set(open)
        if (selected && !open.some(r=>r.id===selected)) {
          choose('')
          show(undefined)
        }
      } catch {
        if (live && id===request) {
          cache.clear()
          set([])
          choose('')
          show(undefined)
          fail(unavailable)
        }
      }
    }
    void update()
    const timer = setInterval(()=>{if (!document.hidden) void update()},20000)
    function visible() {
      if (document.hidden) {++request;cache.clear();set([]);choose('');show(undefined)}
      else void update()
    }
    document.addEventListener('visibilitychange',visible)
    return () => {live=false;clearInterval(timer);document.removeEventListener('visibilitychange',visible)}
  },[epoch,selected])
  useEffect(() => {
    if (!items.length) return
    const until=Math.min(...items.map(r=>Date.parse(r.expiresAt)))
    const timer=setTimeout(()=>{
      cache.clear()
      set(old=>old.filter(r=>Date.parse(r.expiresAt)>Date.now()))
      show(undefined)
      refresh(k=>k+1)
    },Math.max(0,until-Date.now()))
    return ()=>clearTimeout(timer)
  },[items])
  useEffect(()=>{
    if (!base || !active || !current || document.hidden) return
    let live=true
    const until = Date.parse(active.expiresAt)
    async function allowed() {
      const response = await studioFetch(api,{cache:'no-store'})
      if (!response.ok) return false
      const rows: Item[] = await response.json()
      return rows.some(row => row.id===active!.id && row.revision===active!.revision &&
        row.recipient===email && Date.parse(row.expiresAt)>Date.now() &&
        row.pages.some(p=>p.id===current!.id))
    }
    async function requestImage(): Promise<string> {
      const r=await studioFetch(base+'/preview',{cache:'no-store'})
      if(!r.ok) throw Error()
      const data=await r.json()
      if(!data.image.startsWith('data:image/jpeg;base64,'))throw Error()
      return data.image
    }
    async function load() {
      const src = remember ? await cache.read(base,allowed,requestImage) : await requestImage()
      if (Date.now()>=until || document.hidden) throw Error()
      if (live) show({key:base,src})
    }
    load().catch(()=>{if(live) {cache.clear();show(undefined);fail(unavailable)}})
    return ()=>{live=false}
  },[base,epoch,remember,email])

  async function revoke(id:string) {
    if (!can("reviews.share")) return
    wait(true)
    try {
      const r=await studioFetch(api+'/'+encodeURIComponent(id),{method:'DELETE'})
      if(!r.ok)throw Error()
      cache.clear()
      set(old=>old.filter(r=>r.id!==id))
      ask('')
      refresh(k=>k+1)
    } catch { fail(unavailable) }
    finally {wait(false)}
  }
  async function download() {
    if (!active || !current?.download || busy) return
    wait(true)
    try {
      const r=await studioFetch(base+'/original',{cache:'no-store'})
      if(!r.ok || Date.parse(active.expiresAt)<=Date.now()) throw Error()
      const {image} = await r.json()
      if(!image.startsWith('data:image/jpeg;base64,')) throw Error()
      const data=Uint8Array.from(atob(image.split(',')[1]), c=>c.charCodeAt(0))
      await saveBlob(new Blob([data],{type:'image/jpeg'}),'Review-page-'+current.number+'.jpg')
    } catch {cache.clear(); show(undefined);fail(unavailable)}
    finally {wait(false)}
  }
  const reload=()=>{
    cache.clear()
    fail('')
    show(undefined)
    refresh(k=>k+1)
  }
  const refreshButton=<button className="sb" disabled={busy} onClick={reload}><RefreshCw size={15}/>{t('Refresh reviews','Actualiser les partages')}</button>
  return <section className="shared-reviews">
    <div className="sx"><h2>{t('Private reviews','Partages privés')}</h2>{refreshButton}</div>
    <label className="review-memory">
      <input type="checkbox" checked={remember} onChange={e=>{
        cache.clear()
        optIn(e.target.checked)
      }}/>
      <span>{t('Keep previews in memory','Garder les aperçus en mémoire')}
      <small>{t('Up to 4 previews · 2 MiB. Requires a connection. Cleared when you leave this view.', 'Jusqu’à 4 aperçus · 2 Mio. Connexion requise. Effacés en quittant cette vue.')}</small></span>
    </label>
    {error && !active && <p role="alert">{error}</p>}
    {items.map(r=>{
      const owner = r.owner===email
      return <article key={r.id}>
        <div><b>{r.name}</b>
          <small>{owner?t('Shared with ','Partagé avec ')+r.recipient:t('From ','De ')+r.owner} · #{r.revision}</small>
          <small>{t('Expires ','Expire le ')+new Date(r.expiresAt).toLocaleString(fr?'fr':'en-GB')}</small>
        </div>
        {owner ? !can('reviews.share') ? null : confirm===r.id ? <>
          <button disabled={busy} className="sb" onClick={()=>ask('')}>{t('Cancel','Annuler')}</button>
          <button disabled={busy} className="sb dark" onClick={()=>revoke(r.id)}>{t('Confirm revocation','Confirmer le retrait')}</button>
        </> : <button className="sb" onClick={()=>ask(r.id)}>{t('Revoke access','Retirer l’accès')}</button>
        : <button className="sb" onClick={()=>{page(0);fail('');choose(r.id)}}>{t('Review ','Voir ')+r.name}</button>}
      </article>
    })}
    {active && current && <Dialog title={active.name} close={()=>{choose('');show(undefined);fail('')}} width={595}>
      <div className="shared-proof">
        <div>{active.owner} · #{active.revision}</div>
        <div className="sx">{active.pages.map((p,i)=>
          <button key={p.id} className={'sb'+(index===i?' dark':'')} aria-pressed={index===i} onClick={()=>{fail('');page(i)}}>Page {p.number}</button>)}
        </div>
        {image?.key===base && <img src={image.src} alt={'Page '+current.number}/>}
        {error && <p role="alert">{error}</p>}
        <div className="sx">{refreshButton}
          {current.download && <button className="sb" disabled={busy} onClick={download}><Download size={15}/>{t('Download page ','Télécharger la page ')+current.number}</button>}
        </div>
      </div>
    </Dialog>}
  </section>
}
