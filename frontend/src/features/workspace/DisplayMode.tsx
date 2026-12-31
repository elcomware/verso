import { installInterface } from './interfaceDisplay'
import { profileKeys } from '../../adapters/profileKeys.ts'
import { useState, useSyncExternalStore } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'

type Mode = 'system' | 'light' | 'dark'
const storageKey = profileKeys.appearance
const changed = 'studio:display-mode'
const parse = (value: string | null): Mode => value === 'light' || value === 'dark' ? value : 'system'
let mode: Mode = 'system'
let dark: MediaQueryList | undefined

function apply() {
  const theme = mode === 'system' ? (dark?.matches ? 'dark' : 'light') : mode
  const root = document.documentElement
  root.dataset.theme = theme
  root.dataset.displayMode = mode
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#202f32' : '#f4f4ee')
  document.querySelector('link[rel="icon"]')?.setAttribute('href',theme==='dark'?'/verso-inverse.svg':'/verso.svg')
  window.dispatchEvent(new Event(changed))
}

// This is an installation preference, independent of accounts, brand palettes
// and project sync. Apply before React paints, even on the sign-in screen.
export function installDisplayMode() {
  if (dark) return
  installInterface()
  try { mode = parse(localStorage.getItem(storageKey)) } catch { /* Private browsing. */ }
  dark = window.matchMedia('(prefers-color-scheme: dark)')
  const follow = () => { if (mode === 'system') apply() }
  if (dark.addEventListener) dark.addEventListener('change', follow)
  else dark.addListener(follow)
  window.addEventListener('storage', (event) => {
    if (event.key !== storageKey && event.key !== null) return
    mode = parse(event.newValue)
    apply()
  })
  apply()
}

function subscribe(notify: () => void) {
  window.addEventListener(changed, notify)
  return () => window.removeEventListener(changed, notify)
}

export function useDisplayMode(fr:boolean) {
  const selected = useSyncExternalStore(subscribe, () => mode)
  const [temporary, warn] = useState(false)
  const title = fr ? 'Apparence de l’application' : 'App appearance'
  function choose(next: Mode) {
    mode = next
    apply()
    try {
      localStorage.setItem(storageKey, next)
      warn(false)
      return true
    } catch {
      warn(true)
      return false
    }
  }
  const options=[
    ['system', Monitor, fr ? 'Système' : 'System'],
    ['light', Sun, fr ? 'Clair' : 'Light'],
    ['dark', Moon, fr ? 'Sombre' : 'Dark'],
  ] as const
  const warning=temporary
    ? fr ? 'Enregistrement impossible. Ce réglage vaut pour cette session.' : 'Unable to save. This choice applies to this session only.'
    : ''
  return {title,options,selected,choose,warning}
}

export function DisplayMode({ fr,visual=false }: { fr: boolean; visual?:boolean }) {
  const {title,options,selected,choose,warning}=useDisplayMode(fr)
  return (
    <section className="studio-mode" data-visual={visual}>
      <h2>{title}</h2>
      <div role="group" aria-label={title}>
        {options.map(([value, Icon, label]) => (
          <button type="button" key={value} aria-pressed={selected === value} onClick={() => choose(value)}>
            {visual?<i aria-hidden data-preview={value}/>:<Icon aria-hidden size={17} />} {label}
          </button>
        ))}
      </div>
      <small role="status">
        {warning || (fr ? 'Sur cet appareil uniquement. Le mode Système suit son apparence.' : 'This device only. System follows your device’s appearance.')}
      </small>
    </section>
  )
}
