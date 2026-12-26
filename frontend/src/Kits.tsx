import { useState, useRef, useEffect } from 'react'
import { Check, Download, ImagePlus, Palette, Plus, Trash2, Upload } from 'lucide-react'
import { studioFetch, saveBlob, desktop, native, openCheckout, validCheckout } from './platform'
import { photo } from './render'
import { id, type Page } from './model'
import {
  neutral,
  contrast,
  validBackground,
  validBrand,
  validName,
  readable,
  type Pack,
  type Brand,
  type Library,
  type Background,
} from './brand'
import './kits.css'

const max = 14 * 1024 * 1024
export async function library(data?: Library): Promise<Library> {
  const body = data ? JSON.stringify(data) : undefined
  if (body && new Blob([body]).size > max)
    throw Error('The library limit is 14 MiB. Use smaller images or remove a pack.')
  const res = await studioFetch(
    '/api/kits',
    body ? { method: 'PUT', body, headers: { 'Content-Type': 'application/json' } } : {},
  )
  const value = await res.json()
  if (!res.ok || !Array.isArray(value.packs))
    throw Error(value.error || 'Unable to open your local library.')
  return value
}
export type KitData = ReturnType<typeof useKits>
export function useKits() {
  const [appearance, look] = useState(() => {
    try {
      return localStorage.getItem('studio-appearance') || 'neutral'
    } catch {
      return 'neutral'
    }
  })
  const changeAppearance = (v: string) => {
    look(v)
    try {
      localStorage.setItem('studio-appearance', v)
    } catch {
      /* Unavailable in some private sessions. */
    }
  }
  const [data, set] = useState<Library>({ brand: null, packs: [] })
  const [busy, wait] = useState(false)
  const pending = useRef(false)
  async function save(delta: Partial<Library>) {
    if (pending.current) throw Error('Please wait for the library to finish saving.')
    pending.current = true
    wait(true)
    try {
      const fresh = await library()
      set(await library({ ...fresh, ...delta }))
    } finally {
      pending.current = false
      wait(false)
    }
  }
  return { data, set, busy, save, appearance, changeAppearance }
}
type Props = { kits: KitData; notify: (msg: string) => void }
const message = (e: unknown) => (e instanceof Error ? e.message : 'Could not update the library.')
export function BrandPanel({
  kits,
  notify,
  page,
  apply,
}: { page: Page; apply: (b: Brand, all: boolean) => void } & Props) {
  const [b, set] = useState(page.brand ?? kits.data.brand ?? neutral)
  const [loading, wait] = useState(false)
  const [all, toggle] = useState(true)
  const [light, previewLight] = useState(false)
  const edit = (props: Partial<Brand>) => set((old) => ({ ...old, ...props }))
  async function choose(file: File) {
    wait(true)
    try {
      const logo = await photo(file, true)
      if (logo.length > 600000) throw Error('Use a smaller logo for multi-page projects.')
      edit({ logo })
    } catch (e) {
      notify(message(e))
    } finally {
      wait(false)
    }
  }
  const patch = { ...b, name: b.name.trim() }
  async function store(value: Brand | null) {
    try {
      await kits.save({ brand: value })
      notify(value ? 'Your default is saved for new projects.' : 'New projects will use neutral styling.')
    } catch (e) {
      notify(message(e))
    }
  }
  async function exportKit() {
    try {
      await saveBlob(
        new Blob([JSON.stringify({ format: 'studio-brand-v1', brand: patch })], {
          type: 'application/json',
        }),
        'studio-brand.json',
      )
    } catch (e) {
      notify(message(e))
    }
  }
  async function importKit(file: File) {
    wait(true)
    try {
      if (file.size > 700000) throw Error('Choose a brand file under 700 kB.')
      const input = JSON.parse(await file.text())
      if (input?.format !== 'studio-brand-v1' || !validBrand(input.brand))
        throw Error('Choose a valid Studio brand file.')
      const { name, logo, ink, paper, accent, font, heading } = input.brand as Brand
      if (logo) {
        if (logo.length > 600000) throw Error('Logo is too large.')
        const image = new Image()
        image.src = logo
        await image.decode()
        if (image.naturalWidth > 640 || image.naturalHeight > 640)
          throw Error('Choose a Studio logo up to 640 pixels.')
      }
      set({ name, logo, ink, paper, accent, font, heading })
      notify('Preview loaded. Choose Apply theme or Save as default to keep it.')
    } catch (e) {
      notify(message(e))
    } finally {
      wait(false)
    }
  }
  const ready = validBrand(patch) && !loading && !kits.busy
  return (
    <div className="kit">
      <label className="field">
        Workspace appearance
        <select
          aria-label="Workspace appearance"
          value={kits.appearance}
          onChange={(e) => kits.changeAppearance(e.target.value)}
        >
          <option value="neutral">Neutral</option>
          <option value="graphite">Graphite</option>
          <option value="forest">Forest</option>
          <option value="plum">Plum</option>
          <option value="classic">Classic gold</option>
        </select>
      </label>
      <div
        className="brand-proof"
        style={{ background: light ? b.paper : b.ink, color: light ? b.ink : b.paper, fontFamily: b.font }}
      >
        {b.logo && <img src={b.logo} alt="Logo proof" />}
        <strong style={{ fontFamily: b.heading ?? b.font }}>{b.name || 'Your name'}</strong>
        <span style={{ color: readable(b, light) }}>Aa &nbsp; 0123456789</span>
        <button
          type="button"
          className="proof-toggle"
          aria-pressed={light}
          onClick={() => previewLight(!light)}
        >
          {light ? 'Dark preview' : 'Light preview'}
        </button>
        <i style={{ background: b.accent }} />
      </div>
      <label className="field">
        Brand name
        <input value={b.name} maxLength={80} onChange={(e) => edit({ name: e.target.value })} />
      </label>
      <div className="kit-actions">
        <label className="lineBtn">
          <ImagePlus />
          {b.logo ? 'Replace logo' : 'Upload logo'}
          <input
            hidden
            type="file"
            aria-label="Upload brand logo"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void choose(f)
              e.target.value = ''
            }}
          />
        </label>
        {b.logo && (
          <button title="Remove logo" onClick={() => edit({ logo: '' })}>
            <Trash2 />
          </button>
        )}
      </div>
      <div className="kit-palette">
        {(['ink', 'paper', 'accent'] as const).map((key, i) => (
          <label key={key}>
            {['Ink', 'Paper', 'Accent'][i]}
            <span>
              <input
                type="color"
                aria-label={'Brand ' + key}
                value={/^#[a-fA-F0-9]{6}$/.test(b[key]) ? b[key] : '#000000'}
                onChange={(e) => edit({ [key]: e.target.value })}
              />
              <input
                value={b[key]}
                maxLength={7}
                spellCheck={false}
                aria-label={key + ' hex'}
                onChange={(e) => edit({ [key]: e.target.value })}
              />
            </span>
          </label>
        ))}
      </div>
      {!validBrand(patch) ? (
        <small>Use a name and three six-digit hex colours.</small>
      ) : (
        contrast(b.ink, b.paper) < 4.5 && (
          <small role="alert">
            Low contrast between text and background. Try a darker ink or lighter paper.
          </small>
        )
      )}
      <label className="field">
        Heading font
        <select
          value={b.heading ?? ''}
          onChange={(e) => edit({ heading: (e.target.value || undefined) as Brand['heading'] })}
        >
          <option value="">Match body</option>
          <option>Inter</option>
          <option>Montserrat</option>
          <option value="LiberationSerif">Liberation Serif</option>
        </select>
      </label>
      <label className="field">
        Body font
        <select value={b.font} onChange={(e) => edit({ font: e.target.value as Brand['font'] })}>
          <option>Inter</option>
          <option>Montserrat</option>
          <option value="LiberationSerif">Liberation Serif</option>
        </select>
      </label>
      <label className="kit-check">
        <input type="checkbox" checked={all} onChange={(e) => toggle(e.target.checked)} />
        Apply to every page
      </label>
      <button disabled={!ready} className="gold lineBtn" onClick={() => apply(patch, all)}>
        <Check />
        Apply theme
      </button>
      <button className="lineBtn" disabled={!ready} onClick={() => void store(patch)}>
        <Palette />
        Save as default
      </button>
      <small>
        Applies to new projects on this device. Your saved designs keep their colours, copy and logo.
      </small>
      <div className="kit-actions">
        <button onClick={() => set(neutral)}>Neutral</button>
        {kits.data.brand && (
          <>
            <button title="Use saved default" onClick={() => set(kits.data.brand!)}>
              Load default
            </button>
            <button title="Clear default" disabled={kits.busy} onClick={() => void store(null)}>
              <Trash2 />
            </button>
          </>
        )}
      </div>
      <div className="kit-actions">
        <label className="lineBtn">
          <Upload />
          Import kit
          <input
            aria-label="Import brand kit"
            hidden
            type="file"
            accept=".json"
            disabled={loading}
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void importKit(file)
              e.target.value = ''
            }}
          />
        </label>
        <button className="lineBtn" disabled={!ready} onClick={() => void exportKit()}>
          <Download />
          Export kit
        </button>
      </div>
    </div>
  )
}

export function PackPanel({ kits, notify, apply }: { apply: (bg: Background) => void } & Props) {
  const [name, rename] = useState('')
  const [busy, wait] = useState(false)
  const packs = kits.data.packs
  type Offer = { url: string; name: string }
  const [catalog, list] = useState<Offer[]>([])
  useEffect(() => {
    if (native && !desktop) return
    void studioFetch('/api/pack-catalog')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data))
          list(data.filter((v) => typeof v.name === 'string' && validCheckout(v.url)))
      })
      .catch(() => {})
  }, [])
  async function view(url: string) {
    try {
      await openCheckout(url)
    } catch {
      notify('Could not open checkout in your browser.')
    }
  }
  async function install(files: File[], json = false) {
    if (!files.length || busy) return
    wait(true)
    try {
      if (packs.length >= 10) throw Error('Remove a pack before adding another. Each library holds ten.')
      let pack: Pack
      if (json) {
        if (files[0].size > max) throw Error('Select a pack under 14 MiB.')
        const input = JSON.parse(await files[0].text())
        const bgs = input?.backgrounds
        if (
          input.format !== 'studio-backgrounds-v1' ||
          !validName(input.name) ||
          !Array.isArray(bgs) ||
          bgs.length < 1 ||
          bgs.length > 20 ||
          !bgs.every(validBackground)
        )
          throw Error('Select a valid Studio background pack.')
        pack = {
          id: id(),
          name: input.name,
          backgrounds: bgs.map(({ name, src }: Background) => ({ name, src })),
        }
      } else {
        if (files.length > 20) throw Error('Use up to 20 images in one pack.')
        pack = { id: id(), name: name.trim() || 'Collection ' + (packs.length + 1), backgrounds: [] }
        let size = 0
        for (const f of files) {
          const src = await photo(f, false, 1920)
          size += src.length
          if (size > max) throw Error('This pack exceeds 14 MiB. Choose fewer or smaller images.')
          pack.backgrounds.push({
            src,
            name:
              f.name
                .replace(/\.[^.]+$/, '')
                .slice(0, 80)
                .trim() || 'Artwork',
          })
        }
      }
      await kits.save({ packs: [pack, ...packs] })
      rename('')
      notify('Background pack added.')
    } catch (e) {
      notify(message(e))
    } finally {
      wait(false)
    }
  }
  async function download(p: Pack) {
    try {
      const data = { format: 'studio-backgrounds-v1', name: p.name, backgrounds: p.backgrounds }
      await saveBlob(
        new Blob([JSON.stringify(data)], { type: 'application/json' }),
        'studio-pack-' + p.id.slice(0, 10) + '.json',
      )
    } catch (e) {
      notify(message(e))
    }
  }
  async function remove(p: Pack) {
    if (!confirm('Remove ' + p.name + ' from your library? Saved projects keep their artwork.')) return
    try {
      await kits.save({ packs: packs.filter((item) => item.id !== p.id) })
    } catch (e) {
      notify(message(e))
    }
  }
  return (
    <div className="kit">
      <div className="eyebrow">
        My packs <span>{packs.length} / 10</span>
      </div>
      <label className="field">
        Collection name
        <input
          placeholder="New collection"
          maxLength={80}
          value={name}
          onChange={(e) => rename(e.target.value)}
        />
      </label>
      <div className="kit-actions">
        <label className="lineBtn">
          <Plus />
          Images
          <input
            type="file"
            aria-label="Add images to new pack"
            hidden
            disabled={busy || kits.busy}
            multiple
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => {
              void install(Array.from(e.target.files ?? []))
              e.target.value = ''
            }}
          />
        </label>
        <label className="lineBtn">
          <Upload />
          Import pack
          <input
            type="file"
            aria-label="Import background pack"
            hidden
            disabled={busy || kits.busy}
            accept=".json"
            onChange={(e) => {
              void install(Array.from(e.target.files ?? []), true)
              e.target.value = ''
            }}
          />
        </label>
      </div>
      <small>
        {busy
          ? 'Preparing your library…'
          : 'Select up to 20 images at once or import a Studio pack. Library limit 14 MiB.'}
      </small>
      {catalog.length > 0 && (
        <>
          <div className="eyebrow">Available packs</div>
          <small>
            Review price and payment on Freemius. Extract the purchased ZIP and import its JSON file here.
          </small>
          {catalog.map((o) => (
            <button key={o.name} className="lineBtn" onClick={() => void view(o.url)}>
              View {o.name} ↗
            </button>
          ))}
        </>
      )}
      {packs.map((pack) => (
        <div key={pack.id} className="pack">
          <div className="kit-actions">
            <strong>{pack.name}</strong>
            <button title={'Export ' + pack.name} onClick={() => void download(pack)}>
              <Download />
            </button>
            <button
              title={'Remove ' + pack.name}
              disabled={busy || kits.busy}
              onClick={() => void remove(pack)}
            >
              <Trash2 />
            </button>
          </div>
          <div className="gallery">
            {pack.backgrounds.map((bg, i) => (
              <button title={'Use ' + bg.name} key={i} className="tile" onClick={() => apply(bg)}>
                <img src={bg.src} alt="" />
                <span>{bg.name}</span>
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
