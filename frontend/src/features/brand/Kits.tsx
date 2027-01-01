import {kitFile,kitCatalog} from './portableKit'
import {packExtension,seal,jsonBytes} from '../../ports/nativeFiles'
import { useTemplateColours } from './TemplateColours'
import { backgroundFormat, backgroundVersion, brandFormat, isBrandFormat } from '../projects/fileFormats.ts'
import { ColourSpectrum } from '../../ui/ColourSpectrum'
import { usePolicy } from '../../app/Policy'
import { renderFace } from '../typography/localFonts'
import { FontPicker, useLocalFaces } from '../typography/FontPicker'
import { useState, useRef, useEffect } from 'react'
import { Check, Download, ImagePlus, Palette, Plus, Trash2, Upload } from 'lucide-react'
import { studioFetch, saveBlob } from '../../adapters/platform'
import { photo } from '../rendering/render'
import { id, type Page, type Format, type Locale } from '../projects/model'
import { KitReleases } from '../teams/KitReleases'
import {
  neutral,
  contrast,
  validBackground,
  validBrand,
  maxExtraSwatches, validExtraSwatches, brandSwatches,
  validName,
  readable,
  type Pack,
  type Brand,
  type Library,
  type Background,
} from './brand'
import './kits.css'

const max = 14 * 1024 * 1024
export async function library(data?: Library, preview = false): Promise<Library> {
  const body = data ? JSON.stringify(data) : undefined
  if (body && new Blob([body]).size > max)
    throw Error('The library limit is 14 MiB. Use smaller images or remove a pack.')
  const res = await studioFetch(
    '/api/kits',
    body
      ? { method: preview ? 'POST' : 'PUT', body, headers: { 'Content-Type': 'application/json' } }
      : {},
  )
  const value = await res.json()
  if (!res.ok || !Array.isArray(value.packs))
    throw Error(value.error || 'Unable to open your local library.')
  return value
}
export type KitData = ReturnType<typeof useKits>
export function useKits() {
  const [data, set] = useState<Library>({ brand: null, packs: [] })
  const [busy, wait] = useState(false)
  const pending = useRef(false)
  async function save(delta: Partial<Library>) {
    if (pending.current) throw Error('Please wait for the library to finish saving.')
    pending.current = true
    wait(true)
    try {
      const fresh = await library()
      if (delta.packs && JSON.stringify(data.packs) !== JSON.stringify(fresh.packs)) {
        set(fresh)
        throw Error('Your library changed in another window. Review the latest packs and try again.')
      }
      set(await library({ ...fresh, ...delta }))
    } finally {
      pending.current = false
      wait(false)
    }
  }
  return { data, set, busy, save }
}
type Props = { kits: KitData; notify: (msg: string) => void }
const message = (e: unknown) => (e instanceof Error ? e.message : 'Could not update the library.')
export function BrandPanel({
  hasOverrides,
  kits,
  notify,
  page,
  format,
  locale,
  apply,
}: {
  page: Page
  format: Format
  locale: Locale
  hasOverrides: boolean
  apply: (b: Brand, all: boolean, includeOverrides: boolean, coloursOnly?:boolean) => void
} & Props) {
  const defaults=useTemplateColours()
  const [b, set] = useState(page.brand ?? neutral)
  const [loading, wait] = useState(false)
  const [all, toggle] = useState(!page.ownTheme)
  const [includeOverrides, overwrite] = useState(false)
  const [light, previewLight] = useState(false)
  const [extra,setExtra]=useState('')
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
      defaults.setEnabled(!!value)
      notify(
        value ? 'Your default is saved for new projects.' : 'New projects will use neutral styling.',
      )
    } catch (e) {
      notify(message(e))
    }
  }
  async function exportKit() {
    try {
      await saveBlob(
        await kitFile({format:brandFormat,brand:patch}),
        'verso-brand'+packExtension,
      )
    } catch (e) {
      notify(message(e))
    }
  }
  async function importKit(file: File) {
    wait(true)
    try {
      if (file.size > 700000) throw Error('Choose a brand file under 700 kB.')
      const input = await kitCatalog(file,'brand')
      if (!isBrandFormat(input?.format) || !validBrand(input.brand))
        throw Error('Choose a valid Verso brand file.')
      const { name, logo, ink, paper, accent, font, heading,labelStyle,extraSwatches } = input.brand as Brand
      if (logo) {
        if (logo.length > 600000) throw Error('Logo is too large.')
        const image = new Image()
        image.src = logo
        await image.decode()
        if (image.naturalWidth > 640 || image.naturalHeight > 640)
          throw Error('Choose a Verso logo up to 640 pixels.')
      }
      set({ name, logo, ink, paper, accent, font, heading, ...(labelStyle?{labelStyle}:{}), ...(extraSwatches?.length?{extraSwatches}:{}) })
      notify('Preview loaded. Choose Apply theme or Save as default to keep it.')
    } catch (e) {
      notify(message(e))
    } finally {
      wait(false)
    }
  }
  useLocalFaces()
  const { fr } = usePolicy()
  const ready = validBrand(patch) && !loading && !kits.busy
  const remaining=b.extraSwatches??[]
  const addExtra=extra.trim().toUpperCase()
  const canAdd=remaining.length<maxExtraSwatches&&validExtraSwatches([b.ink,b.accent,b.paper],[...remaining,addExtra])
  function removeExtra(index:number){
    const next=remaining.filter((_,i)=>i!==index)
    edit({extraSwatches:next.length?next:undefined})
  }
  return (
    <div className="kit">
      <section className="kit-apply">
        <strong>{fr?'Couleurs de la création':'Design colours'}</strong>
        {kits.data.brand && <button data-access="action.brand.use_saved_default" type="button" className="kit-load" title={kits.data.brand.name} aria-label={fr?'Charger le kit par défaut':'Load default'} onClick={()=>set(kits.data.brand!)}>
          <span className="tc-swatches">{brandSwatches(kits.data.brand).map((hex,n)=>
            <i key={n} style={{backgroundColor:hex}}/>)}</span>
          {fr?'Charger le kit par défaut':'Load default'}
          <small>{kits.data.brand.name}</small>
        </button>}
      <label className="kit-check">
        <input type="checkbox" checked={all} onChange={(e) => toggle(e.target.checked)} />
        {fr?'Appliquer à toutes les pages':'Apply to every page'}
      </label>
      {all && hasOverrides && (
        <label className="kit-check">
          <input
            type="checkbox"
            checked={includeOverrides}
            onChange={(e) => overwrite(e.target.checked)}
          />
          {fr?'Remplacer les thèmes personnalisés':'Replace individual page themes'}
        </label>
      )}
        <button className="gold lineBtn" type="button" disabled={!ready}
          onClick={()=>apply(patch,all,includeOverrides,true)}>
          <Palette/>{fr?'Appliquer les couleurs':'Apply colours'}
        </button>
        {kits.data.brand&&<label className="kit-check">
          <input data-access="action.brand.use_saved_colours_for_new_templates" type="checkbox" checked={defaults.enabled} onChange={e=>defaults.setEnabled(e.target.checked)}/>
          {fr?'Couleurs enregistrées par défaut pour les modèles':'Use saved colours for new templates'}
        </label>}
      </section>
      <div
        className="brand-proof"
        aria-label={fr?'Aperçu des réglages en cours':'Draft theme preview'}
        style={{
          background: light ? b.paper : b.ink,
          color: light ? b.ink : b.paper,
          fontFamily: renderFace(b.font),
        }}
      >
        {b.logo && <img src={b.logo} alt="Logo proof" />}
        <strong style={{ fontFamily: renderFace(b.heading ?? b.font) }}>{b.name || 'Your name'}</strong>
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
        <input data-access="action.brand.brand_name" value={b.name} maxLength={80} onChange={(e) => edit({ name: e.target.value })} />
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
      <details className="kit-extra-swatches">
        <summary>{fr?'Couleurs supplémentaires':'Extra swatches'} · {remaining.length}/{maxExtraSwatches}</summary>
        <p>{fr?'Couleurs au choix, sans modifier les trois rôles.':'Optional colours, without changing the three colour roles.'}</p>
        <div className="kit-extra-list">{remaining.map((hex,index)=>
          <button type="button" key={hex} title={(fr?'Retirer ':'Remove ')+hex}
            aria-label={(fr?'Retirer ':'Remove ')+hex} onClick={()=>removeExtra(index)}>
            <i style={{backgroundColor:hex}} aria-hidden="true"/><span>{hex}</span><Trash2 size={12}/>
          </button>)}</div>
        <label>{fr?'Code hexadécimal supplémentaire':'Extra hex colour'}
          <input aria-label={fr?'Code hexadécimal supplémentaire':'Extra hex colour'} spellCheck={false}
            value={extra} maxLength={7} placeholder="#ABCDEF" onChange={e=>setExtra(e.target.value)}/>
        </label>
        <button type="button" className="lineBtn" disabled={!canAdd} onClick={()=>{edit({extraSwatches:[...remaining,addExtra]});setExtra('')}}>
          <Plus size={15}/>{fr?'Ajouter une couleur':'Add extra swatch'}
        </button>
        {extra&&!canAdd&&<small>{fr?'Utilisez une couleur hexadécimale distincte.':'Use a distinct six-digit hex colour.'}</small>}
      </details>
      <details className="letter-paint">
        <summary data-access="action.brand.custom_brand_colours">{fr ? 'Couleurs personnalisées' : 'Custom brand colours'}</summary>
        {(['ink', 'paper', 'accent'] as const).map((key, index) =>
          <div key={key}>
            <b>{(fr ? ['Encre', 'Papier', 'Accent'] : ['Ink', 'Paper', 'Accent'])[index]}</b>
            <ColourSpectrum name={'Brand ' + key} fr={fr}
              value={/^#[a-fA-F0-9]{6}$/.test(b[key]) ? b[key] : undefined}
              apply={hex => edit({ [key]: hex })} />
          </div>
        )}
      </details>
      {!validBrand(patch) ? (
        <small>Use a name, three six-digit role colours and distinct extra swatches.</small>
      ) : (
        contrast(b.ink, b.paper) < 4.5 && (
          <small role="alert">
            Low contrast between text and background. Try a darker ink or lighter paper.
          </small>
        )
      )}
      <div className="field">
        Heading font
        <FontPicker value={b.heading} label="Heading font"
          onChange={heading => edit({ heading })} onMatch={() => edit({ heading: undefined })} />
      </div>
      <div className="field">
        Body font
        <FontPicker value={b.font} label="Body font" onChange={font => edit({ font })} />
      </div>
      <KitReleases draft={patch} ready={ready} page={page} format={format} locale={locale}
        migrate={brand => apply(brand, false, false)} />
      <button
        disabled={!ready}
        className="gold lineBtn"
        onClick={() => apply(patch, all, includeOverrides)}
      >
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
        <button data-access="action.brand.neutral" onClick={() => set(neutral)}>Neutral</button>
        {kits.data.brand && (
          <>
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
          <input data-access="action.brand.import_brand_kit"
            aria-label="Import brand kit"
            hidden
            type="file"
            accept={packExtension}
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

export function PackPanel({ kits, notify, apply, incoming }: { incoming?: File; apply: (bg: Background) => void } & Props) {
  const [name, rename] = useState('')
  const [busy, wait] = useState(false)
  const packs = kits.data.packs
  const [candidate, preview] = useState<Pack>()
  const [problem, explain] = useState('')
  const locked = busy || kits.busy || !!candidate
  const seen=useRef<File|undefined>(undefined)
  useEffect(()=>{
    if(incoming&&!locked&&incoming!==seen.current){
      seen.current=incoming
      void install([incoming],true)
    }
  },[incoming,locked])
  async function commit(pack: Pack) {
    try {
      const existing = packs.find((p) => p.id === pack.id)
      if (existing && (existing.version ?? 1) >= (pack.version ?? 1))
        throw Error('This version or a newer one is already installed.')
      if (!existing && packs.length >= 10)
        throw Error('Remove a pack before adding another. Each library holds ten.')
      const updated = existing
        ? {
            ...pack,
            previous: {
              version: existing.version ?? 1,
              name: existing.name,
              backgrounds: existing.backgrounds,
            },
          }
        : pack
      await kits.save({ packs: [updated, ...packs.filter((p) => p.id !== pack.id)] })
      preview(undefined)
      rename('')
      explain('')
      notify(existing ? 'Pack updated. Existing designs keep their artwork.' : 'Background pack added.')
    } catch (e) {
      explain(message(e))
    }
  }
  async function rollback(pack: Pack) {
    if (
      !pack.previous ||
      !confirm('Restore the previous version? Saved designs will keep their artwork.')
    )
      return
    try {
      await kits.save({
        packs: packs.map((p) => (p.id === pack.id ? { id: p.id, ...pack.previous! } : p)),
      })
      explain('')
      notify('Previous version restored.')
    } catch (e) {
      explain(message(e))
    }
  }
  async function install(files: File[], fromPack = false, replace?: Pack) {
    if (!files.length || locked) return
    explain('')
    wait(true)
    try {
      let pack: Pack
      if (fromPack) {
        if (files[0].size > max) throw Error('Select a pack under 14 MiB.')
        const input=await kitCatalog(files[0],'backgrounds')
        const bgs = input?.backgrounds
        const version = backgroundVersion(input?.format)
        if (
          !input ||
          !version ||
          (version === 2 &&
            (typeof input.id !== 'string' ||
              !/^[a-zA-Z0-9_-]{1,64}$/.test(input.id) ||
              !Number.isInteger(input.version) ||
              input.version < 1 ||
              input.version > 2147483647)) ||
          (version === 1 && ('id' in input || 'version' in input)) ||
          !validName(input.name) ||
          !Array.isArray(bgs) ||
          bgs.length < 1 ||
          bgs.length > 20 ||
          !bgs.every(validBackground)
        )
          throw Error('Select a valid Verso background pack.')
        pack = {
          id: input.id ?? id(),
          version: input.version ?? 1,
          name: input.name,
          backgrounds: bgs.map(({ name, src }: Background) => ({ name, src })),
        }
      } else {
        if (files.length > 20) throw Error('Use up to 20 images in one pack.')
        pack = {
          id: replace?.id ?? id(),
          version: replace ? (replace.version ?? 1) + 1 : 1,
          name: replace?.name ?? (name.trim() || 'Collection ' + (packs.length + 1)),
          backgrounds: [],
        }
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
      const existing = packs.find((p) => p.id === pack.id)
      if (existing && (existing.version ?? 1) >= (pack.version ?? 1))
        throw Error('This version or a newer one is already installed.')
      if (fromPack || replace) {
        const validated = await library({ brand: null, packs: [pack] }, true)
        preview(validated.packs[0])
      } else await commit(pack)
    } catch (e) {
      explain(message(e))
    } finally {
      wait(false)
    }
  }
  async function download(p: Pack) {
    try {
      if (!confirm('Export only artwork you own or have permission to share. Do you have those rights?'))
        return
      const data = {
        format: backgroundFormat,
        id: p.id,
        version: p.version ?? 1,
        name: p.name,
        backgrounds: p.backgrounds,
      }
      await saveBlob(
        await seal('pack',{packKind:'assets',packId:p.id,name:p.name,visibility:'local',releaseStatus:'local',catalogs:['backgrounds.json'],projects:[]},{'backgrounds.json':jsonBytes(data)}),
        'verso-pack-' + p.id.slice(0, 10) + packExtension,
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
        <input data-access="action.brand.collection_name"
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
          <input data-access="action.brand.add_images_to_new_pack"
            type="file"
            aria-label="Add images to new pack"
            hidden
            disabled={locked}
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
          <input data-access="action.brand.import_background_pack"
            type="file"
            aria-label="Import background pack"
            hidden
            disabled={locked}
            accept={packExtension}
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
          : 'Select up to 20 images at once or import a Verso pack. Library limit 14 MiB.'}
      </small>
      {problem && <small role="alert">{problem}</small>}
      {candidate && (
        <section className="pack preview-pack" aria-label="Pack preview">
          <strong>
            {candidate.name} · v{candidate.version}
          </strong>
          <div className="gallery">
            {candidate.backgrounds.map((bg, i) => (
              <img key={i} src={bg.src} alt={bg.name} />
            ))}
          </div>
          <small>Saved designs keep their current artwork.</small>
          <div className="kit-actions">
            <button
              className="lineBtn gold"
              disabled={busy || kits.busy}
              onClick={() => void commit(candidate)}
            >
              {packs.some((p) => p.id === candidate.id) ? 'Apply update' : 'Install pack'}
            </button>
            <button
              disabled={busy || kits.busy}
              onClick={() => {
                preview(undefined)
                explain('')
              }}
            >
              Cancel
            </button>
          </div>
        </section>
      )}
      {packs.map((pack) => (
        <div key={pack.id} className="pack">
          <div className="kit-actions">
            <strong>
              {pack.name} · v{pack.version ?? 1}
            </strong>
            <button title={'Export ' + pack.name} onClick={() => void download(pack)}>
              <Download />
            </button>
            <button title={'Remove ' + pack.name} disabled={locked} onClick={() => void remove(pack)}>
              <Trash2 />
            </button>
          </div>
          <div className="kit-actions">
            <label className="lineBtn">
              Replace images
              <input
                type="file"
                hidden
                multiple
                aria-label={'Update ' + pack.name}
                disabled={locked}
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => {
                  void install(Array.from(e.target.files ?? []), false, pack)
                  e.target.value = ''
                }}
              />
            </label>
            {pack.previous && (
              <button disabled={locked} onClick={() => void rollback(pack)}>
                Restore v{pack.previous.version}
              </button>
            )}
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
