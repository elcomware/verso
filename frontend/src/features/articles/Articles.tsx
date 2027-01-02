import { EditorialDetails } from './EditorialDetails'
import { BookContents } from './BookContents'
import {BookOutput,type BookAction} from "./BookOutput"
import {projectExtension} from '../../ports/nativeFiles'
import {readProject} from '../projects/verso'
import {downloadWriting} from '../workspace/writingActions'
import { InspectorFold, revealSetting } from '../editor/InspectorFold'
import { desktop } from '../../adapters/wails'
import { EditorTheme } from '../workspace/EditorTheme'
import { EditorOutputActions } from '../editor/EditorOutputActions'
import { useHints } from '../editor/OutlineBar'
import { wizardDocument } from './wizardDocument.ts'
import type { WizardDocument } from '../wizard/outputs.ts'
import { writingDraft } from './writingStarters.ts'
import { CaptionSource, DocumentCaption, DocumentPost } from './DocumentPost'
import { type PostCaptions } from '../publishing/copy'
import { BookCoverEditor } from './BookCover.tsx'
import { bookCoverSVG } from './bookCover.ts'
import { defaultLayout } from './bookDesign.ts'
import { BookProperties } from './BookTools'
import { PreviewOutline, ReadingOutline } from './PreviewOutline'
import { content, stack, type Layer } from '../layers/layers'
import { BookPreview, type PreviewActions } from './BookPreview'
import { observeBookSpreadFit } from './bookSpreadFit'
import { Workflow, Ribbon, Group, Command } from '../editor/Workflow'
import { Preview } from '../rendering/Preview'
import { motionFromArticle } from './articleMotion'
import { features } from '../../app/release'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  SpellCheck, ArrowLeft, Share2, Languages, ImagePlus, FilePenLine,
  Film, FileText, FileDown, PanelsTopLeft, LayoutList, Rows3, BookMarked, Type, ChevronsLeft, ChevronsRight,
  BookOpen, Scan,
  ImageIcon,
  ClipboardList,
  ChevronRight,
  Clock3,
  Copy,
  Archive,
  Globe2,
  PenLine,
  ListTree,
  Settings2,
  Plus,
  Save,
  LogOut,
  Trash2,
  X,
} from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { id } from '../projects/model'
import { organisationZone, studioFetch } from '../../adapters/platform'
import { DocumentInspector, DocumentPanel, type InspectorLink } from './DocumentInspector'
import { ArticleBody, type BodyCommands } from './ArticleBody.tsx'
import { Grip } from '../editor/SidePanels'
import { articleIssue, articleLimit, bookLimit, type Block } from './articleText.ts'
import { TranslationReview } from './TranslationReview'
import { EditorialReview } from './EditorialReview'
import { WritingProof } from './WritingProof'
import { WebPreview } from './WebPreview'
import { ArticleTransfer } from './ArticleTransfer'
import {
  originalTime,
  resolveTime,
  cmsNames,
  displayTime,
  articleSite,
  isDue,
  writeArticleCaption,
  type Article,
  type ArticleRow,
  type Act,
} from './articlePlan'
import './articles.css'
import './writing.css'
import './writingWorkspace.css'
import './documentInspector.css'

export type Props = { fr: boolean; workspace: string; zone: string; onMotion?: (doc:import('../projects/model').Project)=>void }
type Stage = 'write' | 'design' | 'video' | 'publish' | 'preview' | 'cover' | 'social'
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

export type Kind = 'article'|'book'
export type Pick = {official?:Article;row?:string; template?:number; wizard?:WizardDocument; pack?:Article}
export function Board({ close, fr, workspace, zone, onMotion, queueOnly, kind='article', initial, locale }: Props & {
  close: () => void; queueOnly?:boolean; kind?:Kind; initial?:Pick; locale?:'en'|'fr'
}) {
  const t = (en: string, f: string) => (fr ? f : en)
  const { can, enabled } = usePolicy()
  const headerHints=useHints()
  const book=kind==='book'
  const [ribbon,setRibbon]=useState<HTMLDivElement|null>(null)
  const [translating,translate]=useState(false)
  const [bookAction,setBookAction]=useState<BookAction>()
  const [webPreview,showWebPreview]=useState(false)
  const [spread,setSpread]=useState(false)
  const [fitSpread,setFitSpread]=useState(false)
  const [canFitSpread,setCanFitSpread]=useState(false)
  const spreadStory=useRef<HTMLDivElement>(null)
  const [resume,setResume]=useState<ReturnType<BodyCommands['snapshot']>>()
  const [flow,setFlow]=useState(false)
  const [showTree,showOutline]=useState(true)
  const [showTools,showInspector]=useState(true)
  const [inspectorTab,showTab]=useState('')
  const [outline,setOutline]=useState<HTMLDivElement|null>(null)
  const body = useRef<BodyCommands>(null)
  const [inspector,setInspector]=useState<HTMLDivElement|null>(null)
  const make=(template=0)=>writingDraft(kind,localZone(zone),locale??(fr?'fr':'en'),template)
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
  // Articles retain plain caption drafts in private editorial metadata.
  // Legacy books retain their independent session-only share previews.
  const previewActions=useRef<PreviewActions>(null)
  const [storyboard,setStoryboard]=useState({index:0,layer:''})
  const [network,setNetwork] = useState<keyof PostCaptions>('linkedin')
  const [bookCaptions,setBookCaptions] = useState<PostCaptions>({})
  const social = stage==='social'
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
  const captions=book?bookCaptions:a?.editorial?.socialCaptions??{}
  const mutable = a?.status === 'draft' && write
  const writing = mutable && (stage==='write'||stage==='design'||stage==='cover')
  const publishing = stage==='publish'||stage==='preview'||social
  const canFilm = !!onMotion && features.video && can('projects.write')
  const trailer=useMemo(()=>stage==='video'&&a&&canFilm ? motionFromArticle(a) : undefined,[a,stage,canFilm])
  const workflow=stage==='cover'?'design':stage==='preview'||stage==='social'?'publish':stage
  const coverMode = writing && book && stage==='cover'
  const indexMode = writing && book && bookAction==='contents'
  const editableSpread=!!a&&book&&writing&&spread&&!flow&&!coverMode&&!indexMode
  useLayoutEffect(()=>{
    const story=spreadStory.current
    if(!editableSpread||!story){setCanFitSpread(false);return}
    return observeBookSpreadFit(story,fitSpread,setCanFitSpread)
  },[editableSpread,fitSpread,a?.id])
  const showList = !a
  const list = useMemo(() => !showList ? [] : rows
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
    ), [showList, rows, filter, now])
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
    setResume(undefined)
    if(next?.id!==current?.id || !next || next.status!=='draft'){
      setFitSpread(false)
      setBookCaptions({})
      setNetwork('linkedin')
    }
    setPanel('')
    reset()
    dirty(false)
    setCurrent(next)
    showTab('')
    mode(next?.status === 'draft' && write ? 'write' : 'publish')
    showInspector(true)
    showOutline(true)
    const date = next ? originalTime(next) : { wall: '', fold: '' as const }
    local(date.wall)
    repeat(date.fold)
    jump()
  }
  function edit(values: Partial<Article>) {
    if (!a || !mutable || busy) return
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
          'Verso could not confirm the result. Keep this window open and check your connection before retrying.',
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
    if (first && initial?.official) {
      const doc=initial.official
      if(!write || queueOnly || doc.kind!==kind || doc.revision || doc.status!=='draft')throw Error(fail)
      select(await persist({...doc,zone:localZone(zone)}))
    } else if (first && initial?.pack) {
      if (!write || queueOnly || initial.pack.kind !== kind) throw Error(fail)
      select({ ...initial.pack, zone: localZone(zone) })
      dirty(true)
    } else if (first && initial?.wizard) {
      const seed = initial.wizard
      if (!write || queueOnly || seed.kind !== kind) throw Error(fail)
      const doc=wizardDocument(seed, localZone(zone))
      // A wizard caption belongs to private editorial metadata, never the
      // CMS excerpt. The book path keeps its legacy temporary preview.
      if(!book)doc.editorial=writeArticleCaption(doc.editorial,seed.network,seed.caption)
      select(doc)
      dirty(true)
      setNetwork(seed.network)
      if(book)setBookCaptions({[seed.network]:seed.caption})
    } else if(first&&initial?.row) {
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
  const activeZone = a?.zone
  const target = useMemo(()=>activeZone && wall ? resolveTime(wall, activeZone, fold) : null,[activeZone,wall,fold])
  const ambiguous = useMemo(()=>!!activeZone && !!wall && resolveTime(wall, activeZone, '').error==='fold',[activeZone,wall])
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
  function toVideo() {
    if(!a || !trailer || !onMotion || !canFilm) return
    void run(async()=>{
      if(mutable && (changed||!a.revision))await persist(toSave(a))
      onMotion(trailer)
    })
  }
  function go(next:Stage) {
    if(busy||discard)return
    setBookAction(undefined)
    showTab('')
    if(book&&writing&&!coverMode&&next!=='write'&&next!=='design')setResume(body.current?.snapshot())
    const returning=book&&resume?.blocks===a?.blocks&&!!resume&&(next==='write'||next==='design')&&(!writing||coverMode)
    mode(next)
    setStoryboard({index:0,layer:''})
    setPanel('')
    if(next!=='write')showInspector(true)
    requestAnimationFrame(()=>{
      jump()
      dialog.current?.querySelector('.ar-story')?.scrollTo(0,0)
      dialog.current?.querySelector('#wr-properties')?.scrollTo(0,0)
      if(returning)body.current?.restoreCaret()
    })
  }
  function closeContents(index?:number) {
    setBookAction(undefined)
    setPanel('')
    requestAnimationFrame(()=>index===undefined?body.current?.restoreCaret():body.current?.jump(index))
  }
  function showInPreview(selector:string, index=0) {
    setPanel('')
    requestAnimationFrame(()=>{
      const target=dialog.current?.querySelectorAll<HTMLElement>('.ar-story '+selector)[index]
      if(!target)return
      target.scrollIntoView({block:'center',inline:'nearest'})
      if(target.tabIndex<0)target.tabIndex=-1
      target.focus({preventScroll:true})
    })
  }
  function toggleInspector(){
    if(matchMedia('(min-width:1101px)').matches){showInspector(!showTools);return}
    if(writing)switchPanel(panel==='properties'?'':'properties')
    else {
      setPanel('')
      requestAnimationFrame(()=>dialog.current?.querySelector('#wr-properties')?.scrollIntoView({block:'start'}))
    }
  }
  function property(selector:string,keyboard=false,tabOnly=false) {
    showTab(selector.split(' ')[0])
    showInspector(true)
    if (matchMedia('(max-width:1100px)').matches && writing)switchPanel('properties')
    requestAnimationFrame(()=>{
      const inspector=dialog.current?.querySelector<HTMLElement>('#wr-properties')
      if(inspector)inspector.scrollTop=0
      if(keyboard){
        inspector?.querySelector<HTMLElement>('[role=tab][aria-selected=true]')?.focus({preventScroll:true})
        return
      }
      // Only direct commands reveal a setting. Tab visits preserve the user's choices.
      const node=dialog.current?.querySelector<HTMLElement>('#wr-properties '+selector)
      if(!node)return
      if(tabOnly){
        node.querySelector<HTMLElement>('.sv-fold>summary')?.focus({preventScroll:true})
        return
      }
      const target=selector.includes(' ')?node:node.querySelector<HTMLElement>('.sv-fold')??node
      revealSetting(target)
      const field=target.querySelector<HTMLElement>('input:not([disabled]):not([type=hidden]):not([hidden]),textarea:not([disabled]),select:not([disabled])')
        ?? target.querySelector<HTMLElement>('button:not([disabled])')
        ?? target.querySelector<HTMLElement>('summary')
      if(!field)target.tabIndex=-1
      const control=field??target
      revealSetting(control)
      control.focus({preventScroll:true})
      control.scrollIntoView({block:'nearest',inline:'nearest'})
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
        window.dispatchEvent(new Event(invalidate))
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
              'Reminder scheduled. Verso has sent nothing to the site.',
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
        const result=await readProject(file,'copy')
        if(result.kind!=='writing')throw Error()
        const copy=result.article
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
        throw Error(t('Choose a valid .verso for this document type.','Choisissez un .verso valide pour ce type de document.'))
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
  // Blocks are immutable. Recount changed paragraphs only, without retaining
  // previous drafts or their images when they leave the undo history.
  const countWords=useMemo(()=>{
    const cache=new WeakMap<Block,number>()
    return (b:Block)=>{
      let count=cache.get(b)
      if(count===undefined){
        count=b.text.match(/\S+/gu)?.length||0
        cache.set(b,count)
      }
      return count
    }
  },[])
  const words=useMemo(()=>a?.blocks.reduce((count,b)=>count+countWords(b),0)||0,[a?.blocks,countWords])
  const cover=useMemo(()=>a?.blocks.find(b=>b.kind==='image' && b.featured),[a?.blocks])
  const zoneNames=useMemo(()=>zones(a?.zone || zone),[a?.zone,zone])
  const summary = a && displayTime(a, fr)
  const sections:InspectorLink[] = []
  const preview:InspectorLink=social?['.wr-social-caption',t('Caption','Légende')]:
      book&&a?.layout?.cover?['.bk-cover-card',t('Cover','Couverture')]:
      ['.ar-feature',book?t('Cover','Couverture'):t('Sharing','Partage')]
  if (a && !trailer) {
    if(indexMode)sections.push(['.wr-document',t('Contents','Sommaire')])
    else if (writing) {
      const block:InspectorLink=['.wr-document',coverMode?t('Cover','Couverture'):t('Content','Contenu')]
      const layout:InspectorLink=['.bk-design',t('Layout','Page')]
      if (book && stage==='design') sections.push(layout,block)
      else {
        sections.push(block)
        if(book) sections.push(layout)
      }
      if (!book&&!coverMode)sections.push(['.wr-details',t('Details','Détails')])
      if (!coverMode) sections.push(preview,['.wr-proof',t('Review','Révision')])
    } else if (publishing) {
      sections.push(preview)
      if(!book) {
        sections.push(['.wr-site',t('Site','Site')])
        if(features.planner) sections.push(['.wr-schedule',t('Time','Date')])
      }
      sections.push(['.ar-transfer',t('Files','Fichiers')])
    }
  }
  const fallback = publishing&&!social ? (book?'.ar-transfer':(!draft&&features.planner?'.wr-schedule':'.wr-site')) : sections[0]?.[0]||''
  const activeTab=sections.some(([selector])=>selector===inspectorTab)?inspectorTab:fallback
  const scene=trailer?.pages[storyboard.index]
  const sceneItem=scene&&stack(scene).find(l=>l.id===storyboard.layer)
  const sceneNames:Record<string,string>={
    label:t('Label','Libellé'),footer:t('Footer','Pied de page'),body:t('Description','Description'),
    title:t('Title','Titre'),photo:'Photo',rule:t('Line','Ligne'),
  }
  const sceneName=(layer:Layer)=>sceneNames[layer.field||layer.id]||layer.name||t('Layer','Calque')
  const at = t('Publication time', 'Heure de publication')

  return createPortal(
    <dialog
      ref={dialog}
      className="studio-articles ss sv-workspace"
      data-stage={stage}
      data-unsaved-draft={changed || busy}
      lang={fr ? 'fr' : 'en'}
      aria-labelledby="article-heading"
      onCancel={(e) => {
        e.preventDefault()
        if (discard) ask('')
        else if (panel) switchPanel('',true)
        else if(indexMode)closeContents()
        else leave('close')
      }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.nativeEvent.isComposing) return
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
          e.preventDefault()
          if (!busy && !discard && draft && write && changed) save()
        }
      }}
    >
      {translating&&a&&mutable&&<TranslationReview key={a.id} article={a} fr={fr} close={()=>translate(false)}
        save={async draft=>{
          if(!write||new Blob([JSON.stringify(draft)]).size>4194304)throw Error()
          remember(await api<Article>('/'+draft.id,'PUT',draft))
        }}/>}
      {bookAction&&bookAction!=='contents'&&book&&a&&<BookOutput key={a.id} a={a} fr={fr} mode={bookAction} close={()=>setBookAction(undefined)}/>}
      {webPreview&&a&&<WebPreview article={a} fr={fr} changed={changed||!a.revision}
        close={()=>showWebPreview(false)} tools={()=>{showWebPreview(false);go('preview')}}/>}
      <div className="ar-window">
        <header className="ar-top" {...headerHints.events}>
          {headerHints.tooltip}
          <button className="wr-product" aria-label={t('Return to workspace','Retour à l’espace de travail')}
            disabled={busy} onClick={()=>leave('close')}>
            <img src="/verso.svg" alt="Verso" width="24" height="24"/>
          </button>
          {a ? (
            <button
              className="wr-back" aria-label={queueOnly?t('Back to planner','Retour au planning'):book?t('All books','Tous les livres'):t('All articles', 'Tous les articles')}
              disabled={busy}
              onClick={() => leave(queueOnly?'close':'list')}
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
          {a&&<strong className="wr-project-title" title={a.title}>{a.title||t('Untitled','Sans titre')}</strong>}
          <div className="ar-spacer wr-drag" />
          {write && !a && !queueOnly && (
            <button
              className="ar-primary"
              disabled={busy || !ready}
              onClick={() => select(make())}
            >
              <Plus size={16} />
              {book?t('New book','Nouveau livre'):t('New article', 'Nouvel article')}
            </button>
          )}
          <span className="wr-header-actions">
            <EditorTheme fr={fr}/>
            {a&&<button type="button" className="wr-portable-save" disabled={busy}
              title={t('Save .verso','Enregistrer .verso')} aria-label={t('Save .verso','Enregistrer .verso')}
              onClick={()=>void run(async()=>{await downloadWriting(a)})}>
              <Archive size={16} aria-hidden/><span>{t('Save .verso','Enregistrer .verso')}</span>
            </button>}
            {a && draft && write && (
              <button className="ar-save" title={t('Save draft', 'Enregistrer')} aria-label={t('Save draft', 'Enregistrer')}
                disabled={busy || (!changed && !!a.revision)} onClick={() => save()}>
                <Save size={16} aria-hidden/>
                <span>{t('Save draft', 'Enregistrer')}</span>
              </button>
            )}
            {a&&<EditorOutputActions fr={fr} disabled={busy||!!discard}
              preview={()=>book?go('preview'):showWebPreview(true)}
              exportDesign={()=>{
                if(!publishing)go('preview')
                property('.ar-transfer')
              }}/>}
            <button type="button"
              aria-label={book?t('Close books','Fermer les livres'):t('Close articles', 'Fermer les articles')}
              title={book?t('Close books','Fermer les livres'):t('Close articles', 'Fermer les articles')}
              disabled={busy} onClick={() => leave('close')}>
              {desktop?<LogOut size={18} aria-hidden/>:<X size={18} />}
            </button>
          </span>
          {desktop&&<span data-native-window-slot className="wr-native-window-slot"/>}
        </header>
        {a&&<div className="wr-chrome" inert={busy||!!discard}>
          {mutable?<Workflow fr={fr} stage={workflow} onChange={go} video={canFilm}/>:
            <div className="wr-review"><BookMarked size={16}/>{book?t('Book preview','Aperçu du livre'):t('Publication review','Suivi de la publication')}</div>}
          <Ribbon fr={fr} name={t('Document tools','Outils du document')}>
            {indexMode&&<Group label={t('Contents','Sommaire')}>
              <Command label={t('Back to book','Retour au livre')} icon={BookOpen} onClick={()=>closeContents()}/>
            </Group>}
            {writing&&!indexMode && <Group label={t('Document','Document')}>
              {book&&<Command access="action.articles.cover" label={t('Cover','Couverture')} icon={BookOpen} active={coverMode} onClick={()=>go(coverMode?'design':'cover')}/>}
              {book&&!coverMode&&<Command label={t("Contents","Sommaire")} icon={ListTree} onClick={()=>{
                setBookAction('contents')
                setPanel('')
                showInspector(true)
                showTab('.wr-document')
                requestAnimationFrame(()=>inspector?.closest('#wr-properties')?.scrollTo(0,0))
              }}/>}
              {!coverMode&&<Command label={t('Review writing','Réviser le texte')} icon={SpellCheck}
                active={activeTab==='.wr-proof'} onMouseDown={e=>e.preventDefault()} onClick={()=>property('.wr-proof')}/>}
              {!coverMode&&<Command label={t('Translation review','Réviser la traduction')} icon={Languages} onClick={()=>translate(true)}/>}
              {book&&!coverMode&&<Command label={t('Spread','Double page')} icon={BookOpen} active={spread&&!flow} onClick={()=>{setSpread(!spread||flow);setFlow(false);setFitSpread(false)}}/>}
              {editableSpread&&<Command label={t('Fit whole spread','Ajuster la double page')} icon={Scan}
                title={fitSpread&&canFitSpread?t('Return to actual size','Revenir à la taille réelle'):t('Fit the actual spread to the viewport','Adapter la double page à la vue')}
                active={fitSpread&&canFitSpread} disabled={!canFitSpread} onMouseDown={e=>e.preventDefault()} onClick={()=>setFitSpread(v=>!v)}/>}
              {!coverMode&&<Command label={flow?t('Pages','Pages'):t('Continuous','En continu')} icon={flow?PanelsTopLeft:Rows3} active={flow} onClick={()=>{setFlow(!flow);setFitSpread(false)}}/>}
            </Group>}
            {stage==='design'&&!indexMode&&<Group label={t('Layout','Disposition')}>
              {book&&<Command access="action.articles.page_setup" label={t('Page setup','Mise en page')} icon={LayoutList} onClick={()=>property('.bk-design')}/>}
              <Command label={t('Selection','Sélection')} icon={Type} onClick={()=>property('.wr-document')}/>
              <Command label={book?t('Cover art','Visuel'):t('Sharing','Partage')} icon={ImageIcon} onClick={()=>property(book&&a.layout?.cover?'.bk-cover-card':'.ar-feature')}/>
            </Group>}
            {writing&&!coverMode&&!indexMode&&<div ref={setRibbon} className="wr-ribbon-holder" />}
            {coverMode&&<Group label={t('Interior','Intérieur')}>
              <Command label={t('Edit pages','Modifier les pages')} icon={PanelsTopLeft} onClick={()=>go('design')}/>
              <Command access="action.articles.page_setup" label={t('Page setup','Mise en page')} icon={LayoutList} onClick={()=>property('.bk-design')}/>
            </Group>}
            {stage==='video'&&<Group label={t('Adaptation','Adaptation')}>
              <Command access="video" label={t('Create video','Créer une vidéo')} icon={Film} onClick={toVideo} disabled={!a.title.trim()&&!a.blocks.some(b=>b.text.trim())}/>
            </Group>}
            {publishing&&<Group label={t('Preview','Aperçu')}>
              <Command label={t('Document','Document')} icon={book?BookOpen:FileText} active={!social} onClick={()=>go('publish')}/>
              <Command access="action.articles.social_preview" label={t('Social preview','Aperçu social')} icon={Share2} active={social} onClick={()=>go('social')}/>
            </Group>}
            {publishing&&<Group label={t('Output','Sortie')}>
              {book&&!social&&<><Command label={t("Print PDF","Imprimer en PDF")} icon={FileDown} onClick={()=>setBookAction("print")}/>
                <Command label={t("Digital book","Livre numérique")} icon={BookOpen} onClick={()=>setBookAction("epub")}/></>}
              {!book&&<Command access="action.articles.website" label={t('Website','Site')} icon={Globe2} onClick={()=>property('.wr-site')}/>}
              {!book&&features.planner&&<Command access="action.articles.schedule" label={t('Schedule','Programmer')} icon={Clock3} onClick={()=>property('.wr-schedule')}/>}
              {mutable&&<Command label={t('Back to writing','Retour à la rédaction')} icon={PenLine} onClick={()=>go('write')}/>}
            </Group>}
            <Group label={t('Workspace','Espace de travail')}>
              <Command label={t('Pages & layers','Pages et calques')} icon={(matchMedia('(max-width:1100px)').matches?panel==='outline':showTree)?ChevronsRight:ChevronsLeft} active={showTree} onClick={()=>{
                if(matchMedia('(max-width:1100px)').matches)switchPanel(panel==='outline'?'':'outline')
                else showOutline(!showTree)
              }}/>
              <Command label={t('Inspector','Inspecteur')} icon={(matchMedia('(max-width:1100px)').matches?panel==='properties':showTools)?ChevronsLeft:ChevronsRight} active={showTools} onClick={toggleInspector}/>
            </Group>
          </Ribbon>
        </div>}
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
        {a && <div className="wr-mobile" ref={panelButtons} inert={busy || !!discard}>
          <button type="button" data-control="properties" aria-controls="wr-properties" aria-expanded={writing?panel==='properties':undefined}
            onClick={toggleInspector}>
            <Settings2 size={16}/>{coverMode?t('Cover tools','Couverture'):t('Properties','Propriétés')}
          </button>
          <button type="button" data-control="outline" aria-controls="wr-tree" aria-expanded={panel==='outline'}
            onClick={()=>switchPanel(panel==='outline' ? '' : 'outline')}>
            <ListTree size={16}/>{coverMode?t('Faces','Faces'):trailer?t('Scenes','Scènes'):social?t('Networks','Réseaux'):book?'Pages':t('Outline','Plan')}
          </button>
          {panel && <button type="button" onClick={()=>switchPanel('',true)}>{t('Done','OK')}</button>}
        </div>}
        <div className="ar-scroll" ref={surface} aria-busy={busy} inert={busy || !!discard}>
          {!a&&queueOnly ? <p className="ar-none">{busy?t('Opening…','Ouverture…'):t('This item is no longer scheduled.','Cet élément ne figure plus au planning.')}</p> : !a ? (
            <div className="ar-list">
              <div className="ar-intro">
                <div>
                  <h3>{book?t('Books','Livres'):t('My articles', 'Mes articles')}</h3>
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
                    accept={projectExtension}
                    onChange={(e) => {
                      importDraft(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                  <button type="button" className="sb" onClick={() => fileInput.current?.click()}>
                    {t('Import a draft', 'Importer un brouillon')}
                  </button>
                  <span>
                    {t('Import a .verso copy for fresh approval.','Importer une copie .verso à valider à nouveau.')}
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
            <div className="ar-columns pe-work" data-index={indexMode} data-writing={writing} data-cover={coverMode} data-kind={kind} data-panel={panel} data-tree={showTree} data-inspect={showTools} data-flow={flow} data-spread={book&&spread&&!flow&&!indexMode}>
              <Grip key={social?'social-inspector':'document-inspector'} side="inspector" fr={fr} standardWidth={social?420:310}/>
              <div className="ar-story" ref={spreadStory} data-preview={social?'social':!writing}
                onFocusCapture={e=>{if(panel && e.currentTarget.contains(e.target))setPanel('')}}>
                {indexMode&&<BookContents book={a} fr={fr} inspector={inspector} outline={outline} choose={closeContents} update={layout=>edit({layout})}/>}
                {social?<DocumentPost article={a} workspace={workspace} fr={fr} network={network}
                  text={captions[network]??a.excerpt} switchTo={setNetwork}
                  focusCaption={()=>property('.wr-social-caption')}/>:
                trailer?<section className="wr-trailer">
                  <h2>{t('Video storyboard','Scénario vidéo')}</h2>
                  <p>{t('Create a separate, editable video from the title, excerpts and section headings. Your original stays in the library.',
                    'Créez une vidéo modifiable à partir du titre, des extraits et des intertitres. L’original reste dans la bibliothèque.')}</p>
                  <div>{trailer.pages.map((page,i)=><figure key={page.id} role="button" tabIndex={0} aria-current={i===storyboard.index}
                    aria-label={t('Select scene ','Choisir la scène ')+(i+1)+' · '+page[trailer.locale].title}
                    onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.currentTarget.click()}}} onClick={()=>setStoryboard({index:i,layer:''})}>
                    <Preview p={page} format={trailer.format} lang={trailer.locale} scale={.36}/>
                    <figcaption>{String(i+1).padStart(2,'0')} · {page.duration}s</figcaption>
                  </figure>)}</div>
                </section>:
                coverMode?<BookCoverEditor blocks={a.blocks} outline={outline} openTools={()=>property('.wr-document',false,true)} value={a.layout?.cover} title={a.title} author={a.layout?.author||''}
                  inspector={inspector} paper={a.layout?.paper} fr={fr} onChange={image=>edit({layout:{...(a.layout||defaultLayout),cover:image}})}/>:
                !writing&&book?<BookPreview a={a} fr={fr} actions={previewActions}/>:
                <div className="wr-fit-frame"><ArticleBody commands={body} resume={book&&resume?.blocks===a.blocks?resume:undefined}
                  header={{title:a.title,excerpt:a.excerpt,edit}}
                  notes={book?undefined:{value:a.editorial?.notes||'',change:mutable?notes=>edit({editorial:{...a.editorial,notes}}):undefined}}
                  inspect={()=>{if(activeTab!=='.wr-document'&&activeTab!=='.wr-proof'){
                    showTab('.wr-document')
                    inspector?.closest('#wr-properties')?.scrollTo(0,0)
                  }}} contents={book&&a.layout?.toc?()=>property('.bk-design .bk-toggle'):undefined} ribbon={ribbon} design={stage==='design'} layout={a.layout} book={book} locale={a.locale} outline={indexMode?null:outline} inspector={indexMode?null:inspector}
                  fr={fr}
                  key={a.id}
                  readOnly={!writing}
                  blocks={a.blocks}
                  onChange={(blocks) => edit({ blocks })}
                >
                {writing ? (
                  <>
                    {!book&&a.editorial?.category?.trim()&&<p className="wr-editorial-kicker">{a.editorial.category}</p>}
                    <label className="ar-headline">
                      <span>{t('Headline', 'Titre')}</span>
                      <textarea
                        rows={1}
                        aria-label={t('Headline', 'Titre')}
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
                        aria-label={t('Excerpt', 'Extrait')}
                        maxLength={1000}
                        value={a.excerpt}
                        onChange={(e) => edit({ excerpt: e.target.value })}
                        placeholder={book?t('A short description of your book','Une présentation du livre'):t(
                          'A short introduction for the article listing',
                          'Une introduction pour la liste des articles',
                        )}
                      />
                    </label>
                    {!book&&(a.editorial?.author?.trim()||a.editorial?.date)&&<div className="wr-editorial-byline">
                      {a.editorial?.author?.trim()&&<span>{a.editorial.author}</span>}
                      {a.editorial?.date&&<time dateTime={a.editorial.date}>{Number.isFinite(Date.parse(a.editorial.date+'T12:00:00Z'))?
                        new Intl.DateTimeFormat(a.locale==='fr'?'fr-FR':'en-GB',{dateStyle:'long',timeZone:'UTC'}).format(new Date(a.editorial.date+'T12:00:00Z')):a.editorial.date}</time>}
                    </div>}
                  </>
                ) : (
                  <>
                    <h1>{a.title || (book ? t('Untitled book', 'Livre sans titre') : t('Untitled article', 'Article sans titre'))}</h1>
                    {a.excerpt && <p className="ar-lead">{a.excerpt}</p>}
                  </>
                )}
                </ArticleBody></div>}
              </div>
              <aside id="wr-properties" aria-label={t('Properties','Propriétés')}>
                <DocumentInspector key={stage} current={activeTab} fr={fr} links={sections} visit={(selector,keyboard)=>property(selector,keyboard,true)}
                  close={()=>showInspector(false)}/>
                {trailer?<section>
                  {scene&&<InspectorFold icon={Type} title={t('Scene','Scène')+' '+(storyboard.index+1)} summary={sceneItem?sceneName(sceneItem):scene.duration+' s'}>
                    {sceneItem?<><strong>{sceneName(sceneItem)}</strong>
                      {sceneItem.kind==='text'&&<p>{content(scene,sceneItem,trailer.locale)}</p>}
                      {sceneItem.x!=null&&sceneItem.y!=null&&sceneItem.w!=null&&
                        <span>X {Math.round(sceneItem.x*100)}% · Y {Math.round(sceneItem.y*100)}% · {t('Width','Largeur')} {Math.round(sceneItem.w*100)}%</span>}
                    </>:<strong>{scene[trailer.locale].title}</strong>}
                    <small>{t('Open the video editor to edit the scenes and their layers.','Ouvrez l’éditeur vidéo pour modifier les scènes et leurs calques.')}</small>
                  </InspectorFold>}
                  <InspectorFold icon={Film} title={t('Video','Vidéo')} summary={trailer.pages.length*5+' s'}>
                    <strong>{trailer.pages.length} {t('scenes','scènes')} · {trailer.pages.length*5}s</strong>
                    <span>1080 × 1920 · 30 fps</span>
                    <p>{t('Up to eight scenes. Long text is shortened. Only embedded photos are included.',
                       'Jusqu’à huit scènes. Les textes longs sont abrégés. Seules les photos intégrées sont reprises.')}</p>
                    <button className="ar-primary" onClick={toVideo} disabled={!a.title.trim()&&!a.blocks.some(b=>b.text.trim())}>
                      <Film size={15}/>{t('Open video editor','Ouvrir l’éditeur vidéo')}
                    </button>
                  </InspectorFold>
                </section>:<>
                {writing&&!book&&!coverMode&&<DocumentPanel name=".wr-details" current={activeTab}>
                  <EditorialDetails value={a.editorial||{}} fr={fr} cover={cover} sharing={()=>property('.ar-feature')} change={mutable?editorial=>edit({editorial}):undefined}/>
                </DocumentPanel>}
                {writing&&!coverMode&&<DocumentPanel name=".wr-proof" current={activeTab}>
                  {activeTab==='.wr-proof'&&(()=>{
                    const checks=<WritingProof key={a.id+':'+a.locale} fr={fr} lang={a.locale||(fr?'fr':'en')}
                      blocks={a.blocks} start={body.current?.active??0} locate={item=>body.current?.locateCorrection(item)} accept={(item,replacement)=>body.current?.correct(item,replacement)}/>
                    return book?checks:<EditorialReview key={a.id} article={a} fr={fr} checks={checks}
                      active={()=>body.current?.active??0} jump={index=>body.current?.jump(index)}
                      change={mutable?comments=>edit({editorial:{...a.editorial,comments}}):undefined}/>
                  })()}
                </DocumentPanel>}
                {writing&&<DocumentPanel name=".wr-document" current={activeTab}><section className="wr-document">
                  <div ref={setInspector}/>
                  {!indexMode&&<InspectorFold icon={Languages} title={t('Language','Langue')} summary={(a.locale||(fr?'fr':'en')).toUpperCase()}>
                    <label className="wr-language">
                      <select aria-label={t('Article language',book?'Langue du livre':'Langue de l’article')} disabled={!writing} value={a.locale||(fr?'fr':'en')}
                        onChange={e=>edit({locale:e.target.value as 'fr'|'en'})}>
                        <option value="en">English</option><option value="fr">Français</option>
                      </select>
                    </label>
                  </InspectorFold>}
                </section></DocumentPanel>}
                {book&&writing&&<DocumentPanel name=".bk-design" current={activeTab}><BookProperties value={a.layout} fr={fr} onChange={layout=>edit({layout})}/></DocumentPanel>}
                {!coverMode&&<DocumentPanel name={preview[0]} current={activeTab}>{social?<DocumentCaption article={a} key={network} network={network} fr={fr}
                  text={captions[network]??a.excerpt} custom={captions[network]!==undefined} editable={mutable&&!busy}
                  saveDraft={!book&&mutable?()=>save():undefined} saveDisabled={busy||(!changed&&!!a.revision)}
                  change={text=>book?setBookCaptions(old=>({...old,[network]:text})):
                    edit({editorial:writeArticleCaption(a.editorial,network,text)})}/>:
                book&&a.layout?.cover?<section className="bk-cover-card">
                  <InspectorFold icon={BookOpen} title={t('Book cover','Couverture')}>
                    <img alt={t('Front cover','Première de couverture')} src={'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(
                      bookCoverSVG(a.layout.cover,a.title,a.layout.author,a.layout.paper,'front'))}/>
                    {mutable&&<button data-access="action.articles.edit_cover" type="button" onClick={()=>go('cover')}><FilePenLine size={15}/>{t('Edit cover','Modifier la couverture')}</button>}
                  </InspectorFold>
                </section>:<section className="ar-feature">
                  <InspectorFold icon={ImageIcon} title={book?t('Book cover','Couverture'):t('Sharing preview','Aperçu du partage')}>
                    <div className="ar-share">
                      {cover?.src ? <img alt={cover.alt || ''} src={cover.src}/> :
                        <div><ImageIcon size={24}/>{cover?.alt || t('No featured image','Aucune image à la une')}</div>}
                      <div>
                        <small>{book?t('Book','Livre'):articleSite(a.site)?new URL(a.site).hostname:cms(a.cms)}</small>
                        <strong>{a.title || (book ? t('Book title', 'Titre du livre') : t('Article title','Titre de l’article'))}</strong>
                        {a.excerpt && <p>{a.excerpt}</p>}
                      </div>
                    </div>
                    {mutable && book && <button data-access="action.articles.design_cover" type="button" onClick={()=>go('cover')}><BookOpen size={15}/>{t('Design cover','Créer la couverture')}</button>}
                    {writing && !a.blocks.some(b=>b.kind==='image') && a.blocks.length< (book?bookLimit:articleLimit) &&
                      <button data-access="block.image" type="button" onClick={()=>body.current?.insertImage()}><ImagePlus size={15}/>{t('Add image block','Ajouter un bloc image')}</button>}
                    {writing && a.blocks.some(b=>b.kind==='image') && <label>
                      {t('Featured image','Image à la une')}
                      <select data-access="action.articles.featured_image" value={cover?.id || ''} onChange={e=>edit({blocks:a.blocks.map(b=>b.kind==='image'?{...b,featured:b.id===e.target.value}:b)})}>
                        <option value="">{t('None','Aucune')}</option>
                        {a.blocks.map((b,i)=>b.kind==='image'&&<option key={b.id} value={b.id}>{b.alt || 'Image '+(i+1)}</option>)}
                      </select>
                    </label>}
                    {cover && !book && <small>{t('Preview only. Confirm the featured image in your CMS.','Vérifiez aussi l’image à la une dans votre CMS.')}</small>}
                    {cover && book && <small>{t('Cover preview only. Printed photos stay in their original positions.', 'Aperçu de la couverture. Les photos imprimées conservent leur emplacement dans le texte.')}</small>}
                  </InspectorFold>
                </section>}</DocumentPanel>}
                {publishing&&!book && <DocumentPanel name=".wr-site" current={activeTab}><section className="wr-site">
                  <InspectorFold title="Destination" icon={Globe2} summary={cms(a.cms)}>
                  {mutable ? (
                    <>
                      <label>
                        {t('Website platform', 'Plateforme')}
                        <select data-access="action.articles.website_platform"
                          aria-label={t('Website platform', 'Plateforme')}
                          value={a.cms}
                          onChange={(e) => edit({ cms: e.target.value as Article['cms'] })}
                        >
                          {(['wordpress', 'ghost', 'manual'] as const).map((key) => (
                            <option key={key} data-access={"network."+key} value={key}>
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
                        <input data-access="action.articles.url_slug_optional"
                          type="text"
                          value={a.slug}
                          placeholder="verso-news"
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
                      'Manual publishing only. Verso will not contact the website.',
                      'Publication manuelle uniquement. Verso ne contacte pas le site.',
                    )}
                  </p>
                  </InspectorFold>
                </section></DocumentPanel>}
                {publishing&&!book && features.planner && <DocumentPanel name=".wr-schedule" current={activeTab}><section className="wr-schedule">
                  <InspectorFold title={t('Schedule', 'Programmer')} icon={Clock3}
                    summary={wall ? wall.replace('T', ' ') : t('No date', 'Sans date')}>
                  {mutable ? (
                    <>
                      <label>
                        {t('Time zone', 'Fuseau horaire')}
                        <select data-access="publish.schedule"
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
                        <button data-access="action.articles.now"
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
                          <select data-access="action.articles.this_hour_occurs_twice"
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
                  </InspectorFold>
                  {((draft && write) || a.status === 'awaiting' || !!a.by) &&
                  <InspectorFold title={t('Review','Validation')} icon={ClipboardList}>
                  {draft &&
                    write &&
                    (scheduling ? (
                      <button data-access={"network."+a.cms} className="ar-primary" onClick={() => act('submit')}>
                        <ClipboardList size={16} />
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
                  </InspectorFold>}
                  {(progress || a.status === 'confirmed') &&
                  <InspectorFold title="Publication" icon={Globe2}>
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
                        <input data-access="action.articles.published_url_optional" type="url" value={receipt} onChange={(e) => link(e.target.value)} />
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
                  </InspectorFold>}
                  {((!draft && can('jobs.write') && a.status !== 'confirmed') ||
                    (can('jobs.cancel') && (a.status === 'awaiting' || progress))) &&
                  <InspectorFold title={t('Reminder actions','Gérer le rappel')} icon={Settings2}>
                  {!draft && can('jobs.write') && a.status !== 'confirmed' && (
                    <button onClick={() => ask('reopen')}>
                      <PenLine size={14} />
                      {t('Return to draft', 'Repasser en brouillon')}
                    </button>
                  )}
                  {can('jobs.cancel') && (a.status === 'awaiting' || progress) && (
                    <button onClick={() => ask('cancel')}>{t('Cancel reminder', 'Annuler le rappel')}</button>
                  )}
                  </InspectorFold>}
                </section></DocumentPanel>}
                {!writing && (
                  <DocumentPanel name=".ar-transfer" current={activeTab}><ArticleTransfer
                    key={a.id + '-' + a.revision}
                    fr={fr}
                    article={a}
                    changed={changed || !a.revision}
                    now={now}
                    canPublish={features.planner && can('jobs.publish')}
                  /></DocumentPanel>
                )}
                {!queueOnly&&a.revision > 0 && (write||can('projects.delete')&&(draft||a.status==='cancelled')) && (
                  <section className="wr-document-actions">
                    <InspectorFold title={t('Document actions','Actions du document')} icon={Settings2}>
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
                    </InspectorFold>
                  </section>
                )}
                </>}
              </aside>
              <Grip side="outline" fr={fr}/>
              <div id="wr-tree" className="wr-outline" ref={setOutline}>
                {!writing&&(trailer?<PreviewOutline fr={fr} label={t('Scenes','Scènes')} pages={trailer.pages.map((pg,index)=>{
                  const choose=(layer='')=>{
                    setStoryboard({index,layer})
                    showInPreview('.wr-trailer figure',index)
                    if(layer){
                      showInspector(true)
                      requestAnimationFrame(()=>revealSetting(dialog.current?.querySelector('#wr-properties .sv-fold')))
                    }
                  }
                  return {
                    name:pg[trailer.locale].title,selected:scene===pg,choose:()=>choose(),
                    items:stack(pg).map(l=>({kind:l.kind==='image'?'image':l.kind==='box'?'divider':l.field==='title'?'h2':'paragraph',name:sceneName(l)+(l.kind==='text'?' · '+content(pg,l,trailer.locale):''),
                      selected:l===sceneItem,choose:()=>choose(l.id)})),
                  }
                })}/>:social?<div className="wr-social-source-pane"><h3>{t('Source','Source')}</h3><CaptionSource article={a} fr={fr}/></div>:<ReadingOutline article={a} fr={fr} jump={(n,anchor)=>{
                  if(book){setPanel('');previewActions.current?.reveal(n,anchor)}
                  else showInPreview('.ab-preview > *',n)
                }}/>)}
              </div>
            </div>
          )}
        </div>
        {a&&<div className="wr-status">
          <span>{book?t('Book','Livre'):'Article'} · {a.locale?.toUpperCase()}</span>
          <span>{words} {t(words===1?'word':'words',words===1?'mot':'mots')} · {Math.max(1,Math.ceil(words/220))} min</span>
          {book&&<span>{a.layout?.paper||'A4'}</span>}
          {a.revision>0&&<span>r{a.revision}</span>}
        </div>}
      </div>
    </dialog>,
    document.body,
  )
}
