import { useEffect, useState } from 'react'
import { Bell, Camera, Files, Mic, ScreenShare } from 'lucide-react'
import { Dialog } from '../../ui/UI'
import { native, desktop, localNamespace } from '../../adapters/platform'
import {microphoneChoices} from '../video/recordingSetup'
import {preferredMicrophone,choosePreferredMicrophone} from '../video/inputPreference'
import { usePolicy } from '../../app/Policy'
import { DeviceRow } from './DeviceRow'
import './deviceStorage.css'
import './devicePermissions.css'

type Input = 'camera'|'microphone'|'notifications'
type State = PermissionState|'unavailable'|'unknown'
const devices:Input[]=['camera','microphone','notifications']
function supported(name:Input) {
  return window.isSecureContext && (name==='notifications' ? 'Notification' in window :
    typeof navigator.mediaDevices?.getUserMedia==='function')
}

// Read and watch only. Opening this page never asks for access to a device.
function useAccess(){
  const [states,render]=useState<Partial<Record<Input,State>>>({})
  const [version,refresh]=useState(0)
  useEffect(()=>{
    let live=true
    const stop: Array<()=>void>=[]
    const update=(name:Input,value:State)=>{
      if(live)render(previous=>({...previous,[name]:value}))
    }
    for(const name of devices)void (async()=>{
      if(!supported(name))return update(name,'unavailable')
      try{
        const status=await navigator.permissions.query({name:name as PermissionName})
        if(!live)return
        const read=()=>update(name,status.state)
        read()
        status.addEventListener('change',read)
        stop.push(()=>status.removeEventListener('change',read))
      }catch{
        if(name==='notifications')update(name,Notification.permission==='default'?'prompt':Notification.permission)
        else update(name,'unknown')
      }
    })()
    return ()=>{live=false;stop.forEach(remove=>remove())}
  },[version])
  return {states,refresh:()=>refresh(n=>n+1)}
}

export default function DevicePermissions({storage}:{storage:()=>void}){
  const {fr,can}=usePolicy()
  const {states,refresh}=useAccess()
  const [managing,manage]=useState(false)
  const [busy,wait]=useState(false)
  const [message,note]=useState('')
  const scope=localNamespace()
  const [inputs,setInputs]=useState<ReturnType<typeof microphoneChoices>>([])
  const [preferred,setPreferred]=useState(()=>preferredMicrophone(scope))
  useEffect(()=>{
    let live=true
    const media=navigator.mediaDevices
    if(states.microphone!=='granted'||!media?.enumerateDevices){setInputs([]);return}
    const load=async()=>{
      try{const choices=microphoneChoices(await media.enumerateDevices())
        if(live&&scope===localNamespace()){setInputs(choices);setPreferred(preferredMicrophone(scope))}
      }catch{if(live)setInputs([])}
    }
    void load();media.addEventListener('devicechange',load)
    return()=>{live=false;media.removeEventListener('devicechange',load)}
  },[scope,states.microphone])

  const t=(en:string,french:string)=>fr?french:en
  const labels:Record<State,string>={
    prompt:t('Ask first','Demander'),granted:t('Allowed','Autorisé'),denied:t('Blocked','Bloqué'),
    unavailable:t('Unavailable','Indisponible'),unknown:t('Check system settings','Vérifier les réglages système'),
  }
  async function request(name:Input){
    if(busy||states[name]!=='prompt')return
    wait(true)
    note('')
    try{
      if(name==='notifications'){
        if(await Notification.requestPermission()!=='granted')throw Error()
      }else{
        const stream=await navigator.mediaDevices.getUserMedia(name==='camera'?{video:true}:{audio:true})
        stream.getTracks().forEach(track=>track.stop())
      }
      note(t('Permission granted. No recording was made.','Accès accordé. Aucun enregistrement.'))
    }catch{
      note(t('Access was not granted. Check device permissions.','Accès refusé. Vérifiez les autorisations.'))
    }finally{
      refresh()
      wait(false)
    }
  }
  const entries=[
    ['microphone',Mic,t('Microphone','Microphone'),t('Record a voice-over','Enregistrer une voix off')],
    ['camera',Camera,t('Camera','Caméra'),t('Camera access for this app','Accès à la caméra pour cette application')],
    ['notifications',Bell,t('Notifications','Notifications'),t('Device alerts','Alertes de l’appareil')],
  ] as const
  return <section className="ds-settings ds-permissions">
    <h3>{t('Device permissions','Autorisations de l’appareil')}</h3>
    <div className="ds-box">
      {entries.map(([name,icon,title,description])=><DeviceRow key={name} icon={icon} title={title} note={description}>
        <small data-permission={name}>{states[name]?labels[states[name]]:'…'}</small>
        {states[name]==='prompt'&&<button className="sb" disabled={busy}
          aria-label={t('Request access to ','Demander l’accès à ')+title} onClick={()=>void request(name)}>
          {t('Request access','Demander l’accès')}
        </button>}
      </DeviceRow>)}
      {states.microphone==='granted'&&<DeviceRow icon={Mic} title={t('Preferred microphone','Microphone préféré')} note={t('Used when opening Voice Studio. No microphone activation.','Utilisé à l’ouverture du studio vocal, sans activation.')}>
        <select aria-label={t('Preferred microphone','Microphone préféré')} value={inputs.some(d=>d.id===preferred)?preferred:''} onChange={e=>{
          try{choosePreferredMicrophone(scope,e.target.value,inputs);setPreferred(e.target.value)}
          catch{note(t('The microphone is no longer available.','Le microphone n’est plus disponible.'))}
        }}>
          <option value="">{t('System microphone','Microphone système')}</option>
          {inputs.map((d,i)=><option key={d.id} value={d.id}>{d.label||t('Microphone','Microphone')+' '+(i+1)}</option>)}
        </select>
      </DeviceRow>}
      <DeviceRow icon={ScreenShare} title={t('Screen sharing','Partage d’écran')}
        note={t('Only the screen selected in the system chooser','Uniquement l’écran choisi dans le sélecteur système')}>
        <small>{typeof navigator.mediaDevices?.getDisplayMedia==='function'?
          t('Ask each time','Demander à chaque fois'):labels.unavailable}</small>
      </DeviceRow>
    </div>
    <p>{t('A microphone or camera request may briefly activate the device. Verso stops the test immediately without recording.',
      'La demande peut activer brièvement le micro ou la caméra. Verso arrête aussitôt le test sans enregistrement.')}</p>
    <h3>{t('System and folder access','Accès au système et aux dossiers')}</h3>
    <div className="ds-box">
      <DeviceRow icon={Files} title={t('Workspace files','Fichiers de l’espace')}
        note={can('assets.write')?t('Imports require your selection','Sélection explicite à chaque importation'):t('Read only','Lecture seule')}>
        <button className="sb" onClick={storage}>{t('Manage storage','Gérer le stockage')}</button>
      </DeviceRow>
      <DeviceRow title={t('Change or revoke access','Modifier ou révoquer l’accès')}
        note={native?t('Managed by your operating system','Géré par le système'):t('Managed by your browser','Géré par le navigateur')}>
        <button className="sb" onClick={()=>manage(true)}>{t('How to manage access','Gérer les accès')}</button>
        <button className="sb" disabled={busy} onClick={refresh}>{t('Refresh','Actualiser')}</button>
      </DeviceRow>
    </div>
    {message&&<p role="status">{message}</p>}
    {managing&&<Dialog title={t('Manage permissions','Gérer les autorisations')} closeLabel={t('Close','Fermer')} close={()=>manage(false)} width={440}>
      <div className="ds-dialog">
        {desktop?t('In your computer’s Privacy settings, choose Verso and review camera and microphone access. This app cannot change system grants.',
          'Dans les paramètres de confidentialité de votre ordinateur, choisissez Verso et vérifiez la caméra et le micro. Seul le système peut modifier les accès.'):
          native?t('Open Settings, Apps, Verso, then Permissions. Review alerts under Notifications.',
            'Ouvrez Paramètres, Applications, Verso, puis Autorisations. Vérifiez les alertes dans Notifications.'):
          t('Open site settings beside the browser address bar. Choose Allow, Ask or Block for this site. Some browsers require a reload.',
            'Ouvrez les paramètres du site à côté de la barre d’adresse. Choisissez Autoriser, Demander ou Bloquer. Actualisez la page si nécessaire.')}
        <footer><button className="sb dark" onClick={()=>{refresh();manage(false)}}>{t('Done','Terminé')}</button></footer>
      </div>
    </Dialog>}
  </section>
}
