import { profileKeys } from '../../adapters/profileKeys.ts'
import { Component, type ReactNode } from 'react'
import { localNamespace, native, studioFetch } from '../../adapters/platform'
import './diagnostics.css'

type Fault = 'ui.error' | 'ui.rejection' | 'ui.render_failed'
const root = '/api/diagnostics'
const last = new Map<Fault,number>()

// Never forward exception text. It can include the document, the current
// path or an account name. A fault loop must not queue an unbounded report.
function report(code:Fault) {
  if (!native || localNamespace() !== profileKeys.device) return
  const now = performance.now()
  if (now - (last.get(code) ?? -Infinity) < 10000) return
  last.set(code, now)
  void studioFetch(root + '/events', {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({code}),
  }).catch(() => { /* Diagnostics cannot interrupt the recovery path. */ })
}

export function watchErrors() {
  if (!native) return
  window.addEventListener('error', () => report('ui.error'))
  window.addEventListener('unhandledrejection', () => report('ui.rejection'))
}

// The embedded shell has a static English lang attribute. Recovery can run
// before the editor has loaded, so use the same device preference as sign-in.
function recoverInFrench() {
  try {
    const language = localStorage.getItem(profileKeys.language)
    if (language === 'en' || language === 'fr') return language === 'fr'
  } catch { /* Recovery must also work when storage is unavailable. */ }
  return (navigator.language || document.documentElement.lang).startsWith('fr')
}

// Do not loop on a project that fails to render. Leave existing data intact
// and let the author decide when to return to the library.
export class Recovery extends Component<{children:ReactNode}> {
  state = {failed:false}
  static getDerivedStateFromError() { return {failed:true} }
  componentDidCatch() { report('ui.render_failed') }
  render() {
    if (!this.state.failed) return this.props.children
    const fr = recoverInFrench()
    return <main className="sv-recover" lang={fr ? 'fr' : 'en'} role="alert">
      <h1>{fr?'Impossible d’afficher cette vue':'This view couldn’t open'}</h1>
      <p>{fr?'Les dernières modifications ne sont peut-être pas enregistrées. Ouvrez vos projets pour vérifier la dernière version enregistrée.':
        'Your latest changes may be unsaved. Open My projects to check the last saved version.'}</p>
      <button onClick={() => { location.hash='projects'; location.reload() }}>
        {fr?'Ouvrir mes projets':'Open My projects'}
      </button>
    </main>
  }
}
