import { ConfirmSignOut } from '../accounts/ConfirmSignOut'
import { afterWelcome } from '../accounts/welcomeRoute'
import { returnToStart } from '../accounts/returnToStart'
import { usePolicy } from '../../app/Policy'
import { ArrowLeft, ArrowRight, CheckCircle2, CircleAlert, Monitor, RefreshCw, Server } from 'lucide-react'
import { accountText, type AccountMessage } from '../accounts/accountMessages'
import { features } from '../../app/release'
import { DriveBackups } from '../drive/DriveBackups'
import { useEffect, useRef, useState } from 'react'
import google from '../../ui/marks/google.svg?inline'
import drive from '../../ui/marks/drive.svg?inline'
import { ExternalLink } from 'lucide-react'
import type { Status } from '../plans/Billing'
import { googleAuthAddress, openGoogle, studioFetch } from '../../adapters/platform'
import { closeOtherReviews } from '../review/reviewPreviews'
import { DriveDisconnect, DriveSettings } from '../drive/DriveSettings'
import { DriveFiles } from '../drive/DriveFiles'
import './googleAccount.css'

type Connection = { enabled: boolean; linked: boolean; drive: boolean; local?: boolean }
type Mode = 'login' | 'link' | 'drive'
export type WelcomeFlow = 'login'|'waiting'|'code'|'expired'|'limit'|'denied'|'failed'|'server'|'servererror'
type Props = {
  status: Status
  fr: boolean
  save: () => Promise<void>
  welcome?: boolean
  onFlow?: (state: WelcomeFlow) => void
  onBusy?: (busy:boolean)=>void
  onLocal?: () => void
  workspace?: string
  projects?:import('../projects/model').Summary[]
  driveOnly?:boolean
  openProfile?:()=>void
}

export function GoogleAccount(props: Props) {
  return features.google ? <GoogleControls {...props} /> : null
}

const base = '/api/account/google/'
function post(path: string, body: object = {}) {
  return studioFetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}
function changeProfile(destination: '' | '#home' | '#settings') {
  closeOtherReviews()
  const query = new URLSearchParams(location.search)
  query.delete('start')
  const next = destination==='#home' ? afterWelcome() : {
    state: destination==='#settings' ? {versoSettings:'Account'} : null, hash:destination,
  }
  history.replaceState(destination==='#home'?{...next.state,versoOpening:true}:next.state, '', location.pathname + (query.size ? '?' + query : '') + next.hash)
  location.reload()
}

function GoogleControls({ status, fr, save, welcome, workspace, onFlow,onBusy,onLocal,driveOnly,openProfile,projects }: Props) {
  const rights=usePolicy()
  const tr=(en:string,french:string)=>fr?french:en
  const local = status.localGoogle === true
  const configured=local||!!status.accountEnabled
  const [confirming,ask]=useState(false)
  const [retry,again]=useState(0)
  const [address,editAddress]=useState(status.server ?? '')
  const [setup,editServer]=useState(false)
  const [serverError,invalid]=useState(false)
  const googleOnly = local || status.googleOnly === true
  const signed = local ? !!status.localProfile : !!status.signedIn
  const canEditServer = status.editableServer && !signed && !local
  const t = accountText(fr)
  const [info, set] = useState<Connection>()
  const [challenge, prompt] = useState<{ mode: Mode; url: string }>()
  const [code, enter] = useState('')
  const [error, warn] = useState<AccountMessage | ''>('')
  const [busy, block] = useState(false)
  const [opened, show] = useState(false)
  const [leaving, confirm] = useState(false)
  const working = useRef(false)
  const owner = local ? signed : status.workspace?.role === 'owner'
  const mounted = useRef(true)
  const pending = useRef(false)
  const flow:WelcomeFlow = setup?(serverError?'servererror':'server'):challenge?(local?'waiting':'code'):
    error==='expired'?'expired':error==='noSlots'?'limit':error==='rejected'?'denied':error?'failed':'login'
  useEffect(()=>onFlow?.(flow),[flow,onFlow])
  useEffect(()=>{onBusy?.(busy);return ()=>onBusy?.(false)},[busy,onBusy])
  function enterWorkspace(){
    changeProfile(!welcome || (!googleOnly && location.hash==='#settings') ? '#settings' : '#home')
  }
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      if (pending.current) {
        pending.current = false
        void post(base + 'cancel').catch(() => {})
      }
    }
  }, [])
  const disabled = local ? 'disabledLocal' : 'disabledHosted'
  async function connection() {
    if(!configured)return {enabled:false,linked:false,drive:false}
    const r = await studioFetch(base + 'status', { cache: 'no-store' })
    if (!r.ok) throw Error()
    const result = (await r.json()) as Connection
    if ((result.local === true) !== local) throw Error()
    return { ...result, drive: features.drive && result.drive }
  }
  useEffect(() => {
    let live = true
    const update = () =>
      void connection()
        .then((v) => {
          if (live) {
            set(v)
            if(!welcome)warn((prior) => prior === 'connectionFailed' ? '' : prior)
            if (!v.drive) show(false)
          }
        })
        .catch(() => {
          if (live) {set(undefined);show(false);warn('connectionFailed')}
        })
    update()
    window.addEventListener('focus', update)
    window.addEventListener('studio:driveexpired', update)
    return () => {
      live = false
      window.removeEventListener('focus', update)
      window.removeEventListener('studio:driveexpired', update)
    }
  }, [status.accountId, status.localProfile?.id, local, configured, retry, signed])
  // A desktop browser returns to a one-use native loopback listener. On
  // mobile the operating system delivers the result to native code. Neither
  // path needs a code, a bearer token or an identity from this webview.
  useEffect(() => {
    if (!local || !challenge) return
    const mode = challenge.mode
    let live = true
    let timer: number
    async function poll() {
      if (!live || !pending.current) return
      try {
        const res = await post(base + 'finish')
        if (res.status === 202) {
          if (live && pending.current) timer = window.setTimeout(poll, 1000)
          return
        }
        // The bridge may have changed profiles just before a cancellation.
        // A fresh document must adopt the new generation in this case too.
        if (res.ok && mode === 'login') {
          const result: Status = await res.json()
          if (!result.localGoogle || !result.localProfile?.id || result.signedIn || result.accountEnabled) throw Error()
          pending.current = false
          enterWorkspace()
          return
        }
        if (!live || !pending.current) return
        pending.current = false
        prompt(undefined)
        if (!res.ok) {
          warn(mode==='drive' ? (res.status===403?'driveConsent':'expired') :
            res.status===423?'noSlots':res.status===403?'rejected':res.status>=500?'connectionFailed':'expired')
          return
        }
        warn('')
        set(await connection())
        window.dispatchEvent(new Event('studio:drivechange'))
      } catch {
        if (!live) return
        if (pending.current) void post(base + 'cancel').catch(() => {})
        pending.current = false
        prompt(undefined)
        warn('connectionFailed')
      }
    }
    timer = window.setTimeout(poll, 650)
    return () => {
      live = false
      window.clearTimeout(timer)
    }
  }, [local, challenge])

  async function call(action: 'start' | 'finish' | 'disconnect' | 'cancel' | 'logout', mode?: Mode, persist = save) {
    if (working.current) return
    if(action==='disconnect'&&(!owner||!signed||!info?.drive))return
    if(mode==='drive' && (!owner || !rights.requireAccess('sync.google')))return
    working.current = true
    block(true)
    warn('')
    try {
      if (action === 'logout' || action === 'disconnect' || (mode === 'login' && action === (local ? 'start' : 'finish'))) {
        try {
          await persist()
        } catch {
          warn('saveFailed')
          return
        }
      }
      if (!mounted.current) return
      if (action === 'cancel' && local) {
        pending.current = false
        prompt(undefined)
      }
      const res = await post(action === 'logout' ? '/api/account/logout' : base + action,
        action === 'start' ? { mode } : action === 'finish' ? { code } : {})
      if (!mounted.current && local && action === 'start' && res.ok) {
        await post(base + 'cancel')
        return
      }
      if (local && !res.ok) {
        warn(res.status === 503 ? disabled : 'connectionFailed')
        return
      }
      if (!res.ok) {
        // A slot refusal or identity mismatch consumes this browser confirmation.
        // Retrying must start a fresh consent step, keeping the guest profile intact.
        if (action === 'finish') enter('')
        if(welcome && (res.status===410 || res.status===403)) {
          prompt(undefined)
          warn(res.status===410?'expired':'rejected')
        } else if (res.status === 423 || res.status === 409 || (res.status === 403 && mode === 'drive')) {
          prompt(undefined)
          if (res.status === 423) warn('noSlots')
          else if (res.status === 403) warn('reconnectDrive')
          else if (mode === 'link') warn('wrongLink')
          else warn(googleOnly ? 'originalAccount' : 'needsSupport')
        } else if (res.status === 401 || res.status === 400 || res.status === 403) {
          warn('rejected')
        } else warn(res.status === 503 ? disabled : 'connectionFailed')
        return
      }
      const body = await res.json()
      if (action === 'cancel') {
        prompt(undefined)
        enter('')
        return
      }
      if (action === 'logout') {
        // The hosted bridge returns an unsigned guest report without the
        // Google-only flag. The next bootstrap reads the server mode again.
        if (body.signedIn !== false || body.localProfile ||
            (local ? !body.localGoogle || body.accountEnabled : !body.accountEnabled || !status.googleOnly)) throw Error()
        if (body.error) window.alert(body.error)
        returnToStart(local)
        return
      }
      if (action === 'start' && mode) {
        pending.current = local
        const url = local && body.native === true && body.url === '' ? '' : googleAuthAddress(body.url)
        prompt({ mode, url })
        enter('')
        if (local && url) await openGoogle(url).catch(() => warn('connectionFailed'))
        return
      }
      if (action === 'finish' && mode === 'login') {
        if (!body.signedIn) throw Error()
        enterWorkspace()
        return
      }
      prompt(undefined)
      enter('')
      confirm(false)
      set(await connection())
      window.dispatchEvent(new Event('studio:drivechange'))
    } catch {
      if (pending.current && action === 'start') {
        pending.current = false
        void post(base + 'cancel').catch(() => {})
      }
      warn('connectionFailed')
    } finally {
      working.current = false
      block(false)
    }
  }
  const action: Mode = !signed ? 'login' : local || info?.linked ? 'drive' : 'link'
  const linked=signed && (local||!!info?.linked)
  const driveAllowed=rights.enabled('sync.google')
  const connected=signed&&!!info?.drive
  const canUse=connected&&owner&&driveAllowed
  const consent=challenge && local ? (
        <div className="google-code">
          <p role="status">
            {challenge.url
              ? (welcome && challenge.mode === 'login'
                ? tr('Finish signing in with Google, then return here. Verso will open your workspace automatically.',
                  'Terminez la connexion Google, puis revenez ici. Verso ouvrira automatiquement votre espace.')
                : t('browserStep'))
              : t('nativeStep')}
          </p>
          <div className="google-actions">
            {challenge.url && (
              <button
                className="sb"
                type="button"
                disabled={busy}
                onClick={() => void openGoogle(challenge.url).catch(() => warn('connectionFailed'))}
              >
                <ExternalLink size={16} />{t('openGoogle')}
              </button>
            )}
            <button type="button" className="sb" disabled={busy} onClick={() => void call('cancel')}>
              {t('cancel')}
            </button>
          </div>
        </div>
      ) : challenge ? (
        <div className="google-code">
          <p>
            {t('confirmationStep')}
          </p>
          <label>
            {t('confirmationCode')}
            <span className={welcome ? 'wel-digits' : undefined}>
            {welcome && <span aria-hidden="true">{Array.from({length:8}, (_,i)=><span key={i}/>)}</span>}
            <input
              autoFocus={welcome}
              value={code}
              autoComplete="one-time-code"
              inputMode="numeric"
              maxLength={8}
              onChange={(e) => {
                enter(e.target.value.replace(/\D/g, '').slice(0, 8))
                if (error === 'rejected') warn('')
              }}
              onPaste={(e) => {
                const digits = e.clipboardData.getData('text').replace(/\D/g, '')
                if (digits.length > 8) {
                  e.preventDefault()
                  enter('')
                  warn('rejected')
                  return
                }
                if (digits.length !== 8) return
                e.preventDefault()
                enter(digits)
                warn('')
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  if (code.length === 8) void call('finish', challenge.mode)
                }
              }}
            />
            </span>
          </label>
          <div className="google-actions">
            <button
              type="button"
              className="sb dark"
              disabled={busy || code.length !== 8}
              onClick={() => void call('finish', challenge.mode)}
            >
              {challenge.mode === 'login'
                ? t('finishLogin')
                : t('confirm')}
            </button>
            <button
              type="button"
              className="sb"
              disabled={busy}
              onClick={() => void call('cancel')}
            >
              {t('cancel')}
            </button>
          </div>
          <button
            className="sb"
            type="button"
            disabled={busy}
            onClick={() => void openGoogle(challenge.url).catch(() => warn('connectionFailed'))}
          >
            <ExternalLink size={16} />
            {t('openGoogle')}
          </button>
        </div>
      ) : null
  function recoveryMessage() {
    if (!error) return ''
    if (welcome && flow === 'expired') return tr(
      'Google sign-in was cancelled or expired. Open a new link to finish signing in.',
      'Connexion Google annulée ou expirée. Ouvrez un nouveau lien pour terminer la connexion.',
    )
    if (welcome && flow === 'denied') return tr(
      'Google did not grant access. Try again or keep working locally.',
      'Google n’a pas accordé l’accès. Réessayez ou continuez en local.',
    )
    if (welcome && flow === 'failed' && error === 'connectionFailed') return tr(
      'Google sign-in was interrupted. Try again or continue locally.',
      'Connexion Google interrompue. Réessayez ou continuez en local.',
    )
    const limit = status.deviceLimit
    if (flow === 'limit' && limit && Number.isSafeInteger(limit) && limit > 0) return tr(
      `Your plan’s device limit (${limit}) has been reached. Sign out on another device and try again.`,
      `Limite d’appareils de votre forfait atteinte (${limit}). Déconnectez un autre appareil et réessayez.`,
    )
    return t(error)
  }
  const problem=error&&<p role="alert">{welcome&&flow==='failed'&&<CircleAlert size={16} aria-hidden/>}{recoveryMessage()}</p>
  const login=<button type="button" aria-label={welcome?t('signInGoogle'):undefined} className={action==='login'?'sb google-sign-in':'sb'}
    disabled={busy} onClick={()=>void call('start',action)}>
    <img src={google} width={20} height={20} alt="" />{welcome?tr('Continue with Google','Continuer avec Google'):action==='login'?t('signInGoogle'):t('linkGoogle')}
  </button>
  // Billing embeds the compact sign-in control without a full-screen flow.
  // A denied device must be able to retry after the owner releases a slot.
  if (welcome && !onFlow) return <div className="google-control google-welcome">
    {consent || (info?.enabled ? <div className="google-actions">{login}</div> : !error && info && <p>{t(disabled)}</p>)}
    {problem}
  </div>
  if(welcome){
    const retry=()=>{warn('');if(info?.enabled)void call('start','login');else again(v=>v+1)}
    const back=<button type="button" className={"sb wel-quiet"+(flow==='failed'&&!setup?' wel-error-back':'')} disabled={busy} onClick={()=>{
      if(serverError){invalid(false);return}
      if(setup){editServer(false);return}
      warn('');enter('')
    }}><ArrowLeft size={16} aria-hidden/>{tr('Back','Retour')}</button>
    return <div className="google-control google-welcome">
      {setup?<form className="wel-local" onSubmit={e=>{e.preventDefault();void configure()}}>
         <p>{tr('Use the secure address supplied by your organisation to enable Google sign-in.','Utilisez l’adresse sécurisée fournie par votre organisation pour activer la connexion Google.')}</p>
         <label>{tr('Server address','Adresse du serveur')}<input autoFocus type="url" required autoComplete="off" spellCheck={false}
           value={address} onChange={e=>{editAddress(e.target.value);invalid(false)}}/></label>
         {serverError&&<p role="alert"><CircleAlert size={16} aria-hidden/>{tr('Couldn’t connect. Check the address and your internet connection, then try again.','Connexion impossible. Vérifiez l’adresse et votre connexion Internet.')}</p>}
         <button type="submit" className="sb dark" disabled={busy||!address.trim()}>{serverError?<><RefreshCw size={16} aria-hidden/>{tr('Try again','Réessayer')}</>:<>{tr('Use this server','Utiliser ce serveur')}<ArrowRight size={16} aria-hidden/></>}</button>
         {back}
       </form>:consent?<>{consent}{problem}</>:error?<>
         {flow==='failed'?<div className="wel-error-recovery">{problem}{back}</div>:problem}
         <button type="button" className="sb dark" disabled={busy} onClick={retry}><RefreshCw size={16} aria-hidden/>{tr('Try again','Réessayer')}</button>
         {onLocal&&flow!=='limit'&&flow!=='expired'&&<button type="button" className="sb" onClick={onLocal}><Monitor size={16} aria-hidden/>{tr('Create a local profile','Créer un profil local')}</button>}
         {flow!=='failed'&&back}
       </>:info?.enabled?<div className="google-actions">{login}</div>:
        info&&configured?<p>{t(disabled)}</p>:null}
      {canEditServer && !setup && !challenge && (!error || flow==='failed') &&
        <button type="button" className="sb" disabled={busy} onClick={()=>editServer(true)}>
          <Server size={16}/>{tr('Account server','Serveur de comptes')}
        </button>}
    </div>
  }

  async function configure(){
    if(!canEditServer||busy||!address.trim())return
    if(welcome)try {
      const u=new URL(address.trim())
      if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error()
    }catch{invalid(true);return}
    invalid(false)
    block(true)
    try{
      await save()
      const r=await post('/api/account/server',{origin:address.trim()})
      if(!r.ok||!(await r.json()).saved)throw Error()
      if(welcome)location.reload();else changeProfile('#settings')
    }catch{invalid(true)}finally{block(false)}
  }
  const googleState=linked?tr('Linked','Associé'):!signed?tr('Signed out','Déconnecté'):tr('Not linked','Non associé')
  const driveState=connected?(driveAllowed?tr('Connected','Connecté'):tr('Paused','En pause')):tr('Not connected','Non connecté')
  const loginHelp=!configured?tr('Connect a Verso account server to sign in with Google. You can keep working locally.',
      'Configurez le serveur de comptes Verso pour vous connecter avec Google. Le travail local reste disponible.')
    : !info?tr('Checking connection…','Vérification de la connexion…')
    : !info.enabled?t(disabled)
    : linked?tr('Use the same Google account on your other devices.','Utilisez le même compte Google sur vos autres appareils.')
    : signed?t('linkBeforeDrive')
    : tr('Sign in to use your account on another device. Guest projects stay separate.',
      'Connectez-vous pour retrouver votre compte sur un autre appareil. Les projets invités restent séparés.')
  return <div className="google-control ga-services" data-drive={driveOnly}>
    <div className="ga-pair">
      {!driveOnly&&<section className="ga-service" aria-label={tr('Google account','Compte Google')}>
        <div className="ga-head"><img src={google} alt="" width={22} height={22}/>
          <h3>{tr('Google account','Compte Google')}</h3>
          <span data-connected={linked}>{linked&&<CheckCircle2 size={14}/>}{googleState}</span>
        </div>
        {local&&signed&&<strong>{status.localProfile?.email}</strong>}
        <p>{loginHelp}</p>
        <div className="google-actions">
          {info?.enabled&&action!=='drive'&&!challenge&&!setup&&login}
          {googleOnly&&signed&&<button type="button" className="sb" disabled={busy||!!challenge}
            onClick={()=>ask(true)}>{t('signOut')}</button>}
          {confirming&&<ConfirmSignOut status={status} close={()=>ask(false)} save={save} confirm={persist=>call('logout',undefined,persist)}/>}
          {canEditServer&&!challenge&&<button type="button" className="sb" aria-expanded={setup}
            onClick={()=>editServer(!setup)}><Server size={16}/>{t('configure')}</button>}
          {!info&&error&&<button className="sb" type="button" onClick={()=>again(v=>v+1)}>{tr('Try again','Réessayer')}</button>}
        </div>
        {setup&&!challenge&&canEditServer&&<form onSubmit={e=>{e.preventDefault();void configure()}}>
          <label>{tr('Server address','Adresse du serveur')}<input type="url" required autoComplete="off" spellCheck={false}
            placeholder="https://verso.example.org" value={address} onChange={e=>editAddress(e.target.value)} /></label>
          <button className="sb" type="submit" disabled={busy||!address.trim()}>{tr('Use this server','Utiliser ce serveur')}</button>
          {serverError&&<p role="alert">{tr('Could not connect. Check your work is saved and enter the trusted HTTPS server address.',
            'Échec de connexion. Vérifiez la sauvegarde et saisissez l’adresse HTTPS du serveur de confiance.')}</p>}
        </form>}
      </section>}
      {features.drive&&<section className="ga-service" aria-label="Google Drive">
        <div className="ga-head"><img src={drive} alt="" width={23} height={23}/><h3>Google Drive</h3>
          <span data-connected={canUse}>{canUse&&<CheckCircle2 size={14}/>}{driveState}</span>
        </div>
        <p>{!signed?tr('Sign in first, then connect Drive to sync selected drafts and transfer files.',
              'Connectez-vous puis associez Drive pour synchroniser les projets choisis et transférer des fichiers.')
          : !owner?t('requireOwner')
          : !linked?tr('Link Google first. Drive will ask for separate permission.','Associez votre compte Google avant d’autoriser Drive.')
          : !driveAllowed?tr('Drive sync is available on ','La synchronisation Drive est disponible avec ')+rights.unlock('sync.google')+'.'
          : canUse?tr('Choose Sync now on each device to transfer a project with its videos, animations and up to 12 audio tracks.',
              'Choisissez Synchroniser sur chaque appareil pour transférer le projet, ses vidéos, ses animations et jusqu’à 12 pistes audio.')
          : t('driveRequest')}</p>
        <div className="google-actions">
          {canUse&&<button type="button" className="sb dark" data-access="sync.google" onClick={()=>show(true)}>{t('openDrive')}</button>}
          {driveOnly&&(!signed||!linked)&&openProfile&&<button className="sb" onClick={openProfile}>{tr('Profile and sign-in','Profil et connexion')}</button>}
          {connected&&owner?<button type="button" className="sb" disabled={busy} onClick={()=>confirm(true)}>
            {t('disconnectDrive')}</button>
            : linked&&owner&&info?.enabled&&!challenge&&<button className="sb" type="button" data-access="sync.google"
              disabled={busy} onClick={()=>void call('start','drive')}>{t('connectDrive')}</button>}
        </div>
        {leaving&&connected&&owner&&<DriveDisconnect fr={fr} label={t('confirmDisconnect')} cancel={()=>confirm(false)}
          confirm={()=>{confirm(false);void call('disconnect')}}/>}
      </section>}
    </div>
    {consent}
    {problem}
    {driveOnly&&canUse&&<DriveSettings projects={projects??[]} fr={fr} save={save} workspace={workspace||t('personal')}/>}
    {!driveOnly&&features.drive&&signed&&owner&&driveAllowed&&<DriveBackups fr={fr} connected={canUse} save={save}/>}
    {opened&&canUse&&<DriveFiles fr={fr} workspace={workspace||t('personal')} save={save} canWrite close={()=>show(false)}/>}
  </div>
}
