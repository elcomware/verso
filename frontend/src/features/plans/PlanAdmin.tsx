import { PlanAccess } from './PlanAccess'
import { catalogue, pathTo } from './catalogue'
import { createPortal } from 'react-dom'
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, History, RotateCcw, Settings2, X } from 'lucide-react'
import { families } from '../projects/model'
import { plans, type Matrix } from './plans'
import { studioFetch } from '../../adapters/platform'
import './planAdmin.css'

type Offer = { product: number; plan: number; price: number; annualMinor: number; currency: string }
type Policy = { matrix: Matrix; offers: Record<string, Offer> }
type Revision = {
  version: number
  actor: string
  published: string
  restored: number
  changes: string[]
}
type State = {
  draftIDs?: Record<string, Pick<Offer, 'product' | 'plan'>>
  version: number
  current: Policy
  history: Revision[]
  changes: string[]
}
const groups = [
  ['Editor', 'Éditeur', 'tool', 'control', 'assets', 'collection', 'agent','articles','books','wizard','videoRoot','ai','sync','stage','create','menu','artRoot','packs'],

  ['Limits', 'Limites', 'pages', 'video.scenes', 'queue', 'projects', 'export'],
  ['Publishing', 'Publication', 'publish', 'network'],
  ['Backgrounds', 'Fonds', 'background'],
  ['Packs', 'Packs', 'pack'],
  ['Annual offers', 'Offres annuelles'],
  ['History', 'Historique'],
  ['Artwork', 'Illustrations', 'art','object','photo','component','pattern','portrait','preset','graphic','shape'],
  ['Templates', 'Modèles','template'],
  ['Video & audio','Vidéo et audio','video','motion','audio'],
  ['Controls','Commandes','layer','view','page','block','action','option','format','editor','style','font','setting'],

]
const names: Record<string, string[]> = {
  'tool.graphics': ['Insert graphics', 'Insérer des graphiques'],
  'tool.templates': ['Template gallery', 'Galerie de modèles'],
  'control.size': ['Size overrides', 'Réglages par format'],
  'control.background': ['Background adjustments', 'Réglages du fond'],
  'assets.online': ['Online media', 'Médias en ligne'],
  'collection.editorial': ['Editorial layouts', 'Modèles éditoriaux'],
  'video.captions': ['Timed captions', 'Sous-titres minutés'],
  'video.audio': ['Add audio', 'Ajouter du son'],
  'publish.manual': ['Manual handoff', 'Partage manuel'],
  'publish.now': ['Post now', 'Publier maintenant'],
  'publish.schedule': ['Schedule handoffs', 'Programmer le partage'],
  'publish.automatic': ['Scheduled posting', 'Publication automatique'],
  'video.scenes': ['Scenes per video', 'Scènes par vidéo'],
  pages: ['Pages per design', 'Pages par création'],
  projects: ['Synced projects', 'Projets synchronisés'],
  queue: ['Pending deliveries', 'Envois en attente'],
  'export.pages': ['Pages per export', 'Pages par export'],
}
const quotas: Record<string, number> = { pages: 20, 'video.scenes': 150, 'export.pages': 20, projects: 100000, queue: 10000 }
const networks: Record<string, string> = {
  linkedin: 'LinkedIn',
  facebook: 'Facebook Pages',
  whatsapp: 'WhatsApp Status',
  youtube: 'YouTube',
  tiktok: 'TikTok',
}
async function request(body?: object): Promise<State> {
  const res = await studioFetch(
    '/api/account/policy',
    body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : { cache: 'no-store' },
  )
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || 'Plan settings unavailable.')
  return data
}
export function PlanAdmin({ close, refresh, quick }: { quick?:{fr:boolean}; close: () => void; refresh: () => Promise<boolean> }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [fr, language] = useState(quick?.fr??navigator.language.startsWith('fr'))
  const t = (en: string, french: string) => (fr ? french : en)
  const [state, setState] = useState<State>()
  const [draft, setDraft] = useState<Policy>()
  const [preview, setPreview] = useState<State>()
  const [restore, setRestore] = useState(0)
  const [confirmed, confirm] = useState(false)
  const [section, show] = useState(0)
  const [query, search] = useState('')
  const [offset, start] = useState(0)
  const pageSize=32
  const [busy, wait] = useState(false)
  const [error, alert] = useState('')
  const [offer, select] = useState('mini')
  const [notice, notify] = useState('')
  function reset() {
    setPreview(undefined)
    confirm(false)
    setRestore(0)
    alert('')
  }
  async function run(job: () => Promise<void>) {
    wait(true)
    alert('')
    notify('')
    try {
      await job()
    } catch (e) {
      alert(e instanceof Error ? e.message : String(e))
    } finally {
      wait(false)
    }
  }
  async function load() {
    const current = await request()
    setState(current)
    setDraft(current.current)
    reset()
  }
  useEffect(() => {
    const node = dialog.current
    node?.showModal()
    void run(load)
    return () => node?.close()
  }, [])
  function review(version = 0) {
    void run(async () => {
      const data = await request({
        base: state!.version,
        ...(version ? { restore: version } : { draft }),
        preview: true,
      })
      setRestore(version)
      setPreview(data)
      confirm(false)
    })
  }
  function publish() {
    if (!confirmed || !preview) return
    void run(async () => {
      const next = await request({
        base: state!.version,
        ...(restore ? { restore } : { draft: preview.current }),
        applyToExisting: true,
      })
      reset()
      await refresh()
      await load()
      notify(t('Published version ', 'Version publiée ') + next.version)
    })
  }
  function label(key: string) {
    const [group, item] = key.split('.')
    if (['mini', 'max', 'ultimate'].includes(key)) return key[0].toUpperCase() + key.slice(1)
    if (names[key]) return names[key][fr ? 1 : 0]
    if (group === 'background') return families[Number(item)]
    if (group === 'network') return networks[item] || item[0].toUpperCase() + item.slice(1)
    if (group === 'export') return item.toUpperCase()
    return catalogue.get(key)?.[fr?'fr':'en'] || item || key
  }
  function describe(change: string) {
    const parts = change.match(/^(free|mini|max|ultimate) · (.+)  (\d+) → (\d+)$/)
    if (!parts)
      return change
        .replace('Annual offer · ', t('Annual offer · ', 'Offre annuelle · '))
        .replace('Remove annual offer · ', t('Remove annual offer · ', 'Retirer l’offre · '))
    const [, tier, key, old, next] = parts
    const value = (v: string) => (quotas[key] ? v : v === '1' ? t('On', 'Oui') : t('Off', 'Non'))
    return (
      tier[0].toUpperCase() +
      tier.slice(1) +
      ' · ' +
      label(key) +
      ' · ' +
      value(old) +
      ' → ' +
      value(next)
    )
  }
  const selected = draft?.offers[offer]
  const suggested = state?.draftIDs?.[offer]
  const keys = Object.keys(draft?.matrix.free ?? {})
  const normal=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
  const term=normal(query.trim())
  const groupFor=(k:string)=>{
    if(k==='video.scenes')return 1
    if(k==='video'||k==='video.doodle'||k==='art.colour'||k==='art.illustrations')return 0
    const i=groups.findIndex(g=>g.slice(2).includes(k.split('.')[0]))
    return i===-1?10:i
  }
  const matches=keys.filter(k=>{
    if(!term)return groupFor(k)===section
    const r=catalogue.get(k)
    return normal([k,label(k),r?.en,r?.fr].join(' ')).includes(term)
  })
  function minimum(key:string,value:string){
    if(!draft||!value)return
    const matrix={...draft.matrix}
    for(const [i,p] of plans.entries()){
      const tier=p.toLowerCase()
      matrix[tier]={...matrix[tier],[key]:Number(i>=Number(value)-1)}
    }
    setDraft({...draft,matrix})
  }
  function updateOffer(next?: Offer) {
    const offers = { ...draft!.offers }
    if (next) offers[offer] = next
    else delete offers[offer]
    setDraft({ ...draft!, offers })
  }
  if(quick)return <PlanAccess
    fr={quick.fr} version={state?.version} original={state?.current.matrix} draft={draft?.matrix}
    update={matrix=>{if(draft){notify('');setDraft({...draft,matrix})}}}
    changes={preview?.changes.map(describe)} busy={busy} error={error} notice={notice} close={close}
    reload={()=>void run(load)} review={()=>review()} back={reset} confirmed={confirmed} confirm={confirm} save={publish}
  />
  return createPortal(
    <dialog
      className="policy-admin"
      aria-label={t('Plan settings', 'Gestion des offres')}
      ref={dialog}
      onCancel={(e) => {
        e.stopPropagation()
        e.preventDefault()
        if (!busy) close()
      }}
    >
      <header>
        <Settings2 />
        <h2>{t('Plan settings', 'Gestion des offres')}</h2>
        <small>v{state?.version ?? '…'}</small>
        <button onClick={() => language(!fr)}>{fr ? 'EN' : 'FR'}</button>
        <button aria-label={t('Close settings', 'Fermer')} disabled={busy} onClick={close}>
          <X size={18} />
        </button>
      </header>
      {!preview && (
        <nav aria-label={t('Policy sections', 'Sections')}>
          {groups.map((g, i) => (
            <button
              key={i}
              aria-pressed={section === i}
              onClick={() => {
                search('');start(0);show(i)
                alert('')
                notify('')
              }}
            >
              {i === 6 && <History size={14} />}
              {g[fr ? 1 : 0]}
            </button>
          ))}
        </nav>
      )}
      {!preview&&draft&&section!==5&&section!==6&&<div className="policy-search">
        <input type="search" value={query} onChange={e=>{search(e.target.value);start(0)}}
          aria-label={t('Search all permissions','Rechercher dans tous les droits')}
          placeholder={t('Search all…','Rechercher…')}/>
        <small>{matches.length?offset+1:0}–{Math.min(matches.length,offset+pageSize)} / {matches.length}</small>
        {matches.length>pageSize&&<>
          <button disabled={offset===0} aria-label={t('Previous','Précédent')} onClick={()=>start(offset-pageSize)}>‹</button>
          <button disabled={offset+pageSize>=matches.length} aria-label={t('Next','Suivant')} onClick={()=>start(offset+pageSize)}>›</button>
        </>}
      </div>}
      <section inert={busy} key={preview ? 'review' : section+'-'+offset}>
        {preview ? (
          <>
            <h3>
              {restore
                ? t('Restore version ', 'Rétablir la version ') + restore
                : t('Review changes', 'Vérifier les modifications')}
            </h3>
            <p>
              {t(
                'Changes apply on the next account check. Existing projects remain editable.',
                'Les changements prennent effet à la prochaine vérification. Les projets existants restent modifiables.',
              )}
            </p>
            <ul>
              {preview.changes.map((c) => (
                <li key={c}>{describe(c)}</li>
              ))}
            </ul>
            {Object.entries(preview.current.offers).map(([key, o]) => (
              <p key={key}>
                {label(key)} · {o.annualMinor} {o.currency} {t('minor units', 'unités mineures')} ·{' '}
                {o.product} / {o.plan} / {o.price}
              </p>
            ))}
            <label>
              <input type="checkbox" checked={confirmed} onChange={(e) => confirm(e.target.checked)} />
              {t(
                'Apply to existing subscribers as well as new accounts',
                'Appliquer aux abonnés actuels et aux nouveaux comptes',
              )}
            </label>
          </>
        ) : draft && state && section === 6 ? (
          state.history.map((v) => (
            <article key={v.version}>
              <strong>v{v.version}</strong> · {new Date(v.published).toLocaleString(fr ? 'fr' : 'en')}
              {v.version !== state.version && (
                <button disabled={busy} onClick={() => review(v.version)}>
                  <RotateCcw size={14} /> {t('Restore', 'Rétablir')} v{v.version}
                </button>
              )}
              <small>
                {v.actor}
                {v.restored ? ' · ' + t('Restored from ', 'Restauré depuis ') + 'v' + v.restored : ''}
              </small>
              {v.changes.map((c) => (
                <p key={c}>{describe(c)}</p>
              ))}
            </article>
          ))
        ) : draft && section === 5 ? (
          <div className="annual-fields">
            <p>
              {t(
                'Private mappings only. Saving a price never opens checkout or grants a licence.',
                'Correspondances privées. Enregistrer un tarif ne déclenche aucun paiement et ne délivre aucune licence.',
              )}
            </p>
            <label>
              {t('Plan or pack', 'Offre ou pack')}
              <select value={offer} onChange={(e) => select(e.target.value)}>
                {['mini', 'max', 'ultimate', ...keys.filter((k) => k.startsWith('pack.'))].map((k) => (
                  <option value={k} key={k}>
                    {label(k)}
                  </option>
                ))}
              </select>
            </label>
            {suggested && !selected && (
              <small>
                {t('Freemius draft', 'Brouillon Freemius')} · {suggested.product} / {suggested.plan} ·{' '}
                {t('Price pending', 'Tarif en attente')}
              </small>
            )}
            {selected ? (
              <>
                {(['product', 'plan', 'price', 'annualMinor'] as const).map((k, i) => (
                  <label key={k}>
                    {
                      [
                        t('Product ID', 'ID du produit'),
                        t('Plan ID', 'ID du forfait'),
                        t('Price ID', 'ID du tarif'),
                        t('Annual total in minor units', 'Total annuel en unités mineures'),
                      ][i]
                    }
                    <input
                      type="number"
                      min={1}
                      value={selected[k] || ''}
                      onChange={(e) => updateOffer({ ...selected, [k]: Number(e.target.value) })}
                    />
                  </label>
                ))}
                <label>
                  {t('Currency', 'Devise')}
                  <input
                    maxLength={3}
                    value={selected.currency}
                    onChange={(e) =>
                      updateOffer({ ...selected, currency: e.target.value.toUpperCase() })
                    }
                  />
                </label>
                <button onClick={() => updateOffer()}>{t('Remove mapping', 'Supprimer')}</button>
              </>
            ) : (
              <button
                onClick={() =>
                  updateOffer({
                    product: suggested?.product ?? 0,
                    plan: suggested?.plan ?? 0,
                    price: 0,
                    annualMinor: 0,
                    currency: '',
                  })
                }
              >
                {t('Add mapping', 'Ajouter')}
              </button>
            )}
          </div>
        ) : (
          draft && (
            <table>
              <thead>
                <tr>
                  <th>{term?t('Results','Résultats'):groups[section][fr ? 1 : 0]}</th>
                  {plans.map((p) => (
                    <th key={p}>{p}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {matches.slice(offset,offset+pageSize)
                  .map((k) => (
                    <tr key={k}>
                      <th scope="row"><span title={k}>{label(k)}</span>
                        {catalogue.get(k)?.parent&&<small>{label(catalogue.get(k)!.parent!)}</small>}
                        {!quotas[k]&&!['export.png','publish.manual','pack.Studio collection'].includes(k)&&
                          <select className="policy-min" aria-label={t('Set minimum plan for ','Offre minimale pour ')+label(k)}
                            value="" onChange={e=>minimum(k,e.target.value)}>
                            <option value="" disabled>{t('Set minimum…','Minimum…')}</option>
                            {plans.map((p,i)=><option key={p} value={i+1}>{p}</option>)}
                            <option value="5">{t('None','Aucune')}</option>
                          </select>}
                      </th>
                      {plans.map((p) => {
                        const tier = p.toLowerCase(),
                          row = draft.matrix[tier],
                          value = row[k]
                        const change = (n: number) =>
                          setDraft({ ...draft, matrix: { ...draft.matrix, [tier]: { ...row, [k]: n } } })
                        const title = p + ' · ' + label(k)
                        return (
                          <td key={p}>
                            <label className="plan-cell">
                              {quotas[k] ? (
                                <input
                                  type="number"
                                  aria-label={title}
                                  min={1}
                                  max={quotas[k]}
                                  value={value || ''}
                                  onChange={(e) => change(Number(e.target.value))}
                                />
                              ) : (
                                <input
                                  type="checkbox"
                                  aria-label={title}
                                  checked={value === 1}
                                  title={pathTo(k).slice(1).filter(parent=>row[parent]===0).map(label).join(' · ')||title}
                                  data-parent-blocked={pathTo(k).slice(1).some(parent=>row[parent]===0)||undefined}
                                  disabled={
                                    tier === 'free' &&
                                    ['export.png', 'publish.manual', 'pack.Studio collection'].includes(
                                      k,
                                    )
                                  }
                                  onChange={(e) => change(+e.target.checked)}
                                />
                              )}
                            </label>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
              </tbody>
            </table>
          )
        )}
      </section>
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <footer>
        {preview ? (
          <>
            <button disabled={busy} onClick={reset}>
              <ArrowLeft size={15} />
              {t('Back', 'Retour')}
            </button>
            <button disabled={!confirmed || busy} onClick={publish}>
              {t('Publish changes', 'Publier')}
            </button>
          </>
        ) : (
          <>
            <button disabled={busy} onClick={() => void run(load)}>
              {t('Reload', 'Recharger')}
            </button>
            <button disabled={busy || !draft} onClick={() => review()}>
              {t('Review changes', 'Vérifier les modifications')}
            </button>
          </>
        )}
      </footer>
    </dialog>,
    document.body,
  )
}
