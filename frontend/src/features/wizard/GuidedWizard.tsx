import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, AudioLines, BookOpen, ChartNoAxesCombined, Check, FileText, Film, GalleryHorizontalEnd, GripVertical, Info, Network, Newspaper, Plus, X } from 'lucide-react'
import { useModalFocus } from '../../ui/useModalFocus'
import { usePolicy } from '../../app/Policy'
import { localNamespace } from '../../adapters/platform'
import { versoAgent, type Copy, type Kind, type Language } from '../../verso-agent/index'
import { localPhoto } from '../articles/ArticleElements'
import { newArticle } from '../articles/articlePlan'
import { FormatChooser } from '../creation/FormatChooser'
import type { Modes } from '../creation/CreationModes'
import { routeKey } from '../plans/catalogue'
import { entries } from '../creative/starterSources'
import type { WorkProps } from '../workspace/Workspace'
import { names } from './Brief'
import { documentDraft, visual, type WizardAudio, type WizardPhoto } from './outputs'
import type { Handoff } from './Review'
import { validRecording } from '../articles/recording'
import './guidedWizard.css'

const formats = {
  articles: 'article',
  books: 'book',
  quick: 'carousel',
  videos: 'video',
  info: 'infographic',
  diagrams: 'diagram',
} as const
const proofs = {
  article: 'the-art-of-making-shade',
  book: 'open-air-cover',
  carousel: 'built-for-learning',
  video: 'in-good-hands',
  diagram: 'orbit',
  infographic: 'a-greener-city',
}
type Format = keyof typeof proofs
const formatIcons = { article: Newspaper, book: BookOpen, carousel: GalleryHorizontalEnd, video: Film, diagram: Network, infographic: ChartNoAxesCombined }
type Props = {
  x: WorkProps
  team: string
  zone: string
  modes: Modes
  close: () => void
  edit: (out: Extract<Handoff, { doc: unknown }>) => void
}
export function GuidedWizard({ x, team, zone, modes, close, edit }: Props) {
  const rights = usePolicy()
  const { fr, pages, can } = rights
  const t = (en: string, f: string) => (fr ? f : en)
  const labels = names(t)
  const ref = useModalFocus()
  const picker = useRef<HTMLInputElement>(null)
  const submitting = useRef(false)
  const dragSection=useRef<number|null>(null)
  const [dropSection,setDropSection]=useState<number|null>(null)
  const [scope] = useState(localNamespace)
  const [step, go] = useState(0)
  const [title, name] = useState('')
  const [notes, describe] = useState('')
  const [audience, address] = useState('')
  const [lang, language] = useState<Language>(fr ? 'fr' : 'en')
  const [picture, photo] = useState<WizardPhoto & { name: string; bytes: number }>()
  const [consent, agree] = useState(false)
  const [source, attach] = useState<{ name: string; text: string; bytes: number }>()
  const [audio, attachAudio] = useState<WizardAudio & { bytes: number; duration: number }>()
  const [audioConsent, agreeAudio] = useState(false)
  const [kind, choose] = useState<Format>('article')
  const [copies, keep] = useState<Partial<Record<Format, Copy>>>({})
  const [browse, show] = useState(false)
  const [busy, wait] = useState(false)
  const [issue, warn] = useState('')
  const [blank, startBlank] = useState(false)
  const [cover, include] = useState(true)
  const [sources, remember] = useState<Partial<Record<Format, string>>>({})
  const steps = [
    t('Brief', 'Sujet'),
    t('Format', 'Format'),
    t('Outline', 'Plan'),
    t('Review', 'Vérification'),
  ]
  const headings = [
    t('What’s the story?', 'Quelle est votre histoire ?'),
    t('Choose a format', 'Choisissez un format'),
    t('Shape your outline', 'Préparez votre plan'),
    t('Review your project', 'Vérifiez votre projet'),
  ]
  const descriptions: Record<Format, string> = {
    article: t('An editable article with headings, text and media.', 'Un article modifiable avec titres, texte et médias.'),
    book: t('Organise a longer publication into chapters and pages.', 'Organisez une publication longue en chapitres et pages.'),
    carousel: t('Tell the story through a sequence of editable slides.', 'Racontez votre histoire avec des diapositives modifiables.'),
    video: t('Build an editable sequence of scenes.', 'Créez une séquence de scènes modifiables.'),
    diagram: t('Show related ideas and their connections.', 'Présentez les idées et leurs liens.'),
    infographic: t('Organise facts into a visual explanation.', 'Organisez les faits en explication visuelle.'),
  }
  const intros = [
    t('Describe your idea and add any material you want to use.', 'Décrivez votre idée et ajoutez vos documents sources.'),
    t('Suggested from your brief.', 'Suggestions selon votre sujet.'),
    t('Reorder sections or edit their headings and notes.', 'Réorganisez les sections ou modifiez leurs titres et notes.'),
    t('Check the details before opening the editor.', 'Vérifiez les détails avant d’ouvrir l’éditeur.'),
  ]
  const sizeText = (bytes: number) => {
    const unit = bytes >= 1024 * 1024 ? 1024 * 1024 : bytes >= 1024 ? 1024 : 1
    const label = unit === 1 ? t('B', 'o') : unit === 1024 ? t('KB', 'Ko') : t('MB', 'Mo')
    return new Intl.NumberFormat(fr ? 'fr' : 'en', { maximumFractionDigits: 1 }).format(bytes / unit) + ' ' + label
  }
  const next = [
    t('Choose format', 'Choisir le format'),
    t('Build outline', 'Préparer le plan'),
    t('Review project', 'Vérifier le projet'),
    t('Create project', 'Créer le projet'),
  ]
  const campaign = versoAgent.start(lang)
  const brief = {
    ...campaign.brief,
    topic: title.trim(),
    audience: audience.trim(),
    facts: [notes, source?.text || '']
      .flatMap((s) => s.split(/\r?\n/))
      .map((s) => s.trim())
      .filter(Boolean),
  }
  const eligible = modes.filter(([route]) => {
    if (!Object.hasOwn(formats, route)) return false
    if (audio && route !== 'articles' && route !== 'books') return false
    if (route === 'articles' || route === 'books')
      return can('projects.read') && (can('articles.write') || can('jobs.write'))
    return can('projects.write') && (!['quick', 'videos'].includes(route) || pages >= 3)
  })
  const available = eligible.map(([route]) => formats[route as keyof typeof formats])
  const suggested = [
    ...new Set<Kind>([
      ...versoAgent.analyse(brief).kinds,
      'article',
      'carousel',
      'video',
      'book',
      ...available,
    ]),
  ]
    .filter((k): k is Format => available.includes(k as Format))
    .slice(0, 3)
  const shown = [...new Set([...suggested, kind])].filter((k) => available.includes(k))
  const copy = copies[kind]
  const fingerprint = JSON.stringify(brief)
  const modified = sources[kind] !== fingerprint
  const sections = copy?.sections || []
  const min = 2,
    max = versoAgent.maxCount(kind, pages)
  const writing = kind === 'book' || kind === 'article'
  const proof = (key: Format) => entries.find((e) => e.m.id === 'showcase-' + proofs[key])?.proof(lang)
  const art = ((step !== 3 || (cover && !blank)) && picture?.url) || proof(kind)
  useLayoutEffect(() => {
    const main = ref.current?.querySelector('main')
    main?.scrollTo(0, 0)
    main?.querySelector('h2')?.focus({ preventScroll: true })
  }, [step])
  function changeStep(value: number) {
    dragSection.current=null
    setDropSection(null)
    if (value < 3) startBlank(false)
    warn('')
    go(value)
  }
  function select(value: Format) {
    choose(value)
    startBlank(false)
    warn('')
  }
  function update(rows: Copy['sections']) {
    if (!copy) return
    keep({ ...copies, [kind]: { ...copy, sections: rows } })
    warn('')
    startBlank(false)
  }
  function move(i: number, offset: number) {
    if(!Number.isInteger(i)||!Number.isInteger(offset)||i<0||i>=sections.length||i+offset<0||i+offset>=sections.length||!offset)return
    const rows = sections.slice()
    rows.splice(i + offset, 0, ...rows.splice(i, 1))
    update(rows)
  }
  async function read(files: File[]) {
    if (!files.length) return
    wait(true)
    warn('')
    let unavailableAudio=false
    try {
      if (files.length > 3) throw Error()
      let note, image, recording
      for (const file of files) {
        if (/\.(txt|md)$/i.test(file.name)) {
          if (note || file.size > 16384) throw Error()
          const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
          if (!text.trim() || text.length > 4000 || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text))
            throw Error()
          note = { name: file.name, text, bytes: file.size }
        } else if (/\.wav$/i.test(file.name)) {
          if (recording || !file.size || file.size > 2300000) throw Error()
          if (!can('projects.read') || !(can('articles.write') || can('jobs.write')) || !modes.some(([route])=>route==='articles'||route==='books')) {
            unavailableAudio=true
            throw Error()
          }
          const src = await new Promise<string>((resolve,reject)=>{
            const reader=new FileReader()
            reader.onload=()=>resolve(String(reader.result))
            reader.onerror=reader.onabort=reject
            reader.readAsDataURL(file.slice(0,file.size,'audio/wav'))
          })
          if (!validRecording('audio',src)) throw Error()
          const { decodeTrack } = await import('../video/motionAudio')
          const buffer=await decodeTrack(file)
          const name=Array.from(file.name.split(/[\\/]/).at(-1)!.replace(/[\p{Cc}]/gu,'').trim()).slice(0,180).join('')
          if (!name || !Number.isFinite(buffer.duration) || buffer.duration <= 0) throw Error()
          recording={name,src,bytes:file.size,duration:buffer.duration}
        } else {
          if (image) throw Error()
          image = { name: file.name, url: await localPhoto(file), alt: '', bytes: file.size }
        }
      }
      if (!ref.current || localNamespace() !== scope) return
      if (note) {
        attach(note)
      }
      if (recording) {
        attachAudio(recording)
        agreeAudio(false)
      }
      if (image) {
        photo(image)
        agree(false)
        include(true)
      }
    } catch {
      warn(
        unavailableAudio?t('A local WAV recording requires an available article or book editor.', 'Un enregistrement WAV local nécessite un éditeur d’article ou de livre disponible.'):t(
          'Choose one JPEG, PNG or WebP, one UTF-8 text/Markdown file (4,000 characters) and one short WAV (up to 2.3 MB).',
          'Choisissez une image JPEG, PNG ou WebP, un fichier texte UTF-8/Markdown (4 000 caractères) et un court WAV (2,3 Mo maximum).',
        ),
      )
    } finally {
      wait(false)
    }
  }
  function buildOutline() {
    const { count, budget } = versoAgent.defaults(kind, pages)
    const result = versoAgent.build(
      { ...campaign, brief, title: title.trim() },
      kind,
      count,
      Math.max(budget, 400),
      pages,
      fr,
    )
    if (!result.ok) {
      warn(result.error)
      return
    }
    keep({ ...copies, [kind]: result.draft.copy })
    remember({ ...sources, [kind]: fingerprint })
    changeStep(2)
  }
  async function advance() {
    if (busy || submitting.current || scope !== localNamespace()) return
    warn('')
    try {
      if (audio && !audioConsent) throw Error(t('Confirm you can use this recording.', 'Confirmez votre droit d’utiliser cet enregistrement.'))
      if (step === 0) {
        if (!available.includes(kind) && suggested[0]) select(suggested[0])
        if (!available.length)
          throw Error(t('No editable format available.', 'Aucun format modifiable disponible.'))
        changeStep(1)
        return
      }
      const route = eligible.find(([route]) => formats[route as keyof typeof formats] === kind)?.[0]
      if (!route || !rights.requireAccess(routeKey(route))) return
      if (step === 1) {
        if (copy) changeStep(2)
        else buildOutline()
        return
      }
      if (!copy) return
      if (step === 2) {
        changeStep(3)
        return
      }
      const input = { ...copy, title: title.trim() }
      if (!blank && versoAgent.size(input) > 5000)
        throw Error(t('Keep the outline under 5,000 words.', 'Limitez le plan à 5 000 mots.'))
      const image = picture && cover ? { url: picture.url, alt: picture.alt.trim() } : undefined
      submitting.current = true
      wait(true)
      if (kind === 'book' || kind === 'article') {
        const doc = blank
          ? { pack: { ...newArticle(zone, lang, kind), title: input.title } }
          : documentDraft(input, kind, brief, campaign.platform, image, audio ? {src:audio.src,name:audio.name} : undefined)
        edit({ kind, doc })
      } else {
        const project = visual(
          input,
          kind,
          brief,
          campaign.platform,
          x.kits.data.brand ?? undefined,
          image,
        )
        if (x.openDraft) await x.openDraft(project)
        else x.open(project)
        close()
      }
    } catch (e) {
      submitting.current = false
      wait(false)
      warn(e instanceof Error ? e.message : t('Check your draft.', 'Vérifiez votre brouillon.'))
    }
  }
  const disabled =
    busy ||
    (step === 0 &&
      (!title.trim() ||
        (!notes.trim() && !source) ||
        (!!picture && (!picture.alt.trim() || !consent)) ||
        (!!audio && !audioConsent))) ||
    (step === 2 && !blank && sections.some((s) => !s.title.trim() || !s.body.trim()))
  return (
    <dialog
      ref={ref}
      className="guided-flow"
      data-step={step}
      aria-labelledby="guided-heading"
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) {
          if (step) changeStep(step - 1)
          else close()
        }
      }}
    >
      <aside>
        <strong>{t('New project', 'Nouveau projet')}</strong>
        {steps.map((label, i) => (
          <button
            key={label}
            aria-current={i === step ? 'step' : undefined}
            disabled={busy || i >= step}
            onClick={() => changeStep(i)}
          >
            <span>{i < step ? <Check size={14} /> : i + 1}</span>
            {label}
          </button>
        ))}
        <figure>
          {art && <img alt="" src={art} />}
          <figcaption>{title || team}</figcaption>
        </figure>
      </aside>
      <main>
        <h2 tabIndex={-1} id="guided-heading">
          {headings[step]}
        </h2>
        <p className="gw-intro">{intros[step]}</p>
        {step === 0 && (
          <fieldset disabled={busy}>
            <label>
              {t('Project name', 'Nom du projet')}
              <input maxLength={180} value={title} onChange={(e) => name(e.target.value)} />
            </label>
            <label>
              {t('Brief', 'Sujet')}
              <textarea
                rows={4}
                maxLength={4000}
                value={notes}
                onChange={(e) => describe(e.target.value)}
              />
            </label>
            <div className="gw-pair">
              <label>
                {t('Audience', 'Public')}
                <input maxLength={200} value={audience} onChange={(e) => address(e.target.value)} />
              </label>
              <label>
                {t('Language', 'Langue')}
                <select value={lang} onChange={(e) => language(e.target.value as Language)}>
                  <option value="en">English</option>
                  <option value="fr">Français</option>
                </select>
              </label>
            </div>
            <div className="gw-line">
              <strong>{t('Source material', 'Documents sources')}</strong>
              <button onClick={() => picker.current?.click()}>
                <Plus size={16} />
                {t('Add files', 'Ajouter des fichiers')}
              </button>
            </div>
            <input
              ref={picker}
              hidden
              multiple
              type="file"
              accept=".png,.jpg,.jpeg,.webp,.txt,.md,.wav,audio/wav"
              onChange={(e) => {
                void read(Array.from(e.target.files || []))
                e.target.value = ''
              }}
            />
            {!picture && !source && !audio && <small>JPEG, PNG, WebP · TXT, Markdown · WAV ≤ 2.3 MB</small>}
            {picture && (
              <>
                <div className="gw-line gw-source">
                  <img src={picture.url} alt="" />
                  <div className="gw-source-info">
                    <strong>{picture.name}</strong>
                    <small>{t('Photograph', 'Photographie')} · {sizeText(picture.bytes)}</small>
                  </div>
                  <button
                    aria-label={t('Remove photo', 'Retirer la photo')}
                    onClick={() => photo(undefined)}
                  >
                    <X size={16} />
                  </button>
                </div>
                <label>
                  {t('Image description', 'Description de l’image')}
                  <input
                    maxLength={600}
                    value={picture.alt}
                    onChange={(e) => photo({ ...picture, alt: e.target.value })}
                  />
                </label>
                <label className="gw-check">
                  <input type="checkbox" checked={consent} onChange={(e) => agree(e.target.checked)} />
                  {t('I can use this image', 'Je peux utiliser cette image')}
                </label>
              </>
            )}
            {source && (
              <div className="gw-line gw-source">
                <FileText size={24} aria-hidden="true" />
                <div className="gw-source-info">
                  <strong>{source.name}</strong>
                  <small>{t('Notes', 'Notes')} · {sizeText(source.bytes)}</small>
                </div>
                <button
                  aria-label={t('Remove notes', 'Retirer les notes')}
                  onClick={() => {
                    attach(undefined)
                  }}
                >
                  <X size={16} />
                </button>
              </div>
            )}
            {audio && <>
              <div className="gw-line gw-source gw-audio-source">
                <AudioLines size={24} aria-hidden="true"/>
                <div className="gw-source-info">
                  <strong>{audio.name}</strong>
                  <small>{t('Audio','Audio')} · {new Intl.NumberFormat(fr?'fr':'en',{maximumFractionDigits:1}).format(audio.duration)} {t('s','s')} · {sizeText(audio.bytes)}</small>
                </div>
                <button aria-label={t('Remove audio','Retirer l’audio')} onClick={()=>{attachAudio(undefined);agreeAudio(false)}}><X size={16}/></button>
              </div>
              <div className="gw-audio-controls">
                <label className="gw-check"><input type="checkbox" checked={audioConsent} onChange={e=>agreeAudio(e.target.checked)}/>{t('I can use this audio','Je peux utiliser cet audio')}</label>
                <details><summary>{t('Listen locally','Écouter localement')}</summary><audio controls preload="none" aria-label={audio.name} src={audio.src}/></details>
              </div>
              <small className="gw-audio-notice">{t('Audio is saved as an editable block in an article or book. Write a brief or attach notes for the outline; audio is not transcribed.','L’audio est enregistré comme bloc modifiable dans un article ou un livre. Rédigez un sujet ou ajoutez des notes pour le plan ; l’audio n’est pas transcrit.')}</small>
            </>}
          </fieldset>
        )}
        {step === 1 && (
          <>
            {shown.map((k, i) => {
              const Icon = formatIcons[k]
              return <button key={k} className="gw-card" aria-pressed={kind === k}
                aria-label={labels[k] + (!i ? ' ' + t('Suggested', 'Suggéré') : '')}
                aria-describedby={'gw-format-' + k} onClick={() => select(k)}>
                <img alt="" src={proof(k)} />
                <div className="gw-format-info">
                  <strong><Icon size={16} aria-hidden="true" />{labels[k]}
                    {!i && <small>{t('Suggested', 'Suggéré')}</small>}
                  </strong>
                  <span id={'gw-format-' + k} className="gw-format-description">{descriptions[k]}</span>
                </div>
                <span aria-hidden="true" />
              </button>
            })}
            <button className="gw-browse" onClick={() => show(true)}>
              {t('Browse all formats', 'Voir tous les formats')}
            </button>
            {browse && (
              <FormatChooser
                resume
                modes={eligible}
                close={() => show(false)}
                choose={(route) => {
                  if (route in formats) select(formats[route as keyof typeof formats])
                  show(false)
                }}
              />
            )}
            {modified && copy && (
              <p>
                {t(
                  'Your edited outline is retained. Rebuild to replace it with the revised brief.',
                  'Votre plan est conservé. Recréez-le pour utiliser le nouveau sujet.',
                )}
              </p>
            )}
            {modified && copy && (
              <button onClick={buildOutline}>
                {t('Rebuild from brief', 'Recréer depuis le sujet')}
              </button>
            )}
          </>
        )}
        {step === 2 && (
          <>
            <div className="gw-line">
              {sections.length} {t('sections', 'sections')}
              <small className="gw-outline-count" data-words={copy?versoAgent.size({...copy,title:title.trim()}):0}>
                {new Intl.NumberFormat(fr?'fr':'en').format(copy?versoAgent.size({...copy,title:title.trim()}):0)} {t('draft words','mots du brouillon')}
              </small>
            </div>
            {sections.map((s, i) => (
              <div className="gw-section" key={i} data-drop={dropSection===i||undefined}
                onDragOver={event=>{
                  if(dragSection.current===null||dragSection.current===i)return
                  event.preventDefault()
                  event.dataTransfer.dropEffect='move'
                  setDropSection(i)
                }}
                onDragLeave={event=>{
                  if(!(event.relatedTarget instanceof Node)||!event.currentTarget.contains(event.relatedTarget))setDropSection(old=>old===i?null:old)
                }}
                onDrop={event=>{
                  const from=dragSection.current
                  if(from===null)return
                  event.preventDefault()
                  dragSection.current=null
                  setDropSection(null)
                  move(from,i-from)
                }}>
                <span className="gw-drag-handle" draggable aria-hidden="true"
                  title={t('Drag to reorder','Glisser pour réorganiser')}
                  onDragStart={event=>{
                    dragSection.current=i
                    event.dataTransfer.effectAllowed='move'
                    event.dataTransfer.setData('text/plain',String(i+1))
                  }}
                  onDragEnd={()=>{dragSection.current=null;setDropSection(null)}}>
                  <GripVertical size={17}/><small>{i+1}</small>
                </span>
                <div>
                  <input
                    aria-label={t('Heading ', 'Titre ') + (i + 1)}
                    value={s.title}
                    maxLength={300}
                    onChange={(e) =>
                      update(
                        sections.map((row, j) => (i === j ? { ...row, title: e.target.value } : row)),
                      )
                    }
                  />
                  <textarea
                    rows={2}
                    aria-label={t('Section text ', 'Texte de section ') + (i + 1)}
                    maxLength={writing ? 16000 : 4000}
                    value={s.body}
                    onChange={(e) =>
                      update(
                        sections.map((row, j) => (i === j ? { ...row, body: e.target.value } : row)),
                      )
                    }
                  />
                </div>
                <div className="gw-sort">
                  <button
                    aria-label={t('Move section ' + (i + 1) + ' up', 'Monter la section ' + (i + 1))}
                    disabled={!i}
                    onClick={() => move(i, -1)}
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    aria-label={t(
                      'Move section ' + (i + 1) + ' down',
                      'Descendre la section ' + (i + 1),
                    )}
                    disabled={i === sections.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button
                    aria-label={t('Remove section ', 'Retirer la section ') + (i + 1)}
                    disabled={sections.length <= min}
                    onClick={() => update(sections.filter((_, j) => i !== j))}
                  >
                    <X size={14} />
                  </button>
                </div>
              </div>
            ))}
            <div className="gw-line">
              <button
                disabled={sections.length >= max}
                onClick={() => update([...sections, { title: '', body: '' }])}
              >
                <Plus size={15} />
                {t('Add section', 'Ajouter une section')}
              </button>
              {writing && !audio && (
                <button
                  onClick={() => {
                    startBlank(true)
                    changeStep(3)
                  }}
                >
                  {t('Start with a blank page', 'Commencer avec une page blanche')}
                </button>
              )}
            </div>
          </>
        )}
        {step === 3 && (
          <>
            <div className="gw-summary">
              {art && <img src={art} alt="" />}
              <div>
                <small>
                  {labels[kind]} · {lang.toUpperCase()}
                </small>
                <h3>{title}</h3>
                <span>{blank ? t('Blank page', 'Page blanche') : sections.length + ' sections'}</span>
              </div>
            </div>
            <div className="gw-line">
              {t('Workspace', 'Espace de travail')}
              <strong>{team}</strong>
            </div>
            <div className="gw-line">
              {t('Audience', 'Public')}
              <strong>{audience || '—'}</strong>
            </div>
            <div className="gw-line">
              {t('Source material', 'Documents sources')}
              <strong>{[picture && t('1 photograph', '1 photographie'), source && t('1 notes file', '1 fichier de notes'), audio && t('1 audio recording', '1 enregistrement audio')].filter(Boolean).join(' · ') || '—'}</strong>
            </div>
            <p>{notes}</p>
            {source && <small>{source.name}</small>}
            {audio && <small className="gw-review-note"><AudioLines size={16} aria-hidden="true"/>{audio.name} · {t('Playable audio block. Review or remove it before publishing.','Bloc audio lisible. Vérifiez-le ou retirez-le avant publication.')}</small>}
            {!blank && (
              <ol>
                {sections.map((s, i) => (
                  <li key={i}>{s.title}</li>
                ))}
              </ol>
            )}
            {picture && !blank && (
              <>
                <label className="gw-check">
                  <input type="checkbox" checked={cover} onChange={(e) => include(e.target.checked)} />
                  {t('Use this photograph', 'Utiliser cette photo')}
                </label>
                <small className="gw-review-note"><Info size={16} aria-hidden="true" />{t('Your photograph and outline remain editable in the project.', 'Votre photo et votre plan restent modifiables dans le projet.')}</small>
              </>
            )}
          </>
        )}
        {issue && <p role="alert">{issue}</p>}
        <footer>
          <button
            disabled={busy}
            onClick={() => {
              if (step) {
                changeStep(step - 1)
              } else close()
            }}
          >
            {step ? t('Back', 'Retour') : t('Cancel', 'Annuler')}
          </button>
          <button disabled={disabled} onClick={() => void advance()}>
            {next[step]}
          </button>
        </footer>
      </main>
    </dialog>
  )
}
