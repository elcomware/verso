import { ConfirmSignOut } from './ConfirmSignOut'
import { useEffect, useRef, useState, useImperativeHandle, type Ref, type ReactNode } from 'react'
import {
  ArrowLeft,
  LogOut,
  Settings,
  UserRound,
  Sun,
  CircleHelp,
  Layers2,
  Languages,
  MonitorSmartphone,
} from 'lucide-react'
import { studioFetch } from '../../adapters/platform'
import type { Status } from '../plans/Billing'
import { returnToStart } from './returnToStart'
import { GuestExit, type GuestTransfer } from './GuestExit'
import './accountMenu.css'

export function AccountMenu({
  requestExit,
  fr,
  profile,
  picture,
  status,
  save,
  manage,
  settings,
  appearance,
  help,
  plans,
  devices,
  language,
  keep,
  transfer,
  plannerRestricted,
}: {
  requestExit?: Ref<()=>void>
  plannerRestricted: boolean
  fr: boolean
  profile: string
  picture: ReactNode
  status: Status
  save: () => Promise<void>
  manage?: () => void
  settings: () => void
  appearance: () => void
  help: () => void
  plans?: () => void
  devices: () => void
  language?: {value:string; change:(value:string)=>void}
  keep?: (name: string) => void
  transfer?:GuestTransfer
}) {
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [confirming, ask] = useState(false)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [retaining, retain] = useState(false)
  const signed = !!(status.signedIn || status.localProfile)
  useImperativeHandle(requestExit,()=>()=>{if(signed&&!busy){setError('');setOpen(true);ask(true)}},[busy,signed])
  const email = status.localProfile?.email || status.email
  const label = fr ? 'Menu du compte' : 'Account menu'
  const identity = !signed
    ? fr
      ? 'Invité'
      : 'Guest'
    : status.localProfile || status.googleOnly
      ? fr
        ? 'Connexion avec Google'
        : 'Signed in with Google'
      : fr
        ? 'Compte Verso'
        : 'Signed in to Verso'
  const action = signed
    ? fr
      ? 'Se déconnecter'
      : 'Sign out'
    : fr
      ? 'Retour à l’accueil'
      : 'Back to start'

  useEffect(() => {
    if (!open || busy) return
    function outside(e: Event) {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
    }
  }, [open, busy])

  async function leave(persist = save) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await persist()
    } catch {
      if (!signed) setError(
        fr
          ? 'Enregistrement impossible. Réessayez avant de quitter.'
          : 'Could not save your work. Try again before leaving.',
      )
      setBusy(false)
      return
    }
    if (signed) {
      try {
        const response = await studioFetch('/api/account/logout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: '{}',
        })
        const result = await response.json()
        if (!response.ok || result?.signedIn !== false || result.localProfile || result.accountId)
          throw Error()
        if (result.error) window.alert(result.error)
      } catch {
        setError(
          fr
            ? 'Impossible de confirmer la déconnexion. Réessayez.'
            : 'Could not confirm sign-out. Please try again.',
        )
        setBusy(false)
        return
      }
    }
    returnToStart(!!status.localGoogle)
  }

  return (
    <>
      {retaining && (keep||transfer) && (
        <GuestExit
          fr={fr}
          save={save}
          keep={keep}
          transfer={transfer}
          leave={() => {
            retain(false)
            setOpen(true)
            void leave()
          }}
          close={() => {
            retain(false)
            trigger.current?.focus()
          }}
        />
      )}
      <div
        ref={root}
        className="ws-account-menu"
        onKeyDown={(e) => {
          if (open && !confirming && e.key === 'Escape') {
            e.stopPropagation()
            if (!busy) {
              setOpen(false)
              trigger.current?.focus()
            }
          }
        }}
      >
        <button
          ref={trigger}
          type="button"
          className="ws-account-toggle"
          aria-label={label}
          title={label}
          aria-expanded={open}
          aria-controls={open ? 'ws-account-options' : undefined}
          disabled={busy}
          onClick={() => {
            setError('')
            setOpen(!open)
          }}
        >
          <span className="ws-account-picture">{picture}</span>
        </button>
        {confirming && (
          <ConfirmSignOut status={status} close={() => ask(false)} save={save} confirm={leave} />
        )}
        {open && (
          <div id="ws-account-options" role="group" aria-label={label}>
            <div className="ws-account-id">
              <span className="ws-account-picture">{picture}</span>
              <div>
                <strong>{signed ? email || profile : identity}</strong>
                <small>{signed ? identity : fr ? 'Sur cet appareil' : 'On this device'}</small>
              </div>
            </div>
            {plannerRestricted && (
              <p className="ws-account-access">
                {fr ? 'Votre rôle dans cet espace ne donne pas accès au calendrier de publication.'
                    : 'Your role in this workspace does not include the publishing schedule.'}
              </p>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setOpen(false)
                settings()
              }}
            >
              <Settings size={16} />
              {fr ? 'Paramètres du compte' : 'Account settings'}
            </button>
            {manage && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setOpen(false)
                  manage()
                }}
              >
                <UserRound size={16} />
                {fr ? 'Ouvrir le compte' : 'Open account'}
              </button>
            )}
            {(keep||transfer) && !signed && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setOpen(false)
                  retain(true)
                }}
              >
                <UserRound size={16} />
                {fr ? 'Enregistrer dans un profil' : 'Save to a profile'}
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setOpen(false)
                appearance()
              }}
            >
              <Sun size={16} />
              {fr ? 'Apparence' : 'Appearance'}
            </button>
            {language && <label className="ws-menu-language">
              <Languages size={16}/>{fr?'Langue':'Language'}
              <select value={language.value} onChange={e=>language.change(e.target.value)}>
                <option value="auto">{fr?'Selon la création':'Match design'}</option>
                <option value="en" lang="en">English</option>
                <option value="fr" lang="fr">Français</option>
              </select>
            </label>}
            {signed && status.deviceLimit && status.devicesUsed != null ? (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setOpen(false)
                  trigger.current?.focus()
                  devices()
                }}
              >
                <MonitorSmartphone size={16} />
                {fr ? 'Appareils connectés' : 'Signed-in devices'} · {status.devicesUsed} /{' '}
                {status.deviceLimit}
              </button>
            ) : null}
            <div className="ws-account-tools" role="group" aria-label={fr ? 'Offre et assistance' : 'Plan and support'}>
              {plans && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setOpen(false)
                    trigger.current?.focus()
                    plans()
                  }}
                >
                  <Layers2 size={16} />
                  {fr ? 'Mon offre' : 'View plan'}
                </button>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setOpen(false)
                  help()
                }}
              >
                <CircleHelp size={16} />
                {fr ? 'Aide et assistance' : 'Help & support'}
              </button>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                if ((keep||transfer) && !signed) {
                  setOpen(false)
                  retain(true)
                } else if (signed) ask(true)
                else void leave()
              }}
            >
              {signed ? <LogOut size={16} /> : <ArrowLeft size={16} />}
              {busy ? (fr ? 'Veuillez patienter…' : 'Please wait…') : action}
            </button>
            {error && <p role="alert">{error}</p>}
          </div>
        )}
      </div>
    </>
  )
}
