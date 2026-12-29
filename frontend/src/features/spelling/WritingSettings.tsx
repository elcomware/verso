import { useMemo, useRef, useState } from 'react'
import { Pencil, Trash2 } from 'lucide-react'
import { libraryPoints, maxPoints, pointKey, replacePoints, searchPoints, type Point } from '../../verso-agent/index.ts'
import { CategoryField, categoryLabel, statusLabel, usePointFilters } from './PointFields'
import { read, storeDraft } from '../wizard/storage'
import { checkKey, maxWords, savePreference, saveWords, term } from './remembered'
import { useDictionary, usePreference } from './preferences'
import type { Language } from './words'
import './writing-settings.css'

type Props = { workspace: string; fr: boolean }
type Text = (en: string, fr: string) => string
type Pane = { workspace: string; lang: Language; t: Text }
const failure = (t: Text) => t('Could not save. Check device storage or reopen Writing to load newer changes.',
  'Échec de l’enregistrement. Vérifiez le stockage ou rouvrez Rédaction pour charger les dernières modifications.')

export default function WritingSettings({ workspace, fr }: Props) {
  const t: Text = (english, french) => fr ? french : english
  const [lang, select] = useState<Language>(fr ? 'fr' : 'en')
  const [failed, warn] = useState(false)
  const key = checkKey(workspace)
  const current = usePreference(key)
  return <div className="ws-pane vs-writing">
    <h2>{t('Writing preferences', 'Préférences de rédaction')}</h2>
    <p>{t('Saved on this device for this workspace only.', 'Ces réglages restent sur cet appareil, dans cet espace uniquement.')}</p>
    <label className="vs-enable">
      <input type="checkbox" checked={current !== 'off'} disabled={current === undefined}
        onChange={e => warn(!savePreference(key, e.target.checked ? null : 'off', current))} />
      {t('Enable spelling (F7) and grammar suggestions by default', 'Activer l’orthographe (F7) et les suggestions grammaticales par défaut')}
    </label>
    {(current === undefined || failed) && <p role="alert">{failure(t)}</p>}
    <label className="vs-language">{t('Manage entries in', 'Gérer les entrées en')}
      <select value={lang} onChange={e => select(e.target.value as Language)}>
        <option value="en">English</option><option value="fr">Français</option>
      </select>
    </label>
    <Words key={'words-'+lang} workspace={workspace} lang={lang} t={t}/>
    <Points key={'points-'+lang} workspace={workspace} lang={lang} t={t}/>
  </div>
}

function Actions({ text, edit, remove, t }: {text: string; edit: () => void; remove: () => void; t: Text}) {
  const update = t('Edit ', 'Modifier ') + text
  const forget = t('Forget ', 'Oublier ') + text
  return <>
    <button className="sb" title={update} aria-label={update} onClick={edit}><Pencil size={15}/></button>
    <button className="sb" title={forget} aria-label={forget} onClick={remove}><Trash2 size={15}/></button>
  </>
}

function Words({ workspace, lang, t }: Pane) {
  const { key, raw, words, failed } = useDictionary(workspace, lang)
  const [value, setValue] = useState('')
  const [original, edit] = useState('')
  const [query, search] = useState('')
  const [error, warn] = useState('')
  const [confirm, ask] = useState<string | null>(null)
  const field = useRef<HTMLInputElement>(null)
  const sorted = useMemo(() => [...words].sort(new Intl.Collator(lang).compare), [words, lang])
  const results = sorted.filter(w => w.includes(query.trim().normalize('NFC').toLowerCase().replace(/[’ʼ]/g, "'")))
  function reset(next = '') {
    setValue(next); edit(next); warn(''); ask(null)
    field.current?.focus()
  }
  function save(next: string[]) {
    if (next.length > maxWords) return warn(t('Remove a word first.', 'Retirez d’abord un mot.'))
    if (!saveWords(key, next, raw)) return warn(failure(t))
    reset(); search('')
  }
  function add() {
    const word = term(value)
    if (!word) return warn(t('Use one word of 2–48 letters. Hyphens and apostrophes are allowed.',
      'Saisissez un mot de 2 à 48 lettres. Les traits d’union et apostrophes sont acceptés.'))
    if (original && !words.includes(original)) return warn(failure(t))
    if (word !== original && words.includes(word)) return warn(t('Word already saved.', 'Ce mot est déjà enregistré.'))
    save([...words.filter(w => w !== original), word])
  }
  return <section>
    <h2>{t('Workspace dictionary', 'Dictionnaire de l’espace')} <small>{words.length} / {maxWords}</small></h2>
    <p>{t('Accept names and specialist terms in spelling and grammar checks. Capitalisation is ignored.',
      'Acceptez les noms propres et termes spécialisés lors de la vérification. Les majuscules sont ignorées.')}</p>
    {failed ? <p role="alert">{t('Cannot read this dictionary. Saved data is unchanged.', 'Lecture impossible. Le dictionnaire est inchangé.')}</p> : <>
      <form onSubmit={e => {e.preventDefault(); add()}}>
        <input ref={field} aria-label={t('Dictionary word', 'Mot du dictionnaire')} lang={lang} autoComplete="off" maxLength={128}
          value={value} placeholder={t('Name or term', 'Nom ou terme')} onChange={e => { setValue(e.target.value); warn('') }}/>
        <button className="sb dark" disabled={!value.trim()}>{original ? t('Save word','Enregistrer') : t('Add word', 'Ajouter')}</button>
        {original && <button className="sb" type="button" onClick={() => reset()}>{t('Cancel','Annuler')}</button>}
      </form>
      {!!error && <p role="alert">{error}</p>}
      {(query || words.length > 10) && <input type="search" placeholder={t('Find a word', 'Rechercher un mot')}
        aria-label={t('Find a word', 'Rechercher un mot')} value={query} onChange={e => search(e.target.value)}/>}
      {!!words.length && <>
        <ul>{results.map(word => <li key={word}>
          <span lang={lang}>{word}</span>
          <Actions text={word} edit={() => reset(word)} remove={() => save(words.filter(w => w !== word))} t={t}/>
        </li>)}</ul>
        {!results.length && <p role="status">{t('No matching words.', 'Aucun mot trouvé.')}</p>}
        {confirm ? <div className="vs-reset" role="group">
          <strong>{lang === 'fr' ? t('Clear all French words?', 'Effacer tous les mots français ?') :
            t('Clear all English words?', 'Effacer tous les mots anglais ?')}</strong>
          <button className="sb" autoFocus onClick={() => ask(null)}>{t('Cancel','Annuler')}</button>
          <button className="sb" onClick={() => {
            if (confirm === raw) save([])
            else { ask(null); warn(failure(t)) }
          }}>{t('Confirm clear','Confirmer')}</button>
        </div> : <button className="sb" onClick={() => ask(raw ?? null)}>{t('Clear dictionary','Vider le dictionnaire')}</button>}
      </>}
    </>}
  </section>
}

function Points({ workspace, lang, t }: Pane) {
  // Reuse the wizard’s revision check to avoid overwriting a brief in another tab.
  const [saved, load] = useState(() => read(workspace, lang))
  const [value, setValue] = useState('')
  const [source, setSource] = useState('')
  const [category, choose] = useState<Point['category']>('fact')
  const [original, edit] = useState<Point>()
  const [error, warn] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const { state, text, failed } = saved
  const facts = useMemo(() => libraryPoints(state.prefs.facts), [state.prefs.facts])
  const local = facts.filter(f => f.lang === lang)
  const filters = usePointFilters(t,true)
  const results = searchPoints(local, filters.query, filters.category).filter(f => !filters.status || f.status === filters.status)

  function reset(row?: Point) {
    edit(row); setValue(row?.text ?? ''); setSource(row?.source ?? ''); choose(row?.category ?? 'fact'); warn('')
    field.current?.focus()
  }
  function save(next: Point[]) {
    const changed = replacePoints(state,next)
    const result = storeDraft(workspace, changed, text)
    if ('error' in result) { warn(failure(t)); return false }
    load({state:changed, text:result.text, failed:false})
    warn('')
    return true
  }
  function submit(status:Point['status']) {
    const point = value.trim()
    if (!point) return
    const next = facts.filter(f => f !== original)
    if (next.some(f => f.lang === lang && pointKey(f.text) === pointKey(point)))
      return warn(t('Point already saved.', 'Ce point est déjà enregistré.'))
    if (next.length >= maxPoints) return warn(t('Remove a point first. Both languages share the 30 places.',
      'Retirez d’abord un point. La limite de 30 vaut pour les deux langues.'))
    const entry = {lang, text:point, category, status, ...(source.trim() ? {source:source.trim()} : {})}
    if (save([entry,...next])) { reset(); filters.reset() }
  }
  return <section className="vs-points">
    <h2>{t('Point library','Bibliothèque de points')} <small>{facts.length} / {maxPoints}</small></h2>
    <p>{t('Save a point for review or approve it for use in the wizard. Only the text you select goes into a brief. Sources stay private.',
      'Enregistrez un point à vérifier ou approuvez-le pour l’assistant. Seul le texte sélectionné est repris. Les sources restent privées.')}</p>
    {failed ? <p role="alert">{t('Cannot read saved points.', 'Impossible de lire les points enregistrés.')}</p> : <>
      <form onSubmit={e => {e.preventDefault(); submit('pending')}}>
        <input ref={field} lang={lang} value={value} autoComplete="off" aria-label={t('Reusable point','Point à réutiliser')}
          placeholder={t('Text to reuse','Texte à réutiliser')} maxLength={220} onChange={e => setValue(e.target.value)}/>
        <CategoryField t={t} value={category} set={choose}/>
        <input value={source} autoComplete="off" aria-label="Source" placeholder={t('Source (optional)','Source (facultative)')}
          maxLength={160} onChange={e => setSource(e.target.value)}/>
        <div>
          <button className="sb" disabled={!value.trim()}>{t('Save for review','Enregistrer pour vérification')}</button>
          <button className="sb dark" type="button" disabled={!value.trim()} onClick={()=>submit('approved')}>{t('Approve point','Approuver')}</button>
          {original && <button className="sb" type="button" onClick={() => reset()}>{t('Cancel','Annuler')}</button>}
        </div>
      </form>
      {!!error && <p role="alert">{error}</p>}
      {!!local.length && <>
        {filters.fields}
        <ul>{results.map(f => {
          const approved = f.status === 'approved'
          const action = approved ? t('Revoke','Révoquer') : t('Approve','Approuver')
          return <li key={f.text}>
            <span>
              <small><b data-status={f.status}>{statusLabel(t,f.status)}</b> · {categoryLabel(t,f.category)}</small>
              <span lang={lang}>{f.text}</span>
              {f.source && <small>{f.source}</small>}
            </span>
            <div>
              <button className="sb" disabled={!!original} aria-label={action+' '+f.text} onClick={()=>
                save(facts.map(row => row === f ? {...row,status: approved ? 'revoked' : 'approved'} : row))}>{action}</button>
              <Actions text={f.text} edit={() => reset(f)} remove={() => {
                if(save(facts.filter(row => row !== f)) && original) reset()
              }} t={t}/>
            </div>
          </li>
        })}</ul>
        {!results.length && <p role="status">{t('No matching points.', 'Aucun point trouvé.')}</p>}
        <p>{t('Revoking a point stops future use. Existing drafts keep their text.',
          'Révoquer un point empêche sa réutilisation. Le texte des brouillons est conservé.')}</p>
      </>}
    </>}
  </section>
}
