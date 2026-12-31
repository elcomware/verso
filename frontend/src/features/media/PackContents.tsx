import { useState } from 'react'
import type { Entry, Installed } from '../../ports/creative'
import { choices } from '../animation/packMotion'

export function PackContents({ pack, fr }: { pack: Installed; fr: boolean }) {
  const [query, search] = useState('')
  if (!pack.assets.length) return null
  const t = (en: string, french: string) => fr ? french : en
  const motions = choices(pack)
  function capabilities({meta, component, capabilities, model}: Entry) {
    if (meta.type === 'model') return [
      t('Editable placement', 'Placement modifiable'),
      model && (model.rig ? t('Skinned', 'Avec squelette') : t('No skin', 'Sans squelette')),
      capabilities.includes('animate') ? t('Clip playback only', 'Clips en lecture seule') : t('Static mesh', 'Maillage fixe'),
    ].filter(Boolean).join(' · ')
    if (meta.type === 'sound') return t('Audio playback · editable mix', 'Lecture audio · mixage modifiable')
    if (component) {
      const supported = component.parts.filter(p=>['action','stage','transition'].includes(p.kind))
      return supported.length ? t('Editable motion','Animation modifiable') + ' · ' + supported.map(p=>p.kind).join(', ')
        : t('Source only · no playback adapter','Source seule · lecture non prise en charge')
    }
    if (meta.type === 'palette' || meta.type === 'typography') return t('Editable style','Style modifiable')
    const motion = motions.find(m=>m.asset.id === meta.id)
    if (motion) return motion.action ? t('2D parts · sampled keyframes','Éléments 2D · images clés échantillonnées')
      : t('Editable stroke timing','Durée des traits modifiable')
    return t('Static image','Image fixe')
  }
  const terms = query.toLowerCase().trim().split(/\s+/)
  const results = pack.assets.map(entry=>({entry, description:capabilities(entry)})).filter(({entry:{meta},description})=>{
    const text = [meta.names.en, meta.names.fr, ...meta.keywords.en, ...meta.keywords.fr,
      meta.category, meta.type, meta.role, meta.mime, description].join(' ').toLowerCase()
    return terms.every(term=>text.includes(term))
  })
  return <details>
    <summary>{t('Inspect assets','Examiner les ressources')} ({pack.assets.length})</summary>
    <label>{t('Name, format or capability','Nom, format ou capacité')}
      <input type="search" value={query} onChange={e=>search(e.target.value)}/>
    </label>
    {!results.length && <p role="status">{t('No matches','Aucun résultat')}</p>}
    {results.map(({entry:{meta, preview},description})=>
      <div key={meta.id}>
        {preview && <img loading="lazy" width="72" height="54" style={{objectFit:'contain'}} src={preview} alt=""/>}
        <span>{meta.names[fr?'fr':'en']} · {meta.mime}<br/><small>{description}</small></span>
      </div>)}
  </details>
}
