import {useEffect,useState,useRef,type CSSProperties} from 'react'
import {ChevronDown} from 'lucide-react'
import { actorPlacement,placementLimit,stagePlacementAvailable,actorActionSpeed,backdrops, actionsForPresenter, presenterCameras, presenterMoves, presenterStyles, stageOptions, type Stage } from './validateStage'
import { cameraAvailable, cast, direct, localVoice, matchVoice, outfits, performances, setCast, setPresenterAction, setPresenterStyle, skinTones, slots, visibleCast, type Slot } from './characterDirection'
import { finishes } from '../characters/parts'
import { sceneVoices, voiceCurve, voiceAuditionRange, type SpeechAudition, type VoiceInput } from './voiceCurve'
import { slotLabel,type Slot as AudioSlot } from '../audioMix'
import './stageControls.css'

const french = {
  setting:['Atelier','Terrasse','Lanterne','Côte','Studio'],
  camera:['Plan large','Duo','Pip','Nori','Lanterne','Engrenages','Vue aérienne'],
  move:['Fixe','Avancer','Orbite','Travelling','Reculer'],
  palette:['Jour','Coucher de soleil','Crépuscule','Nuit'],
  light:['Éteint','Vacillant','Allumage','Allumé'],
  gear:['Bloqué','En rotation','Chute','Remontée','Au sol'],
  speaker:['Personne','Pip','Nori','Les deux'],
  action:['Repos','Marcher','Montrer','Tendre le bras','Réparer','Saluer','S’inquiéter','Célébrer','Regarder','Masquer'],
  mood:['Auto','Joyeux','Calme','Inquiet'],
  skin:['Foncé','Doré','Clair'],
  outfit:['Sarcelle','Corail','Or','Bleu marine'],
  performance:['Saluer','Présenter','Entrer en scène','Célébrer'],
}
const capitalise = (s:string) => s[0].toUpperCase()+s.slice(1)
type Props = { stage: Stage; change:(next:Stage)=>void; fr:boolean; duration?:number; audio?:VoiceInput }
type Choices<T extends string> = {
  label:string
  name?:string
  tone?:'character'|'action'|'voice'|'timing'|'appearance'
  value:T
  items:readonly T[]
  names:readonly string[]
  choose:(value:T)=>void
  available?:(value:T)=>boolean
}
function Choice<T extends string>({label,name,tone,value,items,names,choose,available}:Choices<T>) {
  return <label data-control-tone={tone} data-control-inactive={value==='hidden'||value==='none'||undefined}>{label}
    <select aria-label={name ?? label} value={value} onChange={e=>choose(e.target.value as T)}>
      {items.map((option,i)=>!available || available(option)
        ? <option key={option} value={option}>{names[i]}</option> : null)}
    </select>
  </label>
}

export function StageControls({stage,change,fr,duration=86400,audio}:Props) {
  const t=(en:string,frText:string)=>fr?frText:en
  const people = visibleCast(stage)
  const voices = audio && stage.speaker && stage.speaker!=='none' ? sceneVoices(audio,duration) : []
  const illustrated = stage.setting==='illustrated'
  const studio = stage.setting==='studio'||illustrated
  const edition = stage.pipLook?.edition??stage.pipLook?.finish
  const body = stage.castStyle==='body'
  const takeDuration=stage.takeDuration??duration
  const local=localVoice(stage,duration)
  const preview=useRef<SpeechAudition|undefined>(undefined)
  const [previewSlot,setPreviewSlot]=useState<AudioSlot>()
  function stopPreview(){
    preview.current?.stop();preview.current=undefined;setPreviewSlot(undefined)
  }
  useEffect(()=>{
    if(!previewSlot)return
    const id=setInterval(()=>{if(!preview.current?.active())stopPreview()},80)
    return ()=>clearInterval(id)
  },[previewSlot])
  useEffect(()=>()=>{
    preview.current?.stop();preview.current=undefined
  },[])
  // A different actor, cue, scene or ordinary film playback cancels the
  // audition without stopping any later playback graph.
  useEffect(()=>{stopPreview()},[stage.speaker,local.talkFrom,local.talkUntil,audio?.start,audio?.playing,duration])

  const coast = stage.setting==='coast'
  const name=(id:Slot)=>{
    const model=cast(stage,id)
    if(model==='robot')return capitalise(id)
    const look=stage[`${id}Look`]
    if(look)return look.name
    const duplicate=cast(stage,id==='pip'?'nori':'pip')===model
    return capitalise(model)+(duplicate ? id==='pip'?' 1':' 2' : '')
  }
  const choices=(field:'setting'|'camera'|'move'|'palette'|'gear'|'light'|'speaker',label:string)=>{
    const items = stageOptions[field]
    const names = items.map((v,i)=>{
      if(v==='pip'||v==='nori')return name(v)
      if(v==='pair'&&people.length<2)return t('Centre','Centré')
      return fr ? french[field][i] : capitalise(v)
    })
    const current=stage[field]??(field==='camera'?'pair':items[0])
    return <Choice label={label} tone={field==='speaker'?'voice':field==='move'?'action':field==='palette'?'appearance':undefined} value={current} items={items} names={names}
      available={value=>{
        if(field==='camera')return cameraAvailable(stage,value as NonNullable<Stage['camera']>)
        if(field==='speaker')return value==='both'?people.length===2:value==='none'||people.includes(value as Slot)
        return true
      }}
      choose={value=>{
        const next = {...stage,[field]:value}
        if(field==='setting'&&next.camera&&!cameraAvailable(next,next.camera))next.camera='pair'
        change(next)
      }}/>
  }
  function character(id:Slot) {
    if(edition&&id==='nori')return null
    const model=cast(stage,id)
    const actor = name(id)
    const look = stage[`${id}Look`]
    const mood=`${id}Mood` as const,skin=`${id}Skin` as const,outfit=`${id}Outfit` as const
    const update=(field:typeof mood|typeof skin|typeof outfit,value:string)=>change({...stage,[field]:value})
    const prefix=t('Character ','Personnage ')+(id==='pip'?'1':'2')
    const outfitColour=stage[outfit]??(model==='maya'?'teal':'gold')
    const skinColour=stage[skin]??(model==='maya'?'deep':'warm')
    return <div className="stage3d-role" key={id}>
      <div className="stage3d-pair">
        {look?<label data-control-tone="character">{prefix}<select aria-label={prefix} value="saved" onChange={e=>{
            if(e.target.value!=='saved')change(setCast(stage,id,e.target.value as NonNullable<Stage['pipModel']>))
          }}>
          <option value="saved">{look.name}</option>
          {!illustrated&&<option value="robot">{capitalise(id)} (robot)</option>}
          <option value="maya">Maya</option><option value="leo">Leo</option>
          {!edition&&(!illustrated||people.length>1)&&<option value="hidden">{t('Hidden','Masqué')}</option>}
        </select></label>:<Choice label={prefix} tone="character" items={stageOptions.pipModel} value={model}
          names={[capitalise(id)+' (robot)','Maya','Leo',t('Hidden','Masqué')]}
          available={value=>!illustrated||(value!=='robot'&&(value!=='hidden'||people.length>1||model==='hidden'))}
          choose={value=>change(setCast(stage,id,value))}/>}
        {stage.pipLook?.finish?<Choice label={t('Drawing style','Style graphique')} items={finishes}
          names={[t('Illustrated 2D','Illustration 2D'),t('Cinematic 3D','Cinéma 3D')]}
          value={stage.pipLook.finish} choose={finish=>change({...stage,pipLook:{...stage.pipLook!,finish}})}/>:
          edition?<Choice label={t('Character style','Style du personnage')} items={presenterStyles}
          names={[t('Full body rig','Corps animé'),t('Prop artwork','Illustration')]}
          value={stage.castStyle??'illustration'} choose={style=>change(setPresenterStyle(stage,style))}/>:
          model!=='hidden'&&<Choice label={'Action · '+actor} tone="action" name={model==='robot'?actor:'Action · '+actor}
          items={stageOptions.action} names={fr?french.action:stageOptions.action.map(capitalise)}
          value={stage[id]??'idle'} choose={value=>change({...stage,[id]:value})} available={v=>v!=='hide'}/>}
        {edition&&<Choice label={'Action · '+actor} tone="action" items={actionsForPresenter(stage.castStyle)}
          names={body
            ?[t('Walk and turn','Marcher et tourner'),t('Turn around','Faire un tour'),t('Stand and talk','Parler debout'),
              t('Greet','Saluer'),t('Explain and point','Expliquer et montrer'),t('Read a notebook','Lire un carnet'),
              t('Walk towards camera','Marcher vers la caméra'),t('Walk away from camera','S’éloigner de la caméra'),
              t('Walk towards camera and back','Aller-retour vers la caméra')]
            :[edition==='ada'?t('Draw a planet','Dessiner une planète'):t('Magic book','Livre magique'),
              t('Explain','Expliquer'),t('Relax','Se détendre'),t('Read','Lire'),t('Greet','Saluer')]}
          value={stage.pip??'idle'} choose={pip=>change(setPresenterAction(stage,pip))}/>}
      </div>
      {model!=='hidden'&&<label className="stage3d-speech-intensity stage3d-action-speed" data-control-tone="action">
        <span>{t('Action speed','Vitesse de l’action')} <output>{actorActionSpeed(stage,id).toFixed(2)}×</output></span>
        <input type="range" min={.75} max={1.5} step={.05} disabled={!(stage[id])||stage[id]==='idle'||stage[id]==='hide'}
          aria-label={t('Action speed','Vitesse de l’action')+' · '+actor}
          title={t('Retimes this actor’s chosen action only. Speech and scene duration stay unchanged. A slower action may end unfinished.','Modifie uniquement le rythme de l’action. La parole et la durée de scène restent inchangées. Une action ralentie peut rester inachevée.')}
          value={actorActionSpeed(stage,id)} style={{'--control-progress':(actorActionSpeed(stage,id)-.75)/.75*100+'%'} as CSSProperties} onChange={e=>{
            const next={...stage},key=`${id}ActionSpeed` as const,value=+e.target.value
            if(value===1)delete next[key]
            else next[key]=value
            change(next)
          }}/>
      </label>}
      {model!=='hidden'&&stagePlacementAvailable(stage)&&<details className="stage3d-extra stage3d-placement" data-control-tone="action">
        <summary>{t('Placement','Position')} · {actor}<ChevronDown className="stage3d-disclosure-chevron" aria-hidden="true" size={14}/></summary>
        {(['X','Z'] as const).map(axis=>{
          const key=`${id}${axis}` as const
          const value=axis==='X'?actorPlacement(stage,id).x:actorPlacement(stage,id).z
          const label=axis==='X'?t('Horizontal','Horizontal'):t('Depth','Profondeur')
          return <label className="stage3d-placement-field" key={axis}>
            <span>{label}<output>{value>0?'+':''}{value.toFixed(2)}</output></span>
            <input type="range" min={-placementLimit} max={placementLimit} step={.05} value={value} aria-label={prefix+' '+label.toLowerCase()}
              aria-valuetext={value.toFixed(2)+' '+t('stage units','unités de scène')}
              title={axis==='X'?t('Move sideways on the stage ground from the default mark.','Déplacez latéralement au sol depuis le repère initial.'):t('Move nearer or farther in the real 3D world, not by enlarging artwork.','Avancez ou reculez dans le monde 3D, sans agrandir l’illustration.')}
              style={{'--control-progress':(value+placementLimit)/(2*placementLimit)*100+'%'} as CSSProperties}
              onChange={e=>{const next={...stage},v=+e.target.value;if(v===0)delete next[key];else next[key]=v;change(next)}}/>
          </label>
        })}
        <button className="pe-btn stage3d-placement-reset" type="button" aria-label={t('Reset placement','Réinitialiser la position')+' · '+actor}
          disabled={!actorPlacement(stage,id).x&&!actorPlacement(stage,id).z} onClick={()=>{const next={...stage};delete next[`${id}X`];delete next[`${id}Z`];change(next)}}>{t('Reset','Réinitialiser')}</button>
      </details>}
      {body&&stage.pip==='walk'&&takeDuration<4.2&&<small>
        {t('Allow 4.2 seconds for the whole walk, or 7.5 seconds for the longer route.',
           'Prévoyez 4,2 s pour la marche complète ou 7,5 s pour le trajet long.')}
      </small>}
      {body&&stage.pip==='turn'&&takeDuration<3.4&&<small>
        {t('Allow 3.4 seconds for a full turn.','Prévoyez 3,4 s pour un tour complet.')}
      </small>}
      {body&&(stage.pip==='approach'||stage.pip==='depart')&&takeDuration<3.5&&<small>
        {t('Allow 3.5 seconds for the full walk.','Prévoyez 3,5 s pour le trajet complet.')}
      </small>}
      {body&&stage.pip==='roundTrip'&&takeDuration<8.5&&<small>
        {t('Allow 8.5 seconds to walk towards the camera and back.','Prévoyez 8,5 s pour l’aller-retour complet.')}
      </small>}
      {model!=='hidden'&&model!=='robot'&&<details className="stage3d-extra" data-control-tone="appearance">
        <summary>{t('Appearance','Apparence')} · {actor}
          <span aria-hidden="true" className="stage3d-swatches">
            {[skinTones[skinColour],edition&&outfitColour==='teal'?0x164432:outfits[outfitColour]].map(value=><i key={value} style={{background:'#'+value.toString(16).padStart(6,'0')}}/>)}
          </span>
          <ChevronDown className="stage3d-disclosure-chevron" aria-hidden="true" size={14}/>
        </summary>
        <div className="stage3d-pair">
          {(!edition||body)&&<Choice label="Expression" name={'Expression · '+actor} items={stageOptions.pipMood}
            names={fr?french.mood:stageOptions.pipMood.map(capitalise)} value={stage[mood]??'auto'} choose={v=>update(mood,v)}/>}
          <Choice label={t('Skin tone','Teint')} name={t('Skin tone','Teint')+' · '+actor} items={stageOptions.pipSkin}
            names={fr?french.skin:stageOptions.pipSkin.map(capitalise)} value={skinColour} choose={v=>update(skin,v)}/>
          <Choice label={t('Outfit','Tenue')} name={t('Outfit','Tenue')+' · '+actor} items={stageOptions.pipOutfit}
            names={stageOptions.pipOutfit.map((v,i)=>edition&&v==='teal'?t('Forest','Forêt'):fr?french.outfit[i]:capitalise(v))}
            value={outfitColour} choose={v=>update(outfit,v)}/>
        </div>
      </details>}
    </div>
  }
  function timing(key:'talkFrom'|'talkUntil',label:string) {
    return <label data-control-tone="timing">{label}
      <input type="number" min={0} max={duration} step="0.01" value={local[key]===undefined?'':+local[key].toFixed(3)}
        placeholder={key==='talkFrom'?'0':t('Scene end','Fin de scène')} onChange={e=>{
          const next={...local}
          if(!e.currentTarget.value)delete next[key]
          else {
            const n=Math.max(0,Math.min(duration,e.currentTarget.valueAsNumber))
            if(!Number.isFinite(n))return
            if(key==='talkFrom')next.talkFrom=Math.min(n,next.talkUntil??duration)
            else {
              if(next.talkFrom!==undefined)next.talkFrom=Math.min(next.talkFrom,duration)
              next.talkUntil=Math.max(n,next.talkFrom??0)
            }
          }
          change(next)
        }}/>
    </label>
  }
  const speechControls=people.length>0&&<>
      {choices('speaker',t('Lip sync','Parole'))}
      {stage.speaker&&stage.speaker!=='none'&&<>
        <div className="stage3d-pair">{timing('talkFrom',t('Speech in (s)','Début (s)'))}{timing('talkUntil',t('Speech out (s)','Fin (s)'))}</div>
        {audio&&voices.length>0&&<div className="stage3d-pair">
          {voices.map(({slot,segment})=><div className="stage3d-voice-actions" key={slot}><button type="button" data-access="audio.voice"
            className="stage3d-match pe-btn outline" data-control-tone="voice" data-voice-operation="match" aria-label={t('Match ','Synchroniser ')+slotLabel(slot,fr)}
            title={t('Match mouth movement to ','Synchroniser la bouche avec ')+slotLabel(slot,fr)} onClick={()=>{
              if(!audio.allow())return
              const cue=voiceCurve(segment,audio.start,duration)
              if(!cue)return audio.notify(t('No audible speech in this scene. Check the track or select another scene.',
                'Aucune parole audible dans cette scène. Vérifiez la piste ou changez de scène.'))
              change(matchVoice(stage,cue))
              audio.notify(t('Mouth movement matched to this scene.','Mouvement de la bouche synchronisé pour cette scène.'))
            }}>{t('Match voice','Synchroniser')}</button>
            {audio.audition&&<button type="button" className="stage3d-match pe-btn outline" data-control-tone="character" data-voice-operation="listen" data-access="audio.voice"
              aria-pressed={previewSlot===slot} disabled={audio.playing||!voiceAuditionRange(segment,audio.start,duration,local.talkFrom,local.talkUntil)}
              aria-label={(previewSlot===slot?t('Stop speech preview','Arrêter l’écoute'):t('Preview speech','Écouter la parole'))+' · '+slotLabel(slot,fr)}
              title={t('Listen only to this voice within the actor’s scene cue.','Écouter uniquement cette voix pendant la réplique dans la scène.')}
              onClick={()=>{
                if(previewSlot===slot){stopPreview();return}
                stopPreview()
                if(!audio.allow())return
                const range=voiceAuditionRange(segment,audio.start,duration,local.talkFrom,local.talkUntil)
                if(!range)return
                const lease=audio.audition?.(slot,range.from,range.until)
                if(!lease)return audio.notify(t('Cannot listen to this voice. Check preview mute, track volume and solo.','Impossible d’écouter cette voix. Vérifiez le son de l’aperçu, le volume et le solo.'))
                preview.current=lease;setPreviewSlot(slot)
              }}>{previewSlot===slot?t('Stop','Arrêter'):t('Listen','Écouter')}</button>}
          </div>)}
        </div>}
        <label className="stage3d-speech-intensity" data-control-tone="voice">
          <span>{t('Speech intensity','Intensité de la parole')} <output>{Math.round((stage.speechIntensity??1)*100)}%</output></span>
          <input type="range" aria-label={t('Speech intensity','Intensité de la parole')} title={t('Visual mouth movement only; does not change audio volume or speed.','Mouvement de la bouche uniquement, sans modifier le volume ni la vitesse.')}
            min={0} max={100} step={5} value={Math.round((stage.speechIntensity??1)*100)} style={{'--control-progress':(stage.speechIntensity??1)*100+'%'} as CSSProperties}
            onChange={e=>{const next={...stage},value=+e.target.value/100
              if(value===1)delete next.speechIntensity
              else next.speechIntensity=value
              change(next)}}/>
        </label>
        {stage.speechCurve?<small>{t('Match again after editing the audio.','Après le montage audio, relancez la synchronisation.')}</small>
          :!voices.length&&<small>{t('This animates the mouth. Add an audible voiceover to this scene in Audio.',
            'La bouche s’anime. Ajoutez une voix off audible à cette scène dans Audio.')}</small>}
      </>}
    </>
  return <div className={'stage3d-controls'+(illustrated?' stage3d-illustrated':'')}>
    {illustrated&&<>
      {slots.map(character)}
      {speechControls}
    </>}
    <Choice label={t('Stage framing','Cadrage de scène')} items={['full','left','right'] as const} value={stage.frame??'full'}
      names={fr?['Plein cadre','Moitié gauche','Moitié droite']:['Full frame','Left half','Right half']}
      choose={value=>{
        const next={...stage}
        if(value==='full')delete next.frame
        else next.frame=value
        change(next)
      }}/>
    {!edition&&<div className="stage3d-pair">{!illustrated&&choices('setting',t('Setting','Décor'))}{choices('palette',t('Time of day','Heure'))}</div>}
    {body&&<Choice label={t('Backdrop','Arrière-plan')} items={backdrops} value={stage.backdrop??'plain'}
      names={fr?['Studio','Atelier ensoleillé','Bureau en ville']:['Studio','Sunlit loft','City office']}
      choose={backdrop=>change({...stage,backdrop})}/>}
    {!edition&&studio&&people.length>0&&<label>{t('Quick direction','Mise en scène rapide')}
      <select value="" onChange={e=>change(direct(stage,e.target.value as typeof performances[number]))}>
        <option value="" disabled>{t('Action and camera…','Action et caméra…')}</option>
        {performances.map((v,i)=><option value={v} key={v}>{fr?french.performance[i]:['Wave hello','Give a talk','Walk on','Celebrate'][i]}</option>)}
      </select>
    </label>}
    {!coast&&!illustrated&&slots.map(character)}
    <div className="stage3d-pair">
      {edition?<><Choice label={t('Camera','Caméra')} items={presenterCameras}
        names={fr?['En pied','Plan moyen','Gros plan']:['Full body','Medium','Close-up']}
        value={stage.camera??'pair'} choose={camera=>change({...stage,camera})}/>
        <Choice label={t('Camera move','Déplacement')} items={presenterMoves}
          names={fr?['Fixe','Avancer','Reculer']:['Still','Move in','Pull back']}
          value={stage.move??'still'} choose={move=>change({...stage,move})}/>
      </>:<>{choices('camera',t('Camera','Caméra'))}{choices('move',t('Camera move','Déplacement'))}</>}
    </div>
    {!illustrated&&speechControls}
    {!studio&&<div className="stage3d-pair">
      {!coast&&choices('gear',t('Gear','Engrenage'))}
      {choices('light',t('Beacon','Feu'))}
      <label>{t('Wind','Vent')} · {Math.round((stage.wind??.25)*100)}%
        <input type="range" min={0} max={1} step={.01} value={stage.wind??.25}
          onChange={e=>change({...stage,wind:e.target.valueAsNumber})}/></label>
    </div>}
  </div>
}
