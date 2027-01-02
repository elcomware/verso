import {useEffect,useState} from 'react'
import {geminiState,connectGemini,disconnectGemini,fishState,connectFish,disconnectFish,refreshFish,problemText} from './voices'
import type {Engine} from '../media/recordingLibrary'
import {Site} from './Site'

type Props={fr:boolean;choose:(engine:string)=>void;changed:()=>void;provider?:'gemini'|'fish'}
export function GeminiVoiceConnection({fr,choose,changed,provider='gemini'}:Props){
 const fish=provider==='fish'
 const name=fish?'Fish Audio':'Gemini'
 const brand=fish?'Fish Audio':'Google'
 const state=fish?fishState:geminiState
 const t=(en:string,french:string)=>fr?french:en
 const [open,show]=useState(false)
 const [account,setAccount]=useState<{available?:boolean;connected:boolean;engines:Engine[]}>()
 const [language,setLanguage]=useState<'en'|'fr'>(fr?'fr':'en')
 const [gender,setGender]=useState<'all'|'female'|'male'>('all')
 const [key,setKey]=useState('')
 const [eligible,setEligible]=useState(false)
 const [problem,report]=useState('')
 const [busy,wait]=useState(false)
 const visible=account?.engines.filter(v=>v.language===language&&(gender==='all'||v.gender===gender))??[]
 useEffect(()=>{
  if(!open)return
  let active=true
  setAccount(undefined);setEligible(false)
  state().then(v=>{if(active)setAccount(v)}).catch(()=>{if(active)report(t('Connection settings unavailable.','Paramètres de connexion indisponibles.'))})
  return ()=>{active=false}
 },[open,state])
 async function act(action:'connect'|'disconnect'|'refresh'){
  if(busy)return
  report('');wait(true)
  try{
   if(action==='connect'){if(fish)await connectFish(key.trim());else await connectGemini(key.trim(),eligible);setKey('');setEligible(false)}
   else if(action==='refresh')await refreshFish()
   else await (fish?disconnectFish:disconnectGemini)()
   setAccount(await state());changed()
  }catch(error){report(problemText(error instanceof Error?error.message:'',fr)??t('Could not update the '+brand+' connection.','Impossible de modifier la connexion '+brand+'.'));if(action==='refresh'){try{setAccount(await state());changed()}catch{}}}
  finally{wait(false)}
 }
 return <section className="gen-panel gen-online-panel">
  <button type="button" className="gen-premium-toggle" aria-expanded={open} onClick={()=>show(!open)}>
   {t('Expressive online voices · ','Voix expressives en ligne · ')+(fish?'Fish Audio':'Google Gemini')}
   <span>{open?t('Hide','Masquer'):t('Show','Afficher')}</span>
  </button>
  {open&&<>
   <small>{fish?t('Free audition for testing and development only. Fair-use limits and provider privacy terms apply; do not send confidential scripts. No paid model fallback.','Essai gratuit réservé aux tests et au développement. Limites d’usage et confidentialité du fournisseur ; aucun texte confidentiel. Aucun modèle payant de secours.'):t('Free quota may be available for approved adult professional use in eligible regions, subject to account limits. Paid billing may apply. Google may use free-tier text to improve its products. Do not send sensitive, personal or confidential text.','Un quota gratuit peut être disponible pour les usages professionnels adultes autorisés selon la région et le compte. Des frais peuvent s’appliquer. Google peut utiliser les textes gratuits pour améliorer ses produits. N’envoyez aucun texte sensible, personnel ou confidentiel.')}</small>
   <div className="gen-row"><Site fr={fr} url={fish?"https://docs.fish.audio/developer-guide/models-pricing/pricing-and-rate-limits":"https://aistudio.google.com/docs/pricing"}>{t('Pricing & quota','Tarifs et quota')}</Site><Site fr={fr} url={fish?"https://fish.audio/terms/":"https://aistudio.google.com/docs/terms"}>{t('Terms','Conditions')}</Site>{fish&&<Site fr={fr} url="https://fish.audio/privacy/">{t('Privacy','Confidentialité')}</Site>}</div>
   {!fish&&<small>{t('Not for pupil-facing or mixed-age applications. Google requires paid services in the EEA, Switzerland and UK; this optional preview does not enable those deployments.','Non destiné aux applications pour élèves ou publics mixtes. Google exige des services payants dans l’EEE, en Suisse et au Royaume-Uni ; cet aperçu ne permet pas ces déploiements.')}</small>}
   {problem&&<div className="gen-help" role="alert">{problem}</div>}
   {account&&!fish&&account.available!==true?<><div className="gen-help" role="status">{t('Google Gemini is disabled on this host. A reviewed adult professional deployment in an eligible region must enable it before you can connect.','Google Gemini est désactivé sur cet hôte. Un déploiement professionnel adulte vérifié dans une région autorisée doit l’activer avant toute connexion.')}</div><button type="button" disabled={busy} onClick={()=>void act('disconnect')}>{t('Remove saved Google key','Supprimer la clé Google enregistrée')}</button></>:account?.connected?<>
    <div className="gen-row"><label>{t('Script language','Langue du texte')}<select aria-label={t(name+' voice language','Langue de voix '+name)} value={language} onChange={e=>setLanguage(e.target.value as 'en'|'fr')}><option value="en">English</option><option value="fr">Français</option></select></label><label>{t('Voice','Voix')}<select aria-label={t(name+' voice gender','Genre de voix '+name)} value={gender} onChange={e=>setGender(e.target.value as typeof gender)}><option value="all">{t('All','Toutes')}</option><option value="female">{t('Female','Féminine')}</option><option value="male">{t('Male','Masculine')}</option></select></label></div>
    {!visible.length&&<small role="status">{t('No matching voices. Try another filter or refresh the catalogue.','Aucune voix correspondante. Changez le filtre ou actualisez le catalogue.')}</small>}
    {visible.map(v=><div className="gen-voice" key={v.id}><span><strong>{v.model}</strong><small>{v.gender==='female'?t('Female','Féminine'):v.gender==='male'?t('Male','Masculine'):t('Not specified','Non précisé')}</small></span>
      <button type="button" disabled={busy} onClick={()=>choose(v.id)}>{t('Select','Choisir')}</button></div>)}
    {fish&&<><small>{t('Only currently licensed, public catalogue voices are listed. Refresh after 30 minutes or restarting Verso.','Seules les voix publiques sous licence sont répertoriées. Actualisez après 30 minutes ou un redémarrage de Verso.')}</small><button type="button" disabled={busy} onClick={()=>void act('refresh')}>{t('Refresh licensed voices','Actualiser les voix sous licence')}</button></>}
    <small>{t('Select a voice and generate a short audition with your own explicit consent. No automatic paid previews.','Choisissez une voix puis créez un court extrait après consentement explicite. Aucun aperçu payant automatique.')}</small>
    <button type="button" disabled={busy} onClick={()=>void act('disconnect')}>{t('Disconnect '+brand,'Déconnecter '+brand)}</button>
   </>:account?<form onSubmit={e=>{e.preventDefault();void act('connect')}}>
    <label>{t(name+' API key','Clé API '+name)}<input type="password" autoComplete="off" spellCheck={false} maxLength={200} value={key} disabled={busy} onChange={e=>setKey(e.target.value)}/></label>
    <small>{fish?t('Use a dedicated scoped key (models:read and tts:write), with a $0.01 spend limit as a safeguard; preferably use an account without billing. Connecting checks metadata only. ','Utilisez une clé dédiée (models:read et tts:write) avec un plafond de 0,01 $ ; préférez un compte sans facturation. La connexion ne vérifie que les métadonnées. '):t('The key stays in a private file on this device and is sent only to Google. Connecting does not generate speech. ','La clé reste dans un fichier privé et n’est envoyée qu’à Google. La connexion ne génère pas de voix. ')}<Site fr={fr} url={fish?"https://docs.fish.audio/developer-guide/getting-started/api-keys-and-scopes":"https://aistudio.google.com/apikey"}>{t('Get a key','Obtenir une clé')}</Site></small>
    {!fish&&<label className="gen-check"><input type="checkbox" checked={eligible} disabled={busy} onChange={e=>setEligible(e.target.checked)}/>{t('I am 18 or older and use Google Gemini only for professional work in an eligible region.','J’ai au moins 18 ans et utilise Google Gemini uniquement à titre professionnel dans une région autorisée.')}</label>}
    <button type="submit" className="gen-main" disabled={busy||!key.trim()||(!fish&&!eligible)}>{busy?t('Checking…','Vérification…'):t('Connect '+brand,'Connecter '+brand)}</button>
   </form>:<small role="status">{t('Loading connection…','Chargement de la connexion…')}</small>}
  </>}
 </section>
}
