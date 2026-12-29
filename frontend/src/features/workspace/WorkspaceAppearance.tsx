import { useRef, useState, type CSSProperties } from 'react'
import { Home, Palette } from 'lucide-react'
import { contrast } from '../brand/brand'
import { photo } from '../rendering/render'
import { Dialog } from '../../ui/UI'
import './workspaceAppearance.css'

const standard = { wordmark: '', logo: '', tile: '#242421', selection: '#E9E9E6' }
type Look = typeof standard
const hex = /^#[0-9a-f]{6}$/i
const readable = (fill: string) => contrast(fill, '#000000') > contrast(fill, '#FFFFFF') ? '#000000' : '#FFFFFF'
function valid(data: Look) {
  return data && typeof data.wordmark === 'string' && data.wordmark.length <= 32 &&
    typeof data.logo === 'string' && data.logo.length <= 600000 &&
    (!data.logo || /^data:image\/png;base64,[a-zA-Z0-9+/]+=*$/.test(data.logo)) &&
    hex.test(data.tile) && hex.test(data.selection)
}
function colours(look: Look) {
  return {
    '--ws-mark-bg': look.tile,
    '--ws-mark-fg': readable(look.tile),
    '--ws-current-bg': look.selection,
    '--ws-current-fg': readable(look.selection),
  } as CSSProperties
}

// Keep these preferences on this device and outside the saved project and brand kit.
export function useWorkspaceLook(namespace: string) {
  const key = namespace + '.appearance-v1'
  const [look, set] = useState<Look>(() => {
    try {
      const value = JSON.parse(localStorage.getItem(key) ?? 'null')
      if (valid(value)) return value
    } catch {}
    return standard
  })
  const custom = look !== standard
  function save(next: Look) {
    if (!valid(next)) throw Error('Check the workspace name, colours and logo.')
    if (next === standard) localStorage.removeItem(key)
    else localStorage.setItem(key, JSON.stringify(next))
    set(next)
  }
  return { ...look, style: custom ? colours(look) : undefined, custom, save }
}

type Props = { look: ReturnType<typeof useWorkspaceLook>; name: string }
export function WorkspaceAppearance({ look, name }: Props) {
  const [visible, show] = useState(false)
  return (
    <>
      <button className="sb" onClick={() => show(true)}><Palette size={16} /> Appearance</button>
      {visible && <AppearanceForm look={look} name={name} close={() => show(false)} />}
    </>
  )
}
function AppearanceForm({ look, name, close }: Props & { close: () => void }) {
  const [draft, set] = useState<Look>(() => ({
    wordmark: look.wordmark, logo: look.logo, tile: look.tile, selection: look.selection,
  }))
  const [problem, warn] = useState('')
  const [busy, wait] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  function patch(p: Partial<Look>) {
    set((previous) => ({ ...previous, ...p }))
    warn('')
  }
  async function upload(file?: File) {
    if (!file) return
    wait(true)
    try {
      const logo = await photo(file, true)
      if (logo.length > 600000) throw Error('Choose a smaller workspace logo.')
      patch({ logo })
    } catch (e) {
      warn(e instanceof Error ? e.message : 'The logo could not be opened.')
    } finally {
      wait(false)
    }
  }
  function submit(reset = false) {
    try {
      look.save(reset ? standard : { ...draft, wordmark: draft.wordmark.trim() })
      close()
    } catch {
      warn('Could not save this appearance. Check the available storage on this device.')
    }
  }
  function colour(key: 'tile' | 'selection', label: string) {
    const value = draft[key]
    return (
      <div>
        <label htmlFor={'ws-' + key}>{label}</label>
        <div>
          <input type="color" aria-label={'Pick ' + label.toLowerCase()} value={hex.test(value) ? value : standard[key]} onChange={(e) => patch({ [key]: e.target.value.toUpperCase() })} />
          <input id={'ws-' + key} value={value} maxLength={7} aria-invalid={!hex.test(value)} onChange={(e) => patch({ [key]: e.target.value.toUpperCase() })} />
        </div>
      </div>
    )
  }
  const title = draft.wordmark.trim() || name
  return (
    <Dialog title="Workspace appearance" close={close}>
      <form className="ws-look" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <p>Customise the menu on this device. Your designs and brand kits stay unchanged.</p>
        <div className="ws-look-example" style={colours(valid(draft) ? draft : standard)}>
          <b>{draft.logo ? <img className="ws-mark" src={draft.logo} alt="Workspace logo preview" /> : title[0].toUpperCase()}</b>
          <strong>{title}</strong>
          <div><Home size={17} /> Home</div>
        </div>
        <label>
          Workspace wordmark
          <input data-access="action.workspace.workspace_wordmark" maxLength={32} value={draft.wordmark} placeholder={name} onChange={(e) => patch({ wordmark: e.target.value })} />
        </label>
        <div className="ws-identity-actions">
          <input hidden type="file" accept="image/png,image/jpeg,image/webp" ref={input} onChange={(e) => {
            void upload(e.target.files?.[0])
            e.target.value = ''
          }} />
          <button className="sb" type="button" disabled={busy} onClick={() => input.current?.click()}>
            {draft.logo ? 'Replace logo' : 'Upload logo'}
          </button>
          {draft.logo && <button type="button" className="sb" disabled={busy} onClick={() => patch({ logo: '' })}>Remove logo</button>}
        </div>
        <div className="ws-look-palette">
          {colour('tile', 'Logo background')}
          {colour('selection', 'Menu selection')}
        </div>
        {!valid(draft) && <small role="alert">Use a six-digit colour such as #215346.</small>}
        {problem && <small role="alert">{problem}</small>}
        <div className="ws-identity-actions">
          <button className="sb" type="button" onClick={() => submit(true)} disabled={busy || !look.custom}>Reset appearance</button>
          <button className="sb dark" disabled={!valid(draft) || busy}>Save appearance</button>
        </div>
      </form>
    </Dialog>
  )
}
