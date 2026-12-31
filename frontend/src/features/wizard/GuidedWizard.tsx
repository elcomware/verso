import { useLayoutEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Check, Plus, X } from 'lucide-react'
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
import { documentDraft, visual, type WizardPhoto } from './outputs'
import type { Handoff } from './Review'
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
  const [scope] = useState(localNamespace)
  const [step, go] = useState(0)
  const [title, name] = useState('')
  const [notes, describe] = useState('')
  const [audience, address] = useState('')
  const [lang, language] = useState<Language>(fr ? 'fr' : 'en')
  const [picture, photo] = useState<WizardPhoto & { name: string }>()
  const [consent, agree] = useState(false)
  const [source, attach] = useState<{ name: string; text: string }>()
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
    const rows = sections.slice()
    rows.splice(i + offset, 0, ...rows.splice(i, 1))
    update(rows)
  }
  async function read(files: File[]) {
    if (!files.length) return
    wait(true)
    warn('')
    try {
      if (files.length > 2) throw Error()
      let note, image
      for (const file of files) {
        if (/\.(txt|md)$/i.test(file.name)) {
          if (note || file.size > 16384) throw Error()
          const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
          if (!text.trim() || text.length > 4000 || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(text))
            throw Error()
          note = { name: file.name, text }
        } else {
          if (image) throw Error()
          image = { name: file.name, url: await localPhoto(file), alt: '' }
        }
      }
      if (!ref.current || localNamespace() !== scope) return
      if (note) {
        attach(note)
      }
      if (image) {
        photo(image)
        agree(false)
        include(true)
      }
    } catch {
      warn(
        t(
          'Choose one JPEG, PNG or WebP and one UTF-8 text or Markdown file up to 4,000 characters.',
          'Choisissez une image JPEG, PNG ou WebP et un fichier texte UTF-8 ou Markdown de 4 000 caractères maximum.',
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
          : documentDraft(input, kind, brief, campaign.platform, image)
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
        (!!picture && (!picture.alt.trim() || !consent)))) ||
    (step === 2 && !blank && sections.some((s) => !s.title.trim() || !s.body.trim()))
  return (
    <dialog
      ref={ref}
      className="guided-flow"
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
              accept=".png,.jpg,.jpeg,.webp,.txt,.md"
              onChange={(e) => {
                void read(Array.from(e.target.files || []))
                e.target.value = ''
              }}
            />
            {!picture && !source && <small>JPEG, PNG, WebP · TXT, Markdown</small>}
            {picture && (
              <>
                <div className="gw-line">
                  <img src={picture.url} alt="" />
                  {picture.name}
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
              <div className="gw-line">
                {source.name}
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
          </fieldset>
        )}
        {step === 1 && (
          <>
            <p>{t('Suggested from your brief.', 'Suggestions selon votre sujet.')}</p>
            {shown.map((k, i) => (
              <button key={k} className="gw-card" aria-pressed={kind === k} onClick={() => select(k)}>
                <img alt="" src={proof(k)} />
                <strong>
                  {labels[k]}
                  {!i && <small>{t('Suggested', 'Suggéré')}</small>}
                </strong>
                <span />
              </button>
            ))}
            <button onClick={() => show(true)}>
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
              {sections.length} sections <small>{labels[kind]}</small>
            </div>
            {sections.map((s, i) => (
              <div className="gw-section" key={i}>
                <span>{i + 1}</span>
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
              {writing && (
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
            <p>{notes}</p>
            {source && <small>{source.name}</small>}
            {!blank && (
              <ol>
                {sections.map((s, i) => (
                  <li key={i}>{s.title}</li>
                ))}
              </ol>
            )}
            {picture && !blank && (
              <label className="gw-check">
                <input type="checkbox" checked={cover} onChange={(e) => include(e.target.checked)} />
                {t('Use this photograph', 'Utiliser cette photo')}
              </label>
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
