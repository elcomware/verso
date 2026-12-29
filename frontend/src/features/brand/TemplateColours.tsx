import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Palette, Pencil } from 'lucide-react'
import { usePolicy } from '../../app/Policy'
import { Dialog } from '../../ui/UI'
import type { KitData } from './Kits'
import { contrast, neutral, validBrand, type Brand } from './brand'
import './templateColours.css'

type Options = {
  brand:Brand|null
  enabled:boolean
  setEnabled:(yes:boolean)=>void
  edit:()=>void
}
const OptionsContext=createContext<Options>({brand:null,enabled:false,setEnabled:()=>{},edit:()=>{}})
export const useTemplateColours=()=>useContext(OptionsContext)
const read=(key:string)=>{
  try {return localStorage.getItem(key)!=='original'}catch{return true}
}
export function TemplateColourProvider({workspace,kits,notify,children}:{
  workspace:string;kits:KitData;notify:(s:string)=>void;children:ReactNode
}){
  const {fr,can}=usePolicy()
  const key='verso.template-colours.v1.'+workspace
  const [pref,change]=useState(()=>({key,value:read(key)}))
  const [opened,open]=useState(false)
  const brand=can('assets.read')?kits.data.brand:null
  const enabled=!!brand && (pref.key===key?pref.value:read(key))
  const values=useMemo<Options>(()=>({
    enabled,brand,
    setEnabled(value){
      change({key,value})
      try {localStorage.setItem(key,value?'brand':'original')}
      catch {notify(fr?'Choix temporaire. Stockage local indisponible.':'Local storage is unavailable. This choice lasts for this session.')}
    },
    edit:()=>open(true),
  }),[key,brand,enabled,fr])
  useEffect(()=>{
    const sync=(e:StorageEvent)=>{
      if(!e.key||e.key===key)change({key,value:read(key)})
    }
    window.addEventListener('storage',sync)
    return ()=>window.removeEventListener('storage',sync)
  },[key])
  return <OptionsContext.Provider value={values}>
    {children}
    {opened&&can('assets.write')&&can('assets.read')&&createPortal(
      <EditColours kits={kits} close={()=>open(false)} workspace={workspace}/>,document.body)}
  </OptionsContext.Provider>
}

const roles=['ink','paper','accent'] as const
export function BrandChoice({compact=false}:{compact?:boolean}){
  const {fr,can}=usePolicy()
  const {brand,enabled,setEnabled,edit}=useTemplateColours()
  const modify=can('assets.write')&&can('assets.read')
  if(!brand&&!modify)return null
  const label=fr?'Utiliser les couleurs de marque par défaut':'Use brand colours by default'
  const action=brand?(fr?'Modifier les couleurs de marque':'Edit brand colours'):(fr?'Définir mes couleurs':'Set brand colours')
  return <div className={'tc-choice'+(compact?' tc-compact':'')}>
    <label>
      <input type="checkbox" checked={enabled} aria-label={label} onChange={e=>{
        if(!brand)edit()
        else setEnabled(e.target.checked)
      }}/>
      {label}
    </label>
    <button type="button" disabled={!modify} title={action} aria-label={action} onClick={edit}>
      {brand?<><span className="tc-swatches">{roles.map(k=><i key={k} style={{backgroundColor:brand[k]}}/>)}</span>
        <span className="tc-name">{brand.name}</span>{modify&&<Pencil size={13}/>}</>:<><Palette size={15}/>{action}</>}
    </button>
  </div>
}

function EditColours({close,kits,workspace}:{close:()=>void;kits:KitData;workspace:string}){
  const {fr}=usePolicy(), t=(en:string,french:string)=>fr?french:en
  const {brand,setEnabled}=useTemplateColours()
  const [b,set]=useState<Brand>(()=>brand??{...neutral,name:t('My brand','Ma marque'),accent:'#08785f'})
  const [err,report]=useState('')
  const patch={...b,name:b.name.trim()}
  const ready=validBrand(patch)
  const labels=fr?['Encre','Papier','Accent']:['Ink','Paper','Accent']
  async function save(){
    if(!ready||kits.busy)return
    try{
      await kits.save({brand:patch})
      // Keep a matching extended Brand kits profile, including custom swatches.
      if(brand)try{
        const key='studio-brand-palette-v1-'+workspace
        const profile=JSON.parse(localStorage.getItem(key)??'null')
        if(profile?.brand&&Object.keys(brand).every(k=>profile.brand[k]===brand[k as keyof Brand])&&Array.isArray(profile.colors)){
          profile.colors=profile.colors.map((swatch:{role?:typeof roles[number]})=>
            swatch.role&&roles.includes(swatch.role)?{...swatch,hex:patch[swatch.role]}:swatch)
          if(profile.wordmark===brand.name)profile.wordmark=patch.name
          profile.brand=patch
          localStorage.setItem(key,JSON.stringify(profile))
        }
      }catch{setEnabled(true);report(t('Colours saved. Extended styles could not be updated here.','Couleurs enregistrées. Les styles supplémentaires n’ont pas été mis à jour.'));return}
      setEnabled(true)
      close()
    }catch(e){report(e instanceof Error?e.message:t('Could not save the colours.','Enregistrement impossible.'))}
  }
  return <Dialog title={t('Brand colours','Couleurs de marque')} width={440} close={close}>
    <form className="tc-form" onSubmit={e=>{e.preventDefault();void save()}}>
      <label>{t('Brand name','Nom de la marque')}
        <input data-access="action.brand.brand_name" maxLength={80} required value={b.name} onChange={e=>set({...b,name:e.target.value})}/></label>
      {roles.map((role,i)=><label key={role}>{labels[i]}
        <span>
          <input type="color" aria-label={labels[i]} value={/^#[a-f0-9]{6}$/i.test(b[role])?b[role]:'#000000'}
            onChange={e=>set({...b,[role]:e.target.value})}/>
          <input value={b[role]} maxLength={7} aria-label={labels[i]+' hex'} spellCheck={false}
            onChange={e=>set({...b,[role]:e.target.value})}/>
        </span>
      </label>)}
      {ready&&<div className="tc-proof" style={{background:b.paper,color:b.ink}}>
        <i style={{background:b.accent}}/>{b.name}
      </div>}
      {!ready?<small>{t('Enter a name and three six-digit hex colours.','Indiquez un nom et trois codes hexadécimaux à six chiffres.')}</small>:
        contrast(b.ink,b.paper)<4.5&&<small role="alert">{t('Low contrast. Try darker ink or lighter paper.','Contraste faible. Essayez une encre plus foncée ou un papier plus clair.')}</small>}
      <p>{t('Updates the default kit for new designs. Saved projects keep their colours.',
        'Actualise le kit par défaut. Les projets enregistrés conservent leurs couleurs.')}</p>
      {err&&<p role="alert">{err}</p>}
      <button className="sb dark" type="submit" disabled={kits.busy||!ready}>{t('Save and use colours','Enregistrer et appliquer')}</button>
    </form>
  </Dialog>
}
