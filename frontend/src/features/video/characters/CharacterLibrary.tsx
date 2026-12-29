import { useMemo, useState } from 'react'
import { ArrowLeft, Check, ChevronRight, Pause, PencilLine, Play, Plus, Trash2, UserRound } from 'lucide-react'
import { usePolicy } from '../../../app/Policy'
import { localNamespace } from '../../../adapters/platform'
import type { Stage } from '../stage3d/validateStage'
import { outfits, skinTones, visibleCast, type Slot } from '../stage3d/characterDirection'
import { type Character, type Finish, accessories, profiles, profileOf, facialHair, beardOf, finishOf, finishes, restyle, solo, validCharacter, parts, presenterParts, maxCharacters } from './parts'
import { characterAt, keyOf, presenters, remember, shelf, starters, wear } from './wardrobe'
import { names, presenterNames, words } from './labels'
import { Portrait } from './Portrait'

type Props={
  stage:Stage
  fr:boolean
  characters?:Character[]
  apply:(stage:Stage,characters:Character[]|undefined)=>boolean
  notify:(message:string)=>void
}
const groups={
  base:['Base','Corps'],hair:['Hair','Cheveux'],face:['Face','Visage'],clothes:['Clothing','Tenue'],
}
type Tab=keyof typeof groups
type Trait=keyof typeof words
const colour:Partial<Record<Trait,Record<string,number>>>={
  skin:skinTones,outfit:outfits,hairColor:{ink:0x2c1f38,chestnut:0x783c24,honey:0xe7a74b,silver:0xb8beca},
}
const tones={skin:Object.keys(skinTones),outfit:Object.keys(outfits)}
const options={...parts,...tones}
const soloOptions={...presenterParts,...tones}
const same=(a:Character,b:Character)=>keyOf(a)===keyOf(b)&&a.look.edition===b.look.edition&&a.look.finish===b.look.finish
const drawingStyles=['classic',...finishes] as const
const shoulderWidths=['maya','leo'] as const
function changeStyle(person:Character,style:'classic'|Finish):Character{
  if(style!=='classic')return restyle(person,style)
  const {finish,edition,accessory,profile,facialHair,...look}=person.look
  if(accessory==='hoops'||edition==='ada')look.earrings='gold'
  return {...person,look}
}
function localKey(){return localNamespace()+'.characters.v1'}
function stored(key:string):Character[]{
  try{
    const value=JSON.parse(localStorage.getItem(key)??'[]')
    return Array.isArray(value)?value.filter(validCharacter).slice(0,maxCharacters):[]
  }catch{return []}
}

export default function CharacterLibrary({stage,fr,characters,apply,notify}:Props){
  const rights=usePolicy()
  const t=(en:string,f:string)=>fr?f:en
  const [workspace]=useState(localKey)
  const [local]=useState(()=>stored(workspace))
  const library=useMemo(()=>shelf(characters,local),[local,characters])
  const [slot,setSlot]=useState<Slot>('pip')
  const [person,choose]=useState(()=>characterAt(stage,'pip')??starters[0])
  const [custom,edit]=useState(false)
  const [tab,select]=useState<Tab>('base')
  const [blank,base]=useState(false)
  const [motion,play]=useState(false)
  const [close,zoom]=useState(false)
  const [name,rename]=useState('')
  const [confirm,ask]=useState<'replace'|'remove'|'solo'>()
  const [warning,warn]=useState('')
  const blocked=(message:string)=>{warn(message);return false}
  const saved=library.some(c=>same(c,person))
  const premium=solo(person.look)
  const castStyle=!person.look.finish&&solo(stage.pipLook)?stage.castStyle??'illustration':'body'
  const body=premium?restyle(person,finishOf(person.look)):undefined
  const needsSolo=premium&&visibleCast(stage).includes('nori')
  const preview=person.look.name
  function clear(){ask(undefined);warn('')}
  function pick(next:Character){
    clear();choose(next);base(false);play(false);zoom(false)
  }
  function begin(fromBase:boolean){
    if(!rights.requireAccess('video.characters.build'))return
    clear()
    if(fromBase){
      const fresh={...starters[0].look}
      delete fresh.earrings
      choose({...starters[0],look:fresh})
    }
    // A scene can override the drawing style without changing the saved character's name.
    rename(!fromBase&&library.some(c=>keyOf(c)===keyOf(person))?preview:'')
    edit(true);select('base');base(fromBase);zoom(false);play(false)
  }
  function use(remove=false){
    const named=custom?{...person,look:{...person.look,name:name.trim()}}:person
    if(!rights.requireAccess('video.characters')||(custom||remove)&&!rights.requireAccess('video.characters.build'))return
    if(!validCharacter(named))return blocked(t('Give your character a name of 1 to 42 letters or symbols.','Donnez un nom de 1 à 42 caractères.'))
    if(workspace!==localKey())return blocked(t('Workspace changed. Reopen Characters.','Espace modifié. Rouvrez les personnages.'))
    const key=keyOf(named)
    if(custom&&[...starters,...presenters].some(c=>keyOf(c)===key))return blocked(t('Choose a name different from a starter.','Ce nom appartient à un modèle.'))
    const current=stored(workspace)
    if(remove&&confirm!=='remove'){ask('remove');return}
    if(!remove&&!confirm){
      if(custom&&shelf(current,characters).some(c=>keyOf(c)===key)){ask('replace');return}
      if(needsSolo){ask('solo');return}
    }
    const without=(c:Character)=>keyOf(c)!==key
    const carry=custom||saved
    const copy=remove?(characters??[]).filter(without):carry?remember(characters,named):characters
    if(carry&&!copy)return blocked(t('This project already has 48 characters. Remove one first.','Ce projet contient déjà 48 personnages. Retirez-en un.'))
    const localCopy=remove?current.filter(without):carry?remember(current,named):current
    if(!apply(remove?stage:wear(stage,slot,named),copy))return
    if(carry||remove){
      try{
        if(!localCopy)throw Error()
        localStorage.setItem(workspace,JSON.stringify(localCopy))
      }catch{notify(t('Only the project was updated. Device storage is full or unavailable.','Seul le projet a été mis à jour. Stockage local indisponible.'));return}
    }
    if(custom)notify(t(named.look.name+' saved to My characters.',named.look.name+' ajouté à Mes personnages.'))
  }
  function choices<T extends string>(label:string,values:readonly T[],titles:Record<T,string>,selected:T,change:(value:T)=>Character){
    return <div className="ch-field" role="group" aria-label={label}>
      <span>{label}</span>
      <div>{values.map(value=><button key={value} type="button" aria-pressed={value===selected} onClick={()=>{
        if(value===selected)return
        clear();base(false);choose(change(value))
      }}>{titles[value]}</button>)}</div>
    </div>
  }
  const category=(part:Trait)=>{
    const label=words[part][+fr]
    const picked=part==='skin'||part==='outfit'?person[part]:person.look[part]
    return <div className="ch-field" role="group" aria-label={label}>
      <span>{label}</span>
      <div>{(premium?soloOptions:options)[part].map(value=>{
        const hex=premium&&value==='teal'?0x164432:colour[part]?.[value]
        const title=premium&&presenterNames[value]||names[value]
        return <button key={value} type="button" aria-pressed={picked===value} onClick={()=>{
          clear()
          if(part!=='skin')base(false)
          choose(part==='skin'||part==='outfit'?{...person,[part]:value}:{...person,look:{...person.look,[part]:value}})
        }}>
          {hex&&<i style={{background:'#'+hex.toString(16).padStart(6,'0')}}/>}{title[+fr]}
        </button>
      })}</div>
    </div>
  }
  const cards=(list:Character[])=> <div className={list===presenters?'ch-grid ch-presenters':'ch-grid'}>
    {list.map((c,i)=><button type="button" key={keyOf(c)} aria-pressed={same(c,person)}
      className="ch-card" aria-label={c.look.name} onClick={()=>pick(c)}>
      <span style={{background:['#d7eae1','#ffe9c8','#f6d6c8','#d4e2f4','#ebdef6','#f7e1cd'][i%6]}}>
        <Portrait person={c} fr={fr} tile three={stage.setting!=='illustrated'} castStyle={castStyle}/>
        {same(c,person)&&<Check/>}
      </span>
      <strong>{c.look.name}</strong>
      {list===presenters&&<small>{castStyle==='body'?t('Walk and turn','Marcher et tourner'):
        c.look.edition==='ada'?t('Tablet and pen','Tablette et stylet'):t('Magic book','Livre magique')}</small>}
    </button>)}
  </div>
  const swap=(newSlot:Slot)=>{
    if(!custom)pick(characterAt(stage,newSlot)??starters[newSlot==='pip'?0:1])
    setSlot(newSlot)
  }
  const soloNotice=t('This replaces the cast in this scene with one presenter. Undo restores both roles.',
    'Cette scène accueillera un seul personnage. Annulez pour récupérer les deux rôles.')
  return <div className="ch-maker">
    <div className="ch-top">
      {custom?<button className="ch-back" aria-label={t('Back to characters','Retour aux personnages')} onClick={()=>{edit(false);pick(characterAt(stage,slot)??starters[0])}}><ArrowLeft/>{t('Characters','Personnages')}</button>
        :<span>{premium?preview:t('Add to','Ajouter à')}</span>}
      {premium||solo(stage.pipLook)?<strong>{t('Solo presenter','Présentation solo')}</strong>:<div className="ch-switch">
        {(['pip','nori'] as const).map((id,i)=><button key={id} aria-pressed={slot===id} onClick={()=>swap(id)}>
          {t('Character ','Rôle ')}{i+1}</button>)}
      </div>}
    </div>
    <div className="ch-columns">
      <div className="ch-figure">
        <div className="ch-canvas">
          <Portrait person={person} fr={fr} motion={motion} close={close} blank={blank} three={stage.setting!=='illustrated'} castStyle={castStyle}/>
        </div>
        <div className="ch-buttons">
          <button type="button" onClick={()=>zoom(!close)}><UserRound/>{close?t('Full body','En pied'):t('Face','Visage')}</button>
          <button type="button" onClick={()=>{
            if(!motion&&premium&&castStyle==='body')zoom(false)
            play(!motion)
          }}>{motion?<Pause/>:<Play/>}
            {motion?t('Pause','Pause'):premium?t('Try the action','Voir l’action'):t('Try a wave','Saluer')}</button>
        </div>
      </div>
      <div className="ch-custom">
        {custom?<><label className="ch-name">{t('Character name','Nom du personnage')}
          <input placeholder={t('e.g. Tom','Par ex. Tom')} type="text" value={name} onChange={e=>{clear();rename(e.target.value)}}/></label>
          <div className="ch-switch ch-tabs">{(Object.keys(groups) as Tab[]).map(k=>
            <button type="button" key={k} aria-pressed={k===tab} onClick={()=>{select(k);zoom(k==='face'||k==='hair');base(false)}}>
              {groups[k][+fr]}</button>)}</div>
          {tab==='base'&&<>
            {choices(t('Drawing style','Style graphique'),drawingStyles,{
              classic:t('Classic','Classique'),ink:t('Illustrated 2D','Illustration 2D'),portrait:t('Cinematic 3D','Cinéma 3D'),
            },premium?finishOf(person.look):'classic',style=>changeStyle(person,style))}
            {body&&choices(t('Shoulders','Épaules'),shoulderWidths,{
              maya:t('Narrow','Étroites'),leo:t('Broad','Larges'),
            },body.model,model=>({...body,model}))}
            {category('skin')}
            {!premium&&<label className="ch-blank"><input type="checkbox" checked={blank} onChange={e=>base(e.target.checked)}/>
              {t('Preview the blank face','Voir le visage vierge')}</label>}
            <p>{t('The face and clothes fit automatically as the character moves.','Les traits et vêtements suivent les mouvements du personnage.')}</p>
            <button onClick={()=>{base(false);select('hair');zoom(true)}}>{t('Choose hair','Choisir la coiffure')}<ChevronRight/></button></>}
          {tab==='hair'&&<>{category('hair')}{category('hairColor')}</>}
          {tab==='face'&&<>
            {body&&choices(t('Face shape','Forme du visage'),profiles,{
              soft:t('Soft','Doux'),defined:t('Defined','Anguleux'),
            },profileOf(body),profile=>({...body,look:{...body.look,profile}}))}
            {body&&choices(t('Facial hair','Pilosité'),facialHair,{
              smooth:t('None','Aucune'),stubble:t('Stubble','Barbe courte'),
            },beardOf(body),facialHair=>({...body,look:{...body.look,facialHair}}))}
            {body&&choices(t('Accessory','Accessoire'),accessories,{
              none:t('None','Aucun'),glasses:t('Glasses','Lunettes'),hoops:t('Hoops','Créoles'),
            },body.look.accessory??'none',accessory=>({...body,look:{...body.look,accessory}}))}
            {category('eyes')}{category('brows')}{category('nose')}{category('mouth')}
            {!premium&&<label className="ch-blank"><input type="checkbox" checked={!!person.look.earrings} onChange={e=>{
              const look={...person.look}
              if(e.target.checked)look.earrings='gold'
              else delete look.earrings
              clear()
              choose({...person,look})
            }}/>{t('Gold earrings','Boucles d’oreilles dorées')}</label>}</>}
          {tab==='clothes'&&<>{category('top')}{category('outfit')}{category('bottom')}{category('shoes')}</>}
        </>:<>
          <button className="ch-new" data-access="video.characters.build" onClick={()=>begin(true)}><Plus/>
            {t('Build your own character','Créer votre personnage')}<ChevronRight/></button>
          {library.length>0&&<><strong>{t('My characters','Mes personnages')}</strong>{cards(library)}</>}
          <strong>{t('Premium · Solo presenters','Premium · Présentation solo')}</strong>
          {cards(presenters)}
          <strong>{t('Classic · One or two characters','Classique · Un ou deux personnages')}</strong>
          {cards(starters)}
        </>}
      </div>
    </div>
    {warning&&<p role="alert">{warning}</p>}
    {confirm&&<p role="status">{confirm==='remove'?t('Remove this saved character from this project and workspace on this device? Existing scenes will stay as they are.',
      'Retirer ce personnage du projet et de l’espace sur cet appareil ? Les scènes restent intactes.'):
      <>{confirm==='replace'&&t('Update the saved character? Other scenes will keep their current look. ','Mettre à jour le personnage ? Les autres scènes resteront inchangées. ')}
      {needsSolo&&soloNotice}</>}</p>}
    <div className="ch-bottom">
      {confirm?<><button onClick={clear}>{t('Cancel','Annuler')}</button>
        <button className="ch-use" onClick={()=>use(confirm==='remove')}>{confirm==='remove'?t('Remove saved character','Retirer le personnage'):confirm==='solo'?t('Use solo','Utiliser en solo'):t('Update and use','Modifier et utiliser')}</button></>:
        custom?<><span>{name.trim()||t('New character','Nouveau personnage')}</span>
          {blank?<button className="ch-use" onClick={()=>base(false)}>{t('Show complete character','Voir le personnage')}</button>:
          <button data-access="video.characters.build" className="ch-use" onClick={()=>use()}><Check/>{t('Save and use','Enregistrer et utiliser')}</button>}</>:
        <>{saved&&<button data-access="video.characters.build" aria-label={t('Remove character','Retirer le personnage')} onClick={()=>use(true)}><Trash2/></button>}
          <button data-access="video.characters.build" onClick={()=>begin(false)}><PencilLine/>{t('Customise','Modifier')}</button>
          <button className="ch-use" onClick={()=>use()}><Check/>{t('Use ','Utiliser ')}{preview}</button></>}
    </div>
  </div>
}
