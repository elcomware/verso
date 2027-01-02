import { InspectorFold, revealSetting } from '../editor/InspectorFold'
import { CaptionField } from './CaptionField'
import { reviseCaption } from './captionEdit'
import {captionFormattingFor,writeCaptionFormatting} from './manualCaptionFormatting'
import type { Piece } from '../planner/socialSchedule'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Copy, Plus, RotateCcw, Trash2, Image, MessageSquareText, ListChecks, Languages } from 'lucide-react'
import { copyForSize, sharedPatch } from '../projects/copyVariants'
import {
  channelFor,
  channels,
  maxTerms,
  validTerm,
  writeChannel,
  writingCount,
  type ApprovedTerm,
} from './copy'
import type { Page, Project } from '../projects/model'
import { CopyScope } from './CopyScope'
import './postCopy.css'

type Props = {
  studio?:ReactNode
  inspector?: {source:ReactNode}
  slide?: { page: Page; number: number; change: (patch: Partial<Page>) => void }
  version?: string
  onVersion?: (value:string) => void
  project: Project
  page: Page
  change: (patch: Partial<Page>) => void
  edit: (patch: Partial<Project>) => void
  notify: (message: string) => void
}

export function WritingCount({ text, channel, fr }: { text: string; channel?: string; fr: boolean }) {
  const { count, target, over } = writingCount(text, channel)
  return (
    <small className="post-count" data-over={over} lang={fr ? 'fr' : 'en'}>
      {channelFor(channel)?.name || 'Page'} · {count} / {target}{' '}
      {fr ? 'caractères · objectif Verso' : 'characters · Verso writing target'}
      {over && <b> · {fr ? 'Dépassé' : 'Over target'}</b>}
    </small>
  )
}

export function PostCopy({ studio, project, page, change, edit, notify, version, onVersion, slide, inspector }: Props) {
  const { locale: lang, format, approvedCopy: terms = [] } = project
  const fr = lang === 'fr'
  const [local, setLocal] = useState('')
  const selected = version ?? local
  const select = onVersion ?? setLocal
  const input = useRef<HTMLTextAreaElement>(null)
  const inStudio = Boolean(studio)
  useEffect(() => {
    if (inStudio) input.current?.focus()
  }, [inStudio])
  const channel = channelFor(selected)
  const copy = copyForSize(page, format, lang)
  const altPage = slide?.page ?? page
  const altCopy = copyForSize(altPage, format, lang)
  const changeAlt = slide?.change ?? change
  const variants = page.channelCaptions?.[lang]
  const custom = channel && variants?.[channel.id]
  const text = custom ?? copy.caption
  const scope = [project.id,page.id,lang,selected||format].join('/')
  const marks = captionFormattingFor(page,lang,format,channel?.id,text)
  function writeCaption(value:string,next?:Piece[]){
    try {
      const captionPatch=channel?writeChannel(page,lang,channel.id,value):sharedPatch(page,format,{[lang]:{...copy,caption:value}})
      const formatting=writeCaptionFormatting(page,lang,format,channel?.id,next)
      change({...captionPatch,...formatting})
    } catch {notify(fr?'Trop de versions de légende mises en forme.':'Too many formatted caption versions.')}
  }
  function write(field: 'caption' | 'alt', value: string) {
    if (field === 'alt') changeAlt(sharedPatch(altPage, format, { [lang]: { ...altCopy, alt: value } }))
    else writeCaption(value,reviseCaption({text,styles:marks},value).styles)
  }
  function insert(value: string) {
    const separator = text && !/\s$/.test(text) ? ' ' : ''
    const next = text + separator + value
    if (next.length > 4000)
      return notify(
        fr ? 'Raccourcissez la légende avant l’ajout.' : 'Shorten the caption before inserting.',
      )
    writeCaption(next,reviseCaption({text,styles:marks},next).styles)
    if(inspector && input.current)revealSetting(input.current)
    input.current?.focus()
    requestAnimationFrame(() => input.current?.setSelectionRange(next.length, next.length))
  }

  const versions = <>
    <label className="field">
      {fr ? 'Légende par réseau' : 'Caption version'} · {lang.toUpperCase()}
      <select data-access="action.publishing.caption_version" value={selected} onChange={(e) => select(e.currentTarget.value)}>
        <option value="">{fr ? 'Légende de la page' : 'Page caption'}</option>
        {channels.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
            {variants?.[id] !== undefined ? (fr ? ' · adaptée' : ' · custom') : ''}
          </option>
        ))}
      </select>
    </label>
    {channel && (
      <small>
        {fr
          ? 'Cette version est commune à tous les formats de la page.'
          : 'This channel version applies to all sizes of this page.'}
        {custom === undefined &&
          (fr ? ' Modifiez le texte pour l’adapter.' : ' Edit to create a version.')}
      </small>
    )}
  </>
  const caption = <>
    <CaptionField key={scope} field={input} fr={fr} labelClass="field"
      label={fr?'Légende de publication':'Post caption'} ariaLabel="Post caption"
      text={text} rows={5} maxLength={4000} network={channel?.id ?? project.platform}
      placeholder={fr ? "Écrivez le texte de votre publication…" : "Write the text to accompany this post…"}
      styles={marks} persisted
      change={draft=>writeCaption(draft.text,draft.styles)}/>
    <WritingCount text={text} channel={channel?.id ?? project.platform} fr={fr} />
  </>
  const scopeControls = <>
    {!channel && <CopyScope page={page} format={format} lang={lang} field="caption" change={change} />}
    {channel && custom !== undefined && (
      <button
        type="button"
        className="lineBtn"
        onClick={() => change({...writeChannel(page,lang,channel.id),...writeCaptionFormatting(page,lang,format,channel.id)})}
      >
        <RotateCcw />
        {fr ? 'Rétablir la légende de page' : 'Restore page caption'}
      </button>
    )}
  </>
  const approved = (
    <ApprovedTerms grouped={!!inspector||!!studio}
      terms={terms}
      fr={fr}
      insert={insert}
      save={(items) => edit({ approvedCopy: items.length ? items : undefined })}
    />
  )
  const description = <>
    <label className="field">
      {fr ? 'Texte alternatif' : 'Alternative text'}{slide && (fr ? ' · Diapositive ' : ' · Slide ') + slide.number}
      <textarea
        aria-label="Alternative text"
        rows={3}
        value={altCopy.alt}
        maxLength={600}
        onChange={(e) => write('alt', e.target.value)}
      />
    </label>
    <CopyScope page={altPage} format={format} lang={lang} field="alt" change={changeAlt} />
  </>
  const copyButton = (
    <button
      type="button"
      className="lineBtn"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          notify(fr ? 'Légende copiée' : 'Caption copied')
        } catch {
          notify(fr ? 'Sélectionnez la légende pour la copier.' : 'Select the caption to copy it.')
        }
      }}
    >
      <Copy />
      {fr ? 'Copier la légende' : 'Copy caption'}
    </button>
  )

  const stats=inspector && writingCount(text,channel?.id ?? project.platform)
  // The stand-alone caption sheet keeps its original linear form.
  return <div className="post-copy" lang={lang}>
    {studio ? <>
      {caption}
      <div className="wr-caption-actions">{copyButton}{studio}</div>
      {versions}{scopeControls}
      <InspectorFold title={fr?'Description de l’image':'Image description'} icon={Image}>{description}</InspectorFold>
      {approved}
    </> : inspector ? <>
      <InspectorFold title={fr?'Version de légende':'Caption version'} icon={Languages} summary={channel?.name ?? 'Page'}>
        {versions}
        {scopeControls}
      </InspectorFold>
      <InspectorFold title={fr?'Légende':'Caption'} icon={MessageSquareText} summary={stats && stats.count+' / '+stats.target}>
        {inspector.source}
        {caption}
        {copyButton}
      </InspectorFold>
      {approved}
      <InspectorFold title={fr?'Description de l’image':'Image description'} icon={Image}
        summary={slide ? (fr?'Diapositive ':'Slide ')+slide.number : altCopy.alt.trim()? (fr?'Prêt':'Ready') : (fr?'Ajouter':'Add')}>
        {description}
      </InspectorFold>
    </> : <>{versions}{caption}{scopeControls}{approved}{description}{copyButton}</>}
  </div>
}

function ApprovedTerms({
  grouped,
  terms,
  fr,
  insert,
  save,
}: {
  grouped: boolean
  terms: ApprovedTerm[]
  fr: boolean
  insert: (value: string) => void
  save: (items: ApprovedTerm[]) => void
}) {
  const [kind, choose] = useState<ApprovedTerm['kind']>('hashtag')
  const [draft, setDraft] = useState('')
  const [problem, report] = useState('')
  const options = {
    hashtag: [fr ? 'Mot-dièse' : 'Hashtag', '#Lomé'],
    mention: ['Mention', '@studio'],
    cta: [fr ? 'Appel à l’action' : 'Call to action', fr ? 'Réserver une place' : 'Reserve a place'],
    link: [fr ? 'Lien HTTPS' : 'HTTPS link', 'https://example.org'],
  }
  function approve() {
    const term = { kind, value: draft.trim() }
    if (!validTerm(term))
      return report((fr ? 'Format attendu, par exemple ' : 'Use a value such as ') + options[kind][1])
    if (terms.some((t) => t.value === term.value))
      return report(fr ? 'Déjà approuvé pour ce projet.' : 'Already approved for this project.')
    save([...terms, term])
    setDraft('')
    report('')
  }
  const entries = terms.map((t) => (
    <div key={t.value} className="post-term">
      <button
        type="button"
        aria-label={(fr ? 'Insérer ' : 'Insert ') + t.value}
        onClick={() => insert(t.value)}
      >
        <Plus /> <span>{t.value}</span>
      </button>
      <button
        type="button"
        aria-label={(fr ? 'Retirer ' : 'Remove ') + t.value}
        onClick={() => {
          save(terms.filter((other) => other !== t))
          report('')
        }}
      >
        <Trash2 />
      </button>
    </div>
  ))
  const title=fr ? 'Textes approuvés' : 'Approved copy'
  const contents=<>
      <small>
        {fr
          ? 'Disponibles sur toutes les pages de ce projet. Touchez un texte pour l’ajouter à la légende.'
          : 'Available on every page in this project. Select an item to append it to the caption.'}
      </small>
      {grouped && terms.length ? <div className="post-list">{entries}</div> : entries}
      {terms.length < maxTerms ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            approve()
          }}
        >
          <label className="field">
            {fr ? 'Type de texte' : 'Copy type'}
            <select
              value={kind}
              onChange={(e) => {
                choose(e.target.value as ApprovedTerm['kind'])
                report('')
              }}
            >
              {Object.entries(options).map(([key, [name]]) => (
                <option key={key} value={key}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            {options[kind][0]}
            <input
              type="text"
              autoComplete="off"
              placeholder={options[kind][1]}
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value)
                report('')
              }}
              maxLength={1024}
            />
          </label>
          <button type="submit" className="gold" disabled={!draft.trim()}>
            <Check />
            {fr ? 'Approuver pour réutilisation' : 'Approve for reuse'}
          </button>
        </form>
      ) : (
        <small>{fr ? 'Limite de 50 textes atteinte.' : 'All 50 spaces are used.'}</small>
      )}
      {problem && <p role="alert">{problem}</p>}
  </>
  return grouped
    ? <InspectorFold className="post-terms" title={title} icon={ListChecks} summary={terms.length}>{contents}</InspectorFold>
    : <details className="post-terms"><summary>{title} · {terms.length}</summary>{contents}</details>
}
