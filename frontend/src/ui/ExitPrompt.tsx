import { useId, useLayoutEffect, useRef } from 'react'
import { CalendarClock, HardDrive, RefreshCw, X } from 'lucide-react'
import { useModalFocus } from './useModalFocus'
import './exitPrompt.css'

export type ExitIssue = 'queue' | 'unknown' | 'save' | 'signout' | 'draft' | 'copy' | 'checking'

export function ExitPrompt({ issue, fr, count = 0, busy = false, stay, proceed }: {
  issue: ExitIssue
  fr: boolean
  count?: number
  busy?: boolean
  stay: () => void
  proceed: () => void
}) {
  const t = (en: string, french: string) => fr ? french : en
  const dialog = useModalFocus()
  const safe = useRef<HTMLButtonElement>(null)
  const heading = useId()
  const details = useId()
  const retry = issue === 'save' || issue === 'signout'
  const waiting = busy || issue === 'checking'
  useLayoutEffect(() => {
    if (!waiting) safe.current?.focus({ preventScroll: true })
  }, [issue, waiting])
  const [title, text] = (() => {
    switch (issue) {
      case 'checking':
        return [t('Closing Verso', 'Fermeture de Verso'), t('Checking your work…', 'Vérification de votre travail…')]
      case 'draft':
        return [t('Finish editing first', 'Terminez la modification'),
          t('Save or discard the open draft in the editor before closing Verso.',
            'Enregistrez ou abandonnez le brouillon dans l’éditeur avant de fermer Verso.')]
      case 'copy':
        return [t('Project copy pending', 'Copie du projet en attente'),
          t('Finish saving the .verso copy or cancel it in the export dialog before closing Verso.',
            'Terminez l’enregistrement de la copie .verso ou annulez-le dans la fenêtre d’export avant de fermer Verso.')]
      case 'signout':
        return [t('Couldn’t save your work', 'Enregistrement impossible'),
          t('Verso couldn’t save your latest changes. You’re still signed in. Check storage and your connection, then try again.',
            'Verso n’a pas pu enregistrer vos dernières modifications. Vous êtes toujours connecté. Vérifiez l’espace disponible et votre connexion, puis réessayez.')]
      case 'save':
        return [t('Couldn’t save your work', 'Enregistrement impossible'),
          t('Verso couldn’t save your latest changes. Check your available storage and connection, then try again.',
            'Verso n’a pas pu enregistrer vos dernières modifications. Vérifiez l’espace disponible et votre connexion, puis réessayez.')]
      case 'unknown':
        return [t('Close without verification?', 'Fermer sans vérification ?'),
          t('Your edits were saved, but the publishing queue could not be checked. Closing may delay automatic posts.',
            'Vos modifications sont enregistrées, mais la file de publication n’a pas pu être vérifiée. La fermeture risque de retarder les publications.')]
      case 'queue':
        return [t('Keep automatic posting active?', 'Maintenir les publications automatiques ?'),
          t((count === 1 ? 'One automatic post is pending.' : count+' automatic posts are pending.') +
            ' Closing Verso pauses delivery on this device until you reopen the app.',
            (count === 1 ? 'Une publication automatique est en attente.' : count+' publications automatiques sont en attente.') +
            ' La fermeture suspend les envois sur cet appareil jusqu’à la réouverture de Verso.')]
    }
  })()
  const keep = issue === 'signout' ? t('Stay signed in', 'Rester connecté') : t('Keep open', 'Garder ouvert')
  const close = () => { if (!waiting) stay() }
  const mustStay = issue === 'draft' || issue === 'copy'
  const Icon = retry || mustStay ? HardDrive : CalendarClock
  return <div className="ss folio exit-layer">
    <dialog ref={dialog} className="win-confirm" aria-labelledby={heading} aria-describedby={details}
      lang={fr ? 'fr' : 'en'} onCancel={e => { e.preventDefault(); close() }}
      onKeyDown={e => e.stopPropagation()} aria-busy={waiting}>
      <header>
        <h2 id={heading}>{title}</h2>
        <button type="button" aria-label={t('Close','Fermer')} disabled={waiting} onClick={close}><X size={17}/></button>
      </header>
      <div className="exit-body">
        <span><Icon aria-hidden size={22}/></span>
        <p id={details} role={retry ? 'alert' : 'status'}>{text}</p>
      </div>
      {issue !== 'checking' && <footer className="win-actions">
        {!retry && !mustStay && <button type="button" disabled={waiting} onClick={proceed}>
          {t('Close anyway', 'Fermer quand même')}
        </button>}
        <button type="button" ref={safe} className={retry ? '' : 'gold'} disabled={waiting} onClick={close}>{keep}</button>
        {retry && <button type="button" className="gold" disabled={waiting} onClick={proceed}>
          <RefreshCw size={16}/>{waiting ? t('Saving…','Enregistrement…') : t('Try again','Réessayer')}
        </button>}
      </footer>}
    </dialog>
  </div>
}
