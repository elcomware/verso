import { bookStarters } from './bookStarters.ts'
import { BookCoverEditor } from './BookCover.tsx'
import { bookCoverSVG } from './bookCover.ts'
import { defaultLayout } from './bookDesign.ts'
import { BookPreview, BookProperties } from './BookTools'
import { features } from '../release'
import { useMemo, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowLeft,
  BookOpen,
  ImageIcon,
  Check,
  ChevronRight,
  Clock3,
  Copy,
  Eye,
  FileText,
  Globe2,
  PenLine,
  ListTree,
  Settings2,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react'
import { usePolicy } from '../../Policy'
import { id } from '../../model'
import { organisationZone, studioFetch } from '../../platform'
import { ArticleBody } from './ArticleBody.tsx'
import { Grip } from '../../editor/SidePanels'
import { articleIssue, makeBlock, type Block } from './articleText.ts'
import { ArticleTransfer } from './ArticleTransfer'
import {
  newArticle,
  readArticleFile,
  originalTime,
  resolveTime,
  cmsNames,
  displayTime,
  articleSite,
  isDue,
  type Article,
  type ArticleRow,
  type Act,
} from './articlePlan'
import './articles.css'
import './writing.css'

type Props = { fr: boolean; workspace: string; zone: string }
type Stage = 'write' | 'preview' | 'cover'
const endpoint = '/api/articles'
const invalidate = 'studio:articleschanged'
function localZone(fallback: string) {
  return organisationZone() || fallback || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
}
const zones = (zone: string) =>
  Array.from(
    new Set([
      zone,
      'UTC',
      ...(Intl.supportedValuesOf?.('timeZone') || ['Europe/Paris', 'America/New_York']),
      'Africa/Lome',
    ]),
  )

export function ArticlesButton(props: Props) {
  const [open, set] = useState(false)
  const [due, count] = useState(0)
  const t = 'Articles'
  useEffect(() => {
    if (!features.planner) return
    let stop = false,
      loading = false
    const update = async () => {
      if (document.hidden || loading) return
      loading = true
      try {
        const res = await studioFetch(endpoint + '/due', { cache: 'no-store' })
        const n = res.ok ? (await res.json()).due : 0
        if (!stop) count(Number.isSafeInteger(n) ? n : 0)
      } catch {
        if (!stop) count(0)
      } finally {
        loading = false
      }
    }
    void update()
    const timer = window.setInterval(update, 30000)
    window.addEventListener(invalidate, update)
    document.addEventListener('visibilitychange', update)
    return () => {
      stop = true
      clearInterval(timer)
      window.removeEventListener(invalidate, update)
      document.removeEventListener('visibilitychange', update)
    }
  }, [])
  return (
    <>
      <button type="button" className="ar-launch" onClick={() => set(true)} aria-label={t}>
        <BookOpen size={16} />
        {t}
        {due > 0 && <b title={props.fr ? 'À publier' : 'Due now'}>{due}</b>}
      </button>
      {open && <Board {...props} close={() => set(false)} />}
    </>
  )
}

type Kind = 'article'|'book'
type Pick = {row?:string; template?:number}
export function WritingGallery({kind,defaultLocale,...props}:Props & {kind:Kind;defaultLocale?:'en'|'fr'}) {
  const {fr}=props
  const {can}=usePolicy()
  const book=kind==='book'
  const [pick,open]=useState<Pick>()
  const [rows,list]=useState<ArticleRow[]>([])
  const [failure,fail]=useState(false)
  const [query,find]=useState('')
  const t=(en:string,f:string)=>fr?f:en
  const title=book?t('New book','Nouveau livre'):t('New article','Nouvel article')
  const [locale,language]=useState(defaultLocale??(fr?'fr':'en'))
  useEffect(()=>{
    if(pick)return
    let live=true
    fail(false)
    void studioFetch(endpoint,{cache:'no-store'}).then(async r=>{
      if(!r.ok)throw Error()
      const docs:ArticleRow[]=await r.json()
      if(live)list(docs.filter(doc=>(doc.kind||'article')===kind))
    }).catch(()=>{if(live)fail(true)})
    return ()=>{live=false}
  },[pick,kind])
  const fronts=useMemo(()=>book?bookStarters.map(entry=>{
    const a=entry.make(newArticle('UTC',locale,'book'),locale==='fr')
    return a.layout?.cover?'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(
      bookCoverSVG(a.layout.cover,a.title,a.layout.author,a.layout.paper,'front')):''
  }):[],[book,locale])
  const starters=book?[t('Field guide','Guide pratique'), t('Collected essays','Recueil d’essais'),...bookStarters.map(s=>s.name[fr?1:0])]:
    [t('Feature story','Reportage'),t('How-to article','Tutoriel')]
  const filtered=rows.filter(r=>r.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()))
  return <section className="ss-writing">
    {(can('articles.write')||can('jobs.write'))&&<>
      <div className="wr-title">
        <h2>{t('Start writing','Commencer à écrire')}</h2>
        <select aria-label={t('Writing language','Langue de rédaction')} value={locale} onChange={e=>language(e.target.value as 'en'|'fr')}>
          <option value="en">English</option><option value="fr">Français</option>
        </select>
      </div>
      <div className="wr-templates" data-books={book}>
        {[title,...starters].map((name,i)=><button type="button" key={i} onClick={()=>open({template:i})}>
          <div className="wr-cover" data-art={!!fronts[i-3]} data-look={i} data-book={book} aria-hidden="true">
            {fronts[i-3]?<img alt="" src={fronts[i-3]}/>:i===0?<Plus/>:<><small>{book?t('CHAPTER 01','CHAPITRE 01'):t('JOURNAL','JOURNAL')}</small>
            <b>{name}</b><i/><i/></>}
          </div>
          <strong>{name}<ChevronRight size={16}/></strong>
        </button>)}
      </div>
    </>}
    <div className="wr-title">
      <h2>{book?t('Your books','Vos livres'):t('Your articles','Vos articles')}</h2>
      <input type="search" placeholder={t('Search titles','Rechercher un titre')} aria-label={t('Search titles','Rechercher un titre')}
        value={query} onChange={e=>find(e.target.value)} />
      <button className="sb" onClick={()=>open({})}>{t('Browse & import','Parcourir et importer')}</button>
    </div>
    {failure?<p role="alert">{t('Unable to open this workspace.','Impossible d’ouvrir cet espace.')}</p>:
      !filtered.length?<p>{query?t('No matching titles.','Aucun résultat.'):t('Saved drafts appear here.','Vos brouillons apparaîtront ici.')}</p>:
      filtered.map(row=><button type="button" className="wr-entry" key={row.id} onClick={()=>open({row:row.id})}>
        {book?<BookOpen/>:<FileText/>}<strong>{row.title||t('Untitled','Sans titre')}</strong>
        <small>{row.locale?.toUpperCase()} · r{row.revision}</small>
        <time>{new Date(row.updated).toLocaleDateString(fr?'fr-FR':'en-GB')}</time><ChevronRight/>
      </button>)}
    {pick&&<Board {...props} kind={kind} initial={pick} locale={locale} close={()=>open(undefined)}/>}
  </section>
}

function Board({ close, fr, workspace, zone, kind='article', initial, locale }: Props & {
  close: () => void; kind?:Kind; initial?:Pick; locale?:'en'|'fr'
}) {
  const t = (en: string, f: string) => (fr ? f : en)
  const { can, enabled } = usePolicy()
  const book=kind==='book'
  const [outline,setOutline]=useState<HTMLDivElement|null>(null)
  const [inspector,setInspector]=useState<HTMLDivElement|null>(null)
  const make=(template=0)=>{
    const draft=newArticle(localZone(zone),locale??(fr?'fr':'en'),kind)
    const french=draft.locale==='fr'
    const text=(k:Block['kind'],en='',f='')=>({...makeBlock(k),text:french?f:en})
    if(book&&template>=3&&bookStarters[template-3])return bookStarters[template-3].make(draft,french)
    if(template===1)draft.blocks=book?
      [text('h2','Getting started','Pour commencer'),text('paragraph'),text('callout'),text('pagebreak'),
       text('h2','In practice','En pratique'),text('ordered')]:
      [text('paragraph'),text('quote'),text('h2','A closer look','De plus près'),text('paragraph')]
    if(template===2)draft.blocks=book?
      [text('h2','Introduction','Introduction'),text('paragraph'),text('pagebreak'),text('h2','First essay','Premier essai'),text('quote'),text('paragraph')]:
      [text('paragraph'),text('h2','What you need','Matériel'),text('list'),text('h2','Method','Méthode'),text('ordered')]
    return draft
  }
  const write = can('articles.write') || can('jobs.write')
  const fileInput = useRef<HTMLInputElement>(null)
  const future = enabled('publish.schedule')
  const scheduling = features.planner && can('jobs.write') && enabled('publish.manual')
  const dialog = useRef<HTMLDialogElement>(null)
  const surface = useRef<HTMLDivElement>(null)
  const [now, clock] = useState(Date.now())
  const [rows, setRows] = useState<ArticleRow[]>([])
  const [filter, find] = useState('')
  const [current, setCurrent] = useState<Article>()
  const [changed, dirty] = useState(false)
  const [stage, mode] = useState<Stage>('write')
  const [panel, setPanel] = useState<'properties' | 'outline' | ''>('')
  const panelButtons = useRef<HTMLDivElement>(null)
  const savedScroll = useRef(0)
  function switchPanel(next: typeof panel, returnFocus = false) {
    if (!panel) savedScroll.current = surface.current?.scrollTop ?? 0
    setPanel(next)
    requestAnimationFrame(() => {
      surface.current?.scrollTo(0, next ? 0 : savedScroll.current)
      if (returnFocus) panelButtons.current?.querySelector<HTMLElement>('[data-control="'+panel+'"]')?.focus()
    })
  }
  useEffect(() => {
    const wide = matchMedia('(min-width:1101px)')
    const clear = () => setPanel('')
    wide.addEventListener('change', clear)
    return () => wide.removeEventListener('change', clear)
  }, [])
  const [busy, setBusy] = useState(true)
  const [message, say] = useState('')
  const [error, warn] = useState('')
  const [discard, ask] = useState<'close' | 'list' | 'delete' | 'cancel' | 'reopen' | ''>('')
  const [by, sign] = useState('')
  const [receipt, link] = useState('')
  const [verified, verify] = useState(false)
  const [wall, local] = useState('')
  const [fold, repeat] = useState<'' | 'earlier' | 'later'>('')
  const [ready, loaded] = useState(false)
  const [conflict, stale] = useState(false)
  const lock = useRef(false)
  const a = current
  const writing = a?.status === 'draft' && write && stage !== 'preview'
  const coverMode = writing && book && stage==='cover'
  const designed = book && !!a && (!!a.layout||a.blocks.some(b=>b.print))
  const list = rows
    .filter((r) =>
      (r.title + ' ' + r.site + ' ' + r.excerpt)
        .toLocaleLowerCase()
        .includes(filter.trim().toLocaleLowerCase()),
    )
    .sort(
      (x, y) =>
        Number(isDue(y, now)) - Number(isDue(x, now)) ||
        Number(y.status === 'queued') - Number(x.status === 'queued') ||
        (x.status === 'queued' && y.status === 'queued'
          ? Date.parse(x.scheduledAt) - Date.parse(y.scheduledAt)
          : 0),
    )
  const status = (r: ArticleRow) =>
    isDue(r, now)
      ? t('Due now', 'À publier')
      : {
          draft: t('Draft', 'Brouillon'),
          awaiting: t('In review', 'À valider'),
          queued: t('Reminder set', 'Rappel prévu'),
          confirmed: t('Marked published', 'Publication déclarée'),
          cancelled: t('Cancelled', 'Annulé'),
        }[r.status]
  const cms = (key: Article['cms']) => (key === 'manual' ? t('Other CMS', 'Autre CMS') : cmsNames[key])
  const jump = () => {
    surface.current?.scrollTo(0, 0)
  }
  const reset = () => {
    warn('')
    say('')
    ask('')
    verify(false)
    sign('')
    link('')
    stale(false)
  }
  function select(next?: Article) {
    setPanel('')
    reset()
    dirty(false)
    setCurrent(next)
    mode(next?.status === 'draft' && write ? 'write' : 'preview')
    const date = next ? originalTime(next) : { wall: '', fold: '' as const }
    local(date.wall)
    repeat(date.fold)
    jump()
  }
  function edit(values: Partial<Article>) {
    if (!a || !writing || busy) return
    setCurrent({ ...a, ...values })
    dirty(true)
    say('')
    warn('')
    ask('')
  }
  const fail = t(
    'Check your workspace access and local storage.',
    'Vérifiez vos droits et le stockage local.',
  )
  async function api<T>(path = '', method = 'GET', body?: unknown): Promise<T> {
    let response: Response
    try {
      response = await studioFetch(endpoint + path, {
        method,
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      })
    } catch (e) {
      if (!(e instanceof TypeError)) throw e
      throw Error(
        t(
          'Studio could not confirm the result. Keep this window open and check your connection before retrying.',
          'Résultat non confirmé. Gardez cette fenêtre ouverte et vérifiez la connexion avant de réessayer.',
        ),
      )
    }
    const data = await response.json().catch(() => null)
    if (!response.ok || !data) {
      const codes: Record<string, string> = {
        invalid: t(
          'Check text lengths. Keep the article below 4 MiB.',
          'Vérifiez le texte. Limitez l’article à 4 Mio.',
        ),
        site: t(
          'Enter the public HTTPS site address without a login or query.',
          'Saisissez une adresse HTTPS publique sans identifiants ni paramètres.',
        ),
        content: t(
          'Check the headline, blocks, excerpt and slug.',
          'Vérifiez le titre, les blocs, l’extrait et l’identifiant.',
        ),
        schedule: t(
          'Check the date, local time and time zone.',
          'Vérifiez la date, l’heure et le fuseau horaire.',
        ),
        approval: t('Enter the approver’s name.', 'Saisissez le nom de la personne qui valide.'),
        access: t(
          'Check access, plan and queue capacity.',
          'Vérifiez les droits, la formule et la capacité de la file.',
        ),
        receipt: t(
          'Use an HTTPS link on the same site, or leave it empty.',
          'Utilisez une URL HTTPS du même site ou laissez le champ vide.',
        ),
        conflict: t(
          'A newer version exists. Save your edits as a separate draft or return to the list.',
          'Une version plus récente existe. Conservez vos modifications dans un autre brouillon ou revenez à la liste.',
        ),
        missing: t('The article is no longer available.', 'Cet article n’est plus disponible.'),
      }
      if (data?.code === 'conflict' || data?.code === 'missing') stale(true)
      throw new Error(codes[data?.code] || fail)
    }
    return data as T
  }
  async function run(fn: () => Promise<void>) {
    if (lock.current) return
    lock.current = true
    setBusy(true)
    say('')
    warn('')
    ask('')
    try {
      await fn()
    } catch (e) {
      warn(e instanceof Error ? e.message : fail)
    } finally {
      lock.current = false
      setBusy(false)
    }
  }
  async function refresh(first = false) {
    const data = await api<ArticleRow[]>()
    if (!Array.isArray(data)) throw Error(fail)
    const available=data.filter(r=>(r.kind||'article')===kind)
    setRows(available)
    loaded(true)
    if(first&&initial?.row) {
      const row=available.find(r=>r.id===initial.row)
      if(!row)throw Error(fail)
      select(await api<Article>('/'+row.id))
    } else if (first && write && (initial?.template!==undefined || (!initial && !available.length))) select(make(initial?.template))
  }
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    void run(() => refresh(true))
    const interval = window.setInterval(() => clock(Date.now()), 10000)
    const visible = () => clock(Date.now())
    document.addEventListener('visibilitychange', visible)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', visible)
      el.close()
    }
  }, [])
  useEffect(() => {
    if (!changed) return
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', guard)
    return () => window.removeEventListener('beforeunload', guard)
  }, [changed])
  function leave(where: 'close' | 'list', force = false) {
    if (busy) return
    if (changed && !force) {
      ask(where)
      return
    }
    if (where === 'close') close()
    else {
      select()
      find('')
      void run(() => refresh())
    }
  }
  function remember(saved: Article) {
    const { blocks, ...row } = saved
    setRows((old) => [row, ...old.filter((r) => r.id !== row.id)])
    window.dispatchEvent(new Event(invalidate))
  }
  const target = a && wall ? resolveTime(wall, a.zone, fold) : null
  const ambiguous = !!a && !!wall && resolveTime(wall, a.zone, '').error === 'fold'
  function toSave(d: Article) {
    if (!changed && d.revision) return d
    if (target?.error === 'fold')
      throw Error(
        t(
          'Select which occurrence of the repeated hour to use.',
          'Choisissez le passage à utiliser pour cette heure répétée.',
        ),
      )
    if (target?.error)
      throw Error(
        t(
          'This time does not exist in the selected zone.',
          'Cette heure n’existe pas dans le fuseau choisi.',
        ),
      )
    return {
      ...d,
      site: d.site.trim(),
      slug: d.slug.trim(),
      scheduledAt: target?.rows[0]?.at.toISOString() || '',
    }
  }
  async function persist(d: Article) {
    if (new Blob([JSON.stringify(d)]).size > 4194304)
      throw Error(t('This article exceeds 4 MiB. Remove a photo or use a public link.', 'Cet article dépasse 4 Mio. Retirez une photo ou utilisez un lien public.'))
    const saved = await api<Article>('/' + d.id, 'PUT', d)
    remember(saved)
    setCurrent(saved)
    dirty(false)
    stale(false)
    return saved
  }
  function save(asCopy = false) {
    if (!a || !write) return
    void run(async () => {
      const data = toSave(a)
      if (asCopy) {
        const copy = await persist({
          ...data,
          id: id(),
          revision: 0,
          by: '',
          receipt: '',
          status: 'draft',
          updated: '',
          title: (data.title + ' ' + t('(copy)', '(copie)')).slice(0, 300),
        })
        if((copy.kind||'article')!==kind)throw Error()
        select(copy)
      } else await persist(data)
      say(t('Draft saved on this installation.', 'Brouillon enregistré sur cet appareil.'))
    })
  }
  function act(kind: Act) {
    if (!a) return
    void run(async () => {
      let item = a
      if (kind === 'delete') {
        await api('/' + item.id + '?revision=' + item.revision, 'DELETE')
        select()
        setRows((old) => old.filter((r) => r.id !== item.id))
        say(t('Draft removed.', 'Brouillon supprimé.'))
        return
      }
      if (kind === 'submit') {
        const data = toSave(a)
        if (!data.title.trim()) throw Error(t('Add a headline first.', 'Ajoutez un titre.'))
        if (data.cms === 'ghost' && Array.from(data.excerpt).length > 300)
          throw Error(
            t('Shorten the Ghost excerpt to 300 characters.', 'Limitez l’extrait Ghost à 300 caractères.'),
          )
        if (data.slug && !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(data.slug))
          throw Error(
            t(
              'Use lowercase letters, numbers and single hyphens in the slug.',
              'Utilisez des minuscules, des chiffres et des traits d’union simples.',
            ),
          )
        if (!future && Date.parse(data.scheduledAt) > Date.now())
          throw Error(
            t(
              'Choose Now. Future dates are disabled for this plan.',
              'Choisissez Maintenant. Les dates futures sont désactivées pour cette formule.',
            ),
          )
        const issue = articleIssue(data.blocks, fr)
        if (issue) throw Error(issue)
        if (!articleSite(data.site))
          throw Error(
            t(
              'Add an HTTPS website address without parameters.',
              'Ajoutez une adresse HTTPS sans paramètres.',
            ),
          )
        if (!data.scheduledAt)
          throw Error(
            t('Choose a publication date or select Now.', 'Choisissez la date ou sélectionnez Maintenant.'),
          )
        if (changed || !data.revision) item = await persist(data)
      }
      const saved = await api<Article>('/' + item.id + '/' + kind, 'POST', {
        revision: item.revision,
        ...(kind === 'approve' ? { by: by.trim() } : kind === 'confirm' ? { receipt: receipt.trim() } : {}),
      })
      remember(saved)
      select(saved)
      clock(Date.now())
      say(
        kind === 'approve'
          ? t(
              'Reminder scheduled. Studio has sent nothing to the site.',
              'Rappel programmé. Aucun envoi au site.',
            )
          : t('Article updated.', 'Article mis à jour.'),
      )
    })
  }
  function importDraft(file?: File) {
    if (!file || !write) return
    void run(async () => {
      try {
        if (!file.size || file.size > 4194304) throw Error()
        const copy = readArticleFile(await file.text())
        if((copy.kind||'article')!==kind)throw Error()
        select(copy)
        dirty(true)
        say(
          book ? t('New unsaved book. Save to keep this copy.', 'Nouveau livre. Enregistrez-le pour conserver cette copie.') : t(
            'New unsaved copy. Check the destination and time before submitting again.',
            'Copie non enregistrée. Vérifiez la destination et la date avant toute validation.',
          ),
        )
      } catch {
        throw Error(
          book ? t(
            'Choose article.json from a Studio book ZIP, up to 4 MiB.',
            'Choisissez article.json dans une archive de livre Studio, 4 Mio maximum.',
          ) : t(
            'Choose article.json from a Studio article ZIP, up to 4 MiB.',
            'Choisissez le fichier article.json d’une archive Studio, 4 Mio maximum.',
          ),
        )
      }
    })
  }
  function setWall(value: string) {
    local(value)
    repeat('')
    edit({})
  }
  const draft = a?.status === 'draft'
  const due = a && isDue(a, now)
  const progress = !!a && a.status === 'queued'
  const confirmAction = discard === 'delete' || discard === 'cancel' || discard === 'reopen'
  const words =
    a?.blocks
      .map((b) => b.text)
      .join(' ')
      .match(/\S+/gu)?.length || 0
  const cover = a?.blocks.find(b => b.kind === 'image' && b.featured)
  const zoneNames = zones(a?.zone || zone)
  const summary = a && displayTime(a, fr)
  const at = t('Publication time', 'Heure de publication')

  return createPortal(
    <dialog
      ref={dialog}
      className="studio-articles ss"
      lang={fr ? 'fr' : 'en'}
      aria-labelledby="article-heading"
      onCancel={(e) => {
        e.preventDefault()
        if (discard) ask('')
        else if (panel) switchPanel('',true)
        else leave('close')
      }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault()
          if (!busy && !discard && draft && write && changed) save()
        }
      }}
    >
      <div className="ar-window">
        <header className="ar-top">
          {a ? (
            <button
              aria-label={book?t('All books','Tous les livres'):t('All articles', 'Tous les articles')}
              disabled={busy}
              onClick={() => leave('list')}
            >
              <ArrowLeft size={18} />
            </button>
          ) : (
            <i>
              <BookOpen size={20} />
            </i>
          )}
          <div>
            <small>{workspace}</small>
            <h2 id="article-heading">
              {book ? (a ? (a.revision?t('Book','Livre'):t('New book','Nouveau livre')) : t('Books','Livres')) : a ? (a.revision ? 'Article' : t('New article', 'Nouvel article')) : 'Articles'}
            </h2>
          </div>
          {a && (
            <span className="ar-badge" data-phase={due ? 'due' : a.status}>
              {changed ? t('Unsaved', 'À enregistrer') : status(a)}
            </span>
          )}
          <div className="ar-spacer" />
          {write && !a && (
            <button
              className="ar-primary"
              disabled={busy || !ready}
              onClick={() => select(make())}
            >
              <Plus size={16} />
              {book?t('New book','Nouveau livre'):t('New article', 'Nouvel article')}
            </button>
          )}
          {a && draft && write && (
            <button className="ar-save" disabled={busy || (!changed && !!a.revision)} onClick={() => save()}>
              <Save size={16} />
              {t('Save draft', 'Enregistrer')}
            </button>
          )}
          <button
            aria-label={book?t('Close books','Fermer les livres'):t('Close articles', 'Fermer les articles')}
            disabled={busy}
            onClick={() => leave('close')}
          >
            <X size={18} />
          </button>
        </header>
        {discard ? (
          <div className="ar-message ar-alert" role="alert">
            <span>
              {discard === 'delete'
                ? t('Remove this local draft permanently?', 'Supprimer ce brouillon local définitivement ?')
                : discard === 'cancel'
                  ? t(
                      'Cancel this reminder and clear approval?',
                      'Annuler le rappel et retirer la validation ?',
                    )
                  : discard === 'reopen'
                    ? t(
                        'Return to draft and clear any approval or reminder?',
                        'Repasser en brouillon et retirer toute validation ou rappel ?',
                      )
                    : t('Discard unsaved changes?', 'Abandonner les modifications ?')}
            </span>
            <button autoFocus onClick={() => ask('')}>{t('Keep working', 'Continuer')}</button>
            {confirmAction ? (
              <button onClick={() => act(discard as Act)}>{t('Confirm', 'Confirmer')}</button>
            ) : (
              <button onClick={() => leave(discard as 'list' | 'close', true)}>
                {t('Discard', 'Abandonner')}
              </button>
            )}
          </div>
        ) : error || message ? (
          <div className={'ar-message' + (error ? ' ar-alert' : '')} role={error ? 'alert' : 'status'}>
            <span>{error || message}</span>
            {conflict && write && a && (
              <button disabled={busy} onClick={() => save(true)}>
                {t('Save a separate copy', 'Enregistrer une copie')}
              </button>
            )}
            {!ready && (
              <button disabled={busy} onClick={() => void run(() => refresh(true))}>
                {t('Retry', 'Réessayer')}
              </button>
            )}
            <button
              aria-label={t('Dismiss', 'Fermer le message')}
              onClick={() => {
                say('')
                warn('')
              }}
            >
              <X size={14} />
            </button>
          </div>
        ) : null}
        {writing && <div className="wr-mobile" ref={panelButtons} inert={busy || !!discard}>
          <button type="button" data-control="properties" aria-controls="wr-properties" aria-expanded={panel==='properties'}
            onClick={()=>switchPanel(panel==='properties' ? '' : 'properties')}>
            <Settings2 size={16}/>{t('Properties','Propriétés')}
          </button>
          {!coverMode&&<button type="button" data-control="outline" aria-controls="wr-tree" aria-expanded={panel==='outline'}
            onClick={()=>switchPanel(panel==='outline' ? '' : 'outline')}>
            <ListTree size={16}/>{book?t('Chapters','Chapitres'):t('Outline','Plan')}
          </button>}
          {panel && <button type="button" onClick={()=>switchPanel('',true)}>{t('Done','OK')}</button>}
        </div>}
        <div className="ar-scroll" ref={surface} aria-busy={busy} inert={busy || !!discard}>
          {!a ? (
            <div className="ar-list">
              <div className="ar-intro">
                <div>
                  <h3>{book?t('Books','Livres'):features.planner ? t('Publication schedule', 'Calendrier des publications') : t('My articles', 'Mes articles')}</h3>
                  <p>
                    {book||!features.planner ? t('Write, preview and export a reading copy.', 'Rédigez, prévisualisez et exportez un exemplaire.') : t(
                      'Local reminders for this workspace. Publish manually in your CMS.',
                      'Rappels locaux de cet espace. Publiez manuellement dans votre CMS.',
                    )}
                  </p>
                </div>
                <input
                  type="search"
                  aria-label={book ? t('Search books', 'Rechercher un livre') : t('Search articles', 'Rechercher un article')}
                  placeholder={book ? t('Search titles', 'Rechercher un titre') : t('Search titles or sites', 'Titre ou site')}
                  value={filter}
                  onChange={(e) => find(e.target.value)}
                />
              </div>
              {write && (
                <div className="ar-import">
                  <input
                    ref={fileInput}
                    hidden
                    type="file"
                    aria-label={book ? t('Book file', 'Fichier du livre') : t('Article file', 'Fichier de l’article')}
                    accept=".json,application/json"
                    onChange={(e) => {
                      importDraft(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                  <button type="button" className="sb" onClick={() => fileInput.current?.click()}>
                    {t('Import a draft', 'Importer un brouillon')}
                  </button>
                  <span>
                    {book ? t(
                      'Choose article.json from a Studio book ZIP to edit a separate copy.',
                      'Choisissez article.json dans une archive de livre Studio pour modifier une copie.',
                    ) : t(
                      'Choose article.json from a Studio ZIP. Imported copies need fresh approval.',
                      'Choisissez article.json dans une archive Studio. Nouvelle validation requise.',
                    )}
                  </span>
                </div>
              )}
              {!list.length && (
                <p className="ar-none">
                  {busy
                    ? t('Opening…', 'Ouverture…')
                    : filter
                      ? book ? t('No matching books.', 'Aucun résultat.') : t('No matching articles.', 'Aucun résultat.')
                      : book?t('No books in this workspace yet.','Aucun livre dans cet espace.'):t('No articles in this workspace yet.', 'Aucun article dans cet espace.')}
                </p>
              )}
              {list.map((r) => (
                <button
                  key={r.id}
                  className="ar-row"
                  onClick={() => void run(async () => select(await api<Article>('/' + r.id)))}
                >
                  <i>
                    {book ? <BookOpen size={20} /> : <FileText size={20} />}
                  </i>
                  <span>
                    <strong>{r.title || (book ? t('Untitled book', 'Livre sans titre') : t('Untitled article', 'Article sans titre'))}</strong>
                    <small>
                      {book?t('Book','Livre'):cms(r.cms)+' · '+(r.site || t('Choose a site', 'Choisir un site'))}
                    </small>
                  </span>
                  <span className="ar-when">
                    {book ? r.locale?.toUpperCase() : displayTime(r, fr)}
                    <small>{book ? 'r' + r.revision : r.scheduledAt ? r.zone : t('No date', 'Sans date')}</small>
                  </span>
                  <span className="ar-badge" data-phase={isDue(r, now) ? 'due' : r.status}>
                    {status(r)}
                  </span>
                  <ChevronRight size={18} />
                </button>
              ))}
            </div>
          ) : (
            <div className="ar-columns pe-work" data-writing={writing} data-cover={coverMode} data-kind={kind} data-panel={panel}>
              <Grip side="inspector" fr={fr}/>
              <div className="ar-story" data-preview={!writing}
                onFocusCapture={e=>{if(panel && e.currentTarget.contains(e.target))setPanel('')}}>
                <div className="ar-tools">
                  {draft && write ? (
                    <div>
                      <button aria-pressed={writing&&!coverMode} onClick={() => mode('write')}>
                        <PenLine size={15} />
                        {t('Write', 'Rédiger')}
                      </button>
                      {book&&<button aria-pressed={coverMode} onClick={()=>{setPanel('');mode('cover')}}>
                        <BookOpen size={15}/>{t('Cover','Couverture')}
                      </button>}
                      <button aria-pressed={!writing} onClick={() => {setPanel(''); mode('preview')}}>
                        <Eye size={16} />
                        {t('Preview', 'Aperçu')}
                      </button>
                    </div>
                  ) : (
                    <strong>{book ? t('Book preview', 'Aperçu du livre') : t('Article preview', 'Aperçu de l’article')}</strong>
                  )}
                  <span>
                    {words} {t(words === 1 ? 'word' : 'words', words === 1 ? 'mot' : 'mots')}
                    {' · '+Math.max(1,Math.ceil(words/220))+' min'}
                    {a.revision > 0 ? ' · r' + a.revision : ''}
                  </span>
                </div>
                {coverMode?<BookCoverEditor value={a.layout?.cover} title={a.title} author={a.layout?.author||''}
                  paper={a.layout?.paper} fr={fr} onChange={image=>edit({layout:{...(a.layout||defaultLayout),cover:image}})}/>:
                !writing&&designed?<BookPreview a={a} fr={fr}/>:
                <ArticleBody layout={a.layout} book={book} locale={a.locale} outline={outline} inspector={inspector}
                  fr={fr}
                  key={a.id}
                  readOnly={!writing}
                  blocks={a.blocks}
                  onChange={(blocks) => edit({ blocks })}
                >
                {writing ? (
                  <>
                    <label className="ar-headline">
                      <span>{t('Headline', 'Titre')}</span>
                      <textarea
                        rows={1}
                        value={a.title}
                        placeholder={book?t('Book title','Titre du livre'):t('Write your headline', 'Titre de votre article')}
                        maxLength={300}
                        onChange={(e) => edit({ title: e.target.value.replace(/[\r\n]/g, ' ') })}
                      />
                    </label>
                    <label className="ar-excerpt">
                      {t('Excerpt', 'Extrait')}
                      <textarea
                        rows={1}
                        maxLength={1000}
                        value={a.excerpt}
                        onChange={(e) => edit({ excerpt: e.target.value })}
                        placeholder={book?t('A short description of your book','Une présentation du livre'):t(
                          'A short introduction for the article listing',
                          'Une introduction pour la liste des articles',
                        )}
                      />
                    </label>

                  </>
                ) : (
                  <>
                    <h1>{a.title || (book ? t('Untitled book', 'Livre sans titre') : t('Untitled article', 'Article sans titre'))}</h1>
                    {a.excerpt && <p className="ar-lead">{a.excerpt}</p>}
                  </>
                )}
                </ArticleBody>}
              </div>
              <aside id="wr-properties" aria-label={t('Properties','Propriétés')}>
                <section className="wr-document">
                  <h3>{t('Properties','Propriétés')}</h3>
                  <label>{t('Language','Langue')}
                    <select aria-label="Article language" disabled={!writing} value={a.locale||(fr?'fr':'en')}
                      onChange={e=>edit({locale:e.target.value as 'fr'|'en'})}>
                      <option value="en">English</option><option value="fr">Français</option>
                    </select>
                  </label>
                  <div ref={setInspector}/>
                </section>
                {book&&writing&&<BookProperties value={a.layout} fr={fr} onChange={layout=>edit({layout})}/>}
                {book&&a.layout?.cover?<section className="bk-cover-card">
                  <h3>{t('Book cover','Couverture')}</h3>
                  <img alt={t('Front cover','Première de couverture')} src={'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(
                    bookCoverSVG(a.layout.cover,a.title,a.layout.author,a.layout.paper,'front'))}/>
                </section>:<section className="ar-feature">
                  <h3><ImageIcon size={17}/>{book?t('Book cover','Couverture'):t('Sharing preview','Aperçu du partage')}</h3>
                  <div className="ar-share">
                    {cover?.src ? <img alt={cover.alt || ''} src={cover.src}/> :
                      <div><ImageIcon size={24}/>{cover?.alt || t('No featured image','Aucune image à la une')}</div>}
                    <div>
                      <small>{book?t('Book','Livre'):articleSite(a.site)?new URL(a.site).hostname:cms(a.cms)}</small>
                      <strong>{a.title || (book ? t('Book title', 'Titre du livre') : t('Article title','Titre de l’article'))}</strong>
                      {a.excerpt && <p>{a.excerpt}</p>}
                    </div>
                  </div>
                  {writing && <label>
                    {t('Featured image','Image à la une')}
                    <select value={cover?.id || ''} onChange={e=>edit({blocks:a.blocks.map(b=>b.kind==='image'?{...b,featured:b.id===e.target.value}:b)})}>
                      <option value="">{t('None','Aucune')}</option>
                      {a.blocks.map((b,i)=>b.kind==='image'&&<option key={b.id} value={b.id}>{b.alt || 'Image '+(i+1)}</option>)}
                    </select>
                  </label>}
                  {cover && !book && <small>{t('Preview only. Confirm the featured image in your CMS.','Vérifiez aussi l’image à la une dans votre CMS.')}</small>}
                  {cover && book && <small>{t('Cover preview only. Printed photos stay in their original positions.', 'Aperçu de la couverture. Les photos imprimées conservent leur emplacement dans le texte.')}</small>}
                </section>}
                {!book && <section>
                  <h3>
                    <Globe2 size={17} />
                    {'Destination'}
                  </h3>
                  {writing ? (
                    <>
                      <label>
                        {t('Website platform', 'Plateforme')}
                        <select
                          aria-label={t('Website platform', 'Plateforme')}
                          value={a.cms}
                          onChange={(e) => edit({ cms: e.target.value as Article['cms'] })}
                        >
                          {(['wordpress', 'ghost', 'manual'] as const).map((key) => (
                            <option key={key} value={key}>
                              {cms(key)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        {t('Site address', 'Adresse du site')}
                        <input
                          type="url"
                          placeholder="https://example.org"
                          autoComplete="off"
                          list="ar-sites"
                          maxLength={2048}
                          value={a.site}
                          onChange={(e) => edit({ site: e.target.value })}
                        />
                      </label>
                      <datalist id="ar-sites">
                        {Array.from(
                          new Set(
                            rows.filter((r) => r.cms === a.cms && articleSite(r.site)).map((r) => r.site),
                          ),
                        ).map((site) => (
                          <option value={site} key={site} />
                        ))}
                      </datalist>
                      <label>
                        {t('URL slug (optional)', 'Identifiant (facultatif)')}
                        <input
                          type="text"
                          value={a.slug}
                          placeholder="studio-news"
                          maxLength={180}
                          onChange={(e) => edit({ slug: e.target.value })}
                        />
                      </label>
                    </>
                  ) : (
                    <>
                      <strong>{cms(a.cms)}</strong>
                      <span>{a.site || '—'}</span>
                      {a.slug && <small>{a.slug}</small>}
                    </>
                  )}
                  <p>
                    {t(
                      'Manual publishing only. Studio will not contact the website.',
                      'Publication manuelle uniquement. Studio ne contacte pas le site.',
                    )}
                  </p>
                </section>}
                {!book && features.planner && <section>
                  <h3>
                    <Clock3 size={17} />
                    {t('Schedule', 'Programmer')}
                  </h3>
                  {writing ? (
                    <>
                      <label>
                        {t('Time zone', 'Fuseau horaire')}
                        <select
                          aria-label={t('Time zone', 'Fuseau horaire')}
                          value={a.zone}
                          onChange={(e) => {
                            edit({ zone: e.target.value })
                            repeat('')
                          }}
                        >
                          {zoneNames.map((z) => (
                            <option key={z}>{z}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        {at}
                        <input
                          aria-label={at}
                          type="datetime-local"
                          value={wall}
                          onChange={(e) => setWall(e.target.value)}
                        />
                      </label>
                      <div className="ar-dates">
                        <button
                          onClick={() => {
                            const date = originalTime({ ...a, scheduledAt: new Date().toISOString() })
                            setWall(date.wall)
                            repeat(date.fold)
                          }}
                        >
                          {t('Now', 'Maintenant')}
                        </button>
                        {wall && <button onClick={() => setWall('')}>{t('Clear date', 'Effacer')}</button>}
                        <small>{target?.rows[0]?.offset}</small>
                      </div>
                      {ambiguous && (
                        <label>
                          {t('This hour occurs twice', 'Cette heure se répète')}
                          <select
                            value={fold}
                            onChange={(e) => {
                              repeat(e.target.value as typeof fold)
                              edit({})
                            }}
                          >
                            <option value="">{t('Choose a time', 'Choisir')}</option>
                            <option value="earlier">{t('First occurrence', 'Premier passage')}</option>
                            <option value="later">{t('Second occurrence', 'Second passage')}</option>
                          </select>
                        </label>
                      )}
                      {target?.error === 'gap' && (
                        <p role="alert">
                          {t(
                            'This time is skipped by the clock change.',
                            'Heure inexistante dans ce fuseau.',
                          )}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <strong>
                        {wall
                          ? writing || draft
                            ? wall.replace('T', ' ')
                            : summary
                          : t('No date', 'Sans date')}
                      </strong>
                      <small>{a.zone}</small>
                    </>
                  )}
                  {draft &&
                    write &&
                    (scheduling ? (
                      <button className="ar-primary" onClick={() => act('submit')}>
                        <Check size={16} />
                        {t('Submit for review', 'Soumettre à validation')}
                      </button>
                    ) : (
                      <p>
                        {t(
                          'Reconnect and check your plan for manual scheduling.',
                          'Vérifiez votre formule pour la programmation.',
                        )}
                      </p>
                    ))}
                  {a.status === 'awaiting' &&
                    (can('jobs.approve') ? (
                      <>
                        <label>
                          {t('Approved by', 'Validé par')}
                          <input value={by} maxLength={120} onChange={(e) => sign(e.target.value)} />
                        </label>
                        <label className="ar-check">
                          <input
                            type="checkbox"
                            checked={verified}
                            onChange={(e) => verify(e.target.checked)}
                          />
                          {t(
                            'I checked this version, site and time.',
                            'J’ai vérifié cette version, le site et l’heure.',
                          )}
                        </label>
                        <button
                          className="ar-primary"
                          disabled={!verified || !by.trim()}
                          onClick={() => act('approve')}
                        >
                          {t('Approve reminder', 'Valider le rappel')}
                        </button>
                      </>
                    ) : (
                      <p>
                        {t(
                          'Review stays here. Send the exported article privately to the owner to import and approve a copy.',
                          'La demande reste ici. Transmettez le fichier en privé au propriétaire pour importer et valider une copie.',
                        )}
                      </p>
                    ))}
                  {a.by && (
                    <span>
                      {t('Approved by ', 'Validé par ')}
                      {a.by}
                    </span>
                  )}
                  {progress && (
                    <p>
                      {due
                        ? t(
                            'Due now. Check for an existing post before publishing.',
                            'À publier. Vérifiez si l’article existe déjà.',
                          )
                        : t(
                            'Check this queue when due, or save a calendar reminder below.',
                            'Consultez la liste à la date prévue ou exportez un rappel ci-dessous.',
                          )}
                    </p>
                  )}
                  {due && can('jobs.publish') && (
                    <>
                      <label>
                        {t('Published URL (optional)', 'URL publiée (facultatif)')}
                        <input type="url" value={receipt} onChange={(e) => link(e.target.value)} />
                      </label>
                      <label className="ar-check">
                        <input
                          type="checkbox"
                          checked={verified}
                          onChange={(e) => verify(e.target.checked)}
                        />
                        {t('I published this version on the site.', 'J’ai publié cette version sur le site.')}
                      </label>
                      <button className="ar-primary" disabled={!verified} onClick={() => act('confirm')}>
                        {t('Mark as published', 'Marquer comme publié')}
                      </button>
                    </>
                  )}
                  {a.status === 'confirmed' && (
                    <>
                      <p>
                        {t(
                          'Manually confirmed. No CMS receipt was verified.',
                          'Confirmation manuelle sans vérification du CMS.',
                        )}
                      </p>
                      <span>{a.receipt}</span>
                    </>
                  )}
                  {!draft && can('jobs.write') && a.status !== 'confirmed' && (
                    <button onClick={() => ask('reopen')}>
                      <PenLine size={14} />
                      {t('Return to draft', 'Repasser en brouillon')}
                    </button>
                  )}
                  {can('jobs.cancel') && (a.status === 'awaiting' || progress) && (
                    <button onClick={() => ask('cancel')}>{t('Cancel reminder', 'Annuler le rappel')}</button>
                  )}
                </section>}
                {!writing && (
                  <ArticleTransfer
                    key={a.id + '-' + a.revision}
                    fr={fr}
                    article={a}
                    changed={changed || !a.revision}
                    now={now}
                    canPublish={features.planner && can('jobs.publish')}
                  />
                )}
                {a.revision > 0 && (
                  <section>
                    {write && (
                      <button onClick={() => save(true)}>
                        <Copy size={14} />
                        {t('Duplicate as draft', 'Dupliquer en brouillon')}
                      </button>
                    )}
                    {can('projects.delete') && (draft || a.status === 'cancelled') && (
                      <button className="ar-danger" onClick={() => ask('delete')}>
                        <Trash2 size={14} />
                        {t('Delete draft', 'Supprimer le brouillon')}
                      </button>
                    )}
                  </section>
                )}
              </aside>
              {writing&&!coverMode&&<><Grip side="outline" fr={fr}/><div id="wr-tree" className="wr-outline" ref={setOutline}/></>}
            </div>
          )}
        </div>
      </div>
    </dialog>,
    document.body,
  )
}
