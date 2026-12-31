import { useState, useSyncExternalStore } from 'react'
import { chooseDisplay, displayOptions, scales, subscribeDisplay, type DisplayOptions } from './interfaceDisplay'

export type Language={value:string;change:(value:string)=>void}

export function LanguageChoice({fr,value,change}:Language&{fr:boolean}) {
  return <label>{fr?'Langue de l’application':'Display language'}
    <select value={value} onChange={e=>change(e.target.value)}>
      <option value="auto">{fr?'Selon la création':'Match design'}</option>
      <option value="en" lang="en">English</option>
      <option value="fr" lang="fr">Français</option>
    </select>
  </label>
}

export function InterfacePreferences({fr,language}:{fr:boolean;language?:Language}) {
  const t=(en:string,french:string)=>fr?french:en
  const value=useSyncExternalStore(subscribeDisplay,displayOptions)
  const [saved,save]=useState(true)
  function change(delta:Partial<DisplayOptions>){
    save(chooseDisplay({...value,...delta}))
  }
  return <section className="ws-display-prefs">
    <h2>Interface</h2>
    <label>{t('Display scale','Échelle d’affichage')}
      <select value={value.scale} onChange={e=>change({scale:Number(e.target.value)})}>
        {scales.map(s=><option key={s} value={s}>{s}%</option>)}
      </select>
    </label>
    <label>{t('Reduce motion','Réduire les animations')}
      <input type="checkbox" checked={value.motion} onChange={e=>change({motion:e.target.checked})}/>
    </label>
    <label>{t('Increase contrast','Augmenter le contraste')}
      <input type="checkbox" checked={value.contrast} onChange={e=>change({contrast:e.target.checked})}/>
    </label>
    {!saved&&<small role="status">{t('Applied for this session only.','Appliqué pour cette session uniquement.')}</small>}
    <h2>{t('Language and region','Langue et région')}</h2>
    {language&&<LanguageChoice {...language} fr={fr}/>}
  </section>
}
