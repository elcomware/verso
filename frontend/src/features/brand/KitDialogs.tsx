import { promoteAccent } from './logoRoles'
import { useRef, useState } from 'react'
import { usePolicy } from '../../app/Policy'
import { localNamespace } from '../../adapters/platform'
import { included, mediaRule, photoAccess } from '../media/mediaStore'
import { jpegSource } from '../catalog/catalog'
import { workingHash } from '../projects/dependencies'
import { validLayerPhoto } from '../media/raster'
import { candidateKeys, photoTargets, photoTargetKey, replaceBrandPhotos, type BundledPhotoProof, type BrandPhotoPlan } from './brandPhotoPlan'
import { Plus, Upload } from 'lucide-react'
import { Dialog } from '../../ui/UI'
import { ColourSpectrum } from '../../ui/ColourSpectrum'
import { useOperation } from '../../ui/useOperation'
import { photo } from '../rendering/render'
import { Preview } from '../rendering/Preview'
import { request, type EditTarget } from '../projects/project'
import type { Project, Summary } from '../projects/model'
import { contrast, brandLocked, neutral, withBrand, brandWithPalette, validBrand, brandFieldFace } from './brand'
import { pageColours } from './templatePalette'
import { stack } from '../layers/layers'
import type { Kit } from './BrandView'
import './kitDialogs.css'

type Common = { fr: boolean; close: () => void; error: string; busy: boolean }
type Editor = Common & { kit: Kit; save: (kit: Kit) => void }
const translator = (fr: boolean) => (en: string, french: string) => (fr ? french : en)
function Actions({
  fr,
  busy,
  close,
  error,
  label,
  disabled,
  submit,
}: Common & { label: string; disabled: boolean; submit: () => void }) {
  const t = translator(fr)
  return (
    <>
      {error && <p role="alert">{error}</p>}
      <footer>
        <button className="sb" onClick={close} disabled={busy}>
          {t('Cancel', 'Annuler')}
        </button>
        <button className="sb dark" disabled={disabled || busy} onClick={submit}>
          {label}
        </button>
      </footer>
    </>
  )
}
export function NewKit(props: Editor & { empty: Kit; workspace: string; dirty: boolean }) {
  const { kit, empty, workspace, fr, close, dirty } = props
  const t = translator(fr)
  const [name, setName] = useState('')
  const [copy, duplicate] = useState(dirty)
  const [logo, setLogo] = useState('')
  const [loading, wait] = useState(false)
  const [failed, warn] = useState(false)
  const begin = useOperation(workspace)
  async function upload(file?: File) {
    if (!file) return
    const guard = begin()
    wait(true)
    warn(false)
    try {
      const url = await photo(file, true)
      guard()
      if (url.length > 600000) throw Error()
      setLogo(url)
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') warn(true)
    } finally {
      wait(false)
    }
  }
  const selected = copy ? kit : empty
  function submit() {
    const title = name.trim()
    props.save({
      ...selected,
      wordmark: copy ? kit.wordmark : title,
      brand: { ...selected.brand, name: title, logo: logo || selected.brand.logo },
    })
  }
  return (
    <Dialog
      title={t('Create a brand kit', 'Créer un kit de marque')}
      close={close}
      onEscape={close}
      width={488}
    >
      <div className="file-review kit-editor">
        <label>
          {t('Kit name', 'Nom du kit')}
          <input autoFocus maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          {t('Workspace', 'Espace de travail')}
          <strong>{workspace}</strong>
        </label>
        <fieldset>
          <legend>{t('Start with', 'Commencer avec')}</legend>
          <label>
            <input
              type="radio"
              name="base"
              checked={!copy}
              disabled={dirty}
              onChange={() => duplicate(false)}
            />
            {t('An empty kit', 'Un kit vide')}
          </label>
          <label>
            <input type="radio" name="base" checked={copy} onChange={() => duplicate(true)} />
            {t('Copy', 'Copier')} · {kit.brand.name}
          </label>
        </fieldset>
        <label className="kit-upload">
          {logo ? <img alt="Logo" src={logo} /> : <Upload size={21} />}
          {t('Upload a logo', 'Importer un logo')}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            disabled={loading}
            onChange={(e) => void upload(e.target.files?.[0])}
          />
        </label>
        {failed && (
          <p role="alert">
            {t('Try a smaller PNG, JPEG or WebP.', 'Essayez un fichier PNG, JPEG ou WebP plus petit.')}
          </p>
        )}
        <Actions
          {...props}
          disabled={!name.trim() || loading || failed}
          label={t('Create kit', 'Créer le kit')}
          submit={submit}
        />
      </div>
    </Dialog>
  )
}
function RGB({hex,fr,change}:{hex:string;fr:boolean;change:(hex:string)=>void}){
  const [draft,set]=useState<{channel:number;value:string}>()
  const valid=/^#[a-f0-9]{6}$/i.test(hex)
  const bytes=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16))
  return <div className="kit-rgb">
    {(fr?['Rouge','Vert','Bleu']:['Red','Green','Blue']).map((name,i)=>
      <label key={name}>{name}
        <input type="number" min={0} max={255} step={1} inputMode="numeric" disabled={!valid}
          value={!valid?'':draft?.channel===i?draft.value:bytes[i]}
          onBlur={()=>set(undefined)}
          onChange={e=>{
            const {value,valueAsNumber:n}=e.target
            if(!value || !Number.isInteger(n) || n<0 || n>255) {
              set({channel:i,value})
              return
            }
            set(undefined)
            change('#'+bytes.map((c,j)=>(i===j?n:c).toString(16).padStart(2,'0')).join('').toUpperCase())
          }}/>
      </label>)}
  </div>
}

export function Palette(props: Editor) {
  const { kit, fr, close } = props
  const t = translator(fr)
  const [colors, change] = useState(kit.colors)
  const [index, select] = useState(0)
  const current = colors[index]
  const roleName=current.role==='ink'?t('Ink · text','Encre · texte'):current.role==='paper'?t('Paper · surface','Papier · fond'):current.role==='accent'?t('Accent · emphasis','Accent · emphase'):t('Supporting colour','Couleur complémentaire')
  const valid = (hex: string) => /^#[a-f0-9]{6}$/i.test(hex)
  const patch = (fields: Partial<typeof current>) =>
    change(colors.map((c, i) => (i === index ? { ...c, ...fields } : c)))
  const brand=brandWithPalette(kit.brand,colors.map(c=>({...c,hex:c.hex.toUpperCase()})))
  const ready = colors.every((c) => valid(c.hex) && c.name.trim()) &&
    validBrand(brand) && colors.filter(c=>!c.role).length===(brand.extraSwatches?.length??0)
  const done = () =>
    props.save({
      ...kit,
      brand,
      colors: colors.map((c) => ({ ...c, hex: c.hex.toUpperCase(), name: c.name.trim() })),
    })
  return (
    <Dialog title={t('Edit palette', 'Modifier la palette')} close={close} onEscape={close} width={670}>
      <div className="file-review kit-editor">
        <strong>{brand.name} · {colors.length} / 16</strong>
        <div className="kit-chips">
          {colors.map((c, i) => (
            <button
              key={i}
              aria-label={c.name}
              data-colour-role={c.role??'extra'}
              aria-pressed={index === i}
              className="kit-chip-colour"
              onClick={() => select(i)}
            >
              <span aria-hidden="true" style={{backgroundColor:valid(c.hex)?c.hex:undefined}}/>
              <small aria-hidden="true">{valid(c.hex)?c.hex.toUpperCase():t('Invalid code','Code invalide')}</small>
            </button>
          ))}
          <button
            aria-label={t('Add colour', 'Ajouter une couleur')}
            disabled={colors.length >= 16}
            onClick={() => {
              change([
                ...colors,
                { hex: ['#FFFFFF','#707070','#4A6B5B','#5879A3','#BA8060','#BDA76C',...Array.from({length:16},(_,n)=>'#'+(0x808080+n).toString(16).toUpperCase())].find(hex=>!colors.some(c=>c.hex.toUpperCase()===hex))!, name: t('Colour ', 'Couleur ') + (colors.length + 1) },
              ])
              select(colors.length)
            }}
          >
            <Plus size={18} />
          </button>
        </div>
        <div className="kit-edit-grid">
          <section className="kit-picker">
            <input
              className="kit-sample"
              type="color"
              aria-label={t('Choose colour', 'Choisir une couleur')}
              value={valid(current.hex) ? current.hex : '#000000'}
              onChange={(e) => patch({ hex: e.target.value })}
            />
            <ColourSpectrum
              name={current.name}
              value={valid(current.hex) ? current.hex : undefined}
              apply={(hex) => patch({ hex })}
              fr={fr}
              compact
            />
          </section>
          <section>
            <small className="kit-colour-role">{roleName}</small>
            <label>
              {t('Colour name', 'Nom de couleur')}
              <input
                maxLength={40}
                value={current.name}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </label>
            <label>
              {t('Hex value', 'Code hexadécimal')}
              <input
                maxLength={7}
                aria-invalid={!valid(current.hex)}
                value={current.hex}
                onChange={(e) => patch({ hex: e.target.value })}
              />
            </label>
            <RGB key={index} hex={current.hex} fr={fr} change={hex=>patch({hex})}/>
            {!current.role&&<button type="button" className="sb" disabled={!valid(current.hex)||!current.name.trim()} onClick={()=>{const next=promoteAccent(colors,index);if(next)change(next)}}>{t('Make accent colour','Utiliser comme couleur d’accent')}</button>}
            {!current.role && (
              <button
                className="sb"
                onClick={() => {
                  change(colors.filter((_, i) => i !== index))
                  select(Math.max(0, index - 1))
                }}
              >
                {t('Remove colour', 'Retirer la couleur')}
              </button>
            )}
          </section>
        </div>
        {!ready&&<small>{t('Use valid, distinct hex colours for extra swatches.','Utilisez des codes hexadécimaux valides et distincts pour les couleurs supplémentaires.')}</small>}
        {ready && (
          <div className="kit-contrast"  role="status" aria-label={t('Palette contrast','Contraste de la palette')}>
            <small>{t('Ink and paper contrast','Contraste encre et papier')} · {contrast(brand.ink,brand.paper).toFixed(2)}:1</small>
            <strong>{current.name} · {t('Selected colour contrast','Contraste de la couleur sélectionnée')}</strong>
            <div className="kit-contrast-pairs">
              {(['ink','paper'] as const).map(role=>{
                const ratio=contrast(current.hex,brand[role])
                return <div key={role} data-pair={role}>
                  <span className="kit-contrast-sample" aria-hidden="true" style={{background:brand[role],color:current.hex}}>Aa</span>
                  <div><b>{role==='ink'?t('On ink','Sur encre'):t('On paper','Sur papier')} · {ratio.toFixed(2)}:1</b>
                    <small>{ratio>=4.5?t('Meets 4.5:1 for normal text','Atteint 4,5:1 pour le texte courant'):t('Below 4.5:1 for normal text','Sous 4,5:1 pour le texte courant')}</small>
                  </div>
                </div>
              })}
            </div>
          </div>
        )}
        <Actions
          {...props}
          disabled={!ready}
          label={t('Save palette', 'Enregistrer la palette')}
          submit={done}
        />
      </div>
    </Dialog>
  )
}

type Scope = { all: boolean; logo: boolean; colors: boolean; fonts: boolean; preserve: boolean }
function stylePages(doc: Project, kit: Kit, scope: Scope, index: number) {
  if(!scope.logo&&!scope.colors&&!scope.fonts)return doc.pages
  return doc.pages.map((page, n) => {
    if ((!scope.all && index !== n) || brandLocked(page) || (scope.preserve && page.ownTheme))
      return page
    const current = page.brand ?? neutral
    const { brand } = kit
    const next = {
      ...current,
      name: brand.name,
      ...(scope.logo ? { logo: brand.logo } : {}),
      ...(scope.colors ? { accent: brand.accent, paper: brand.paper, ink: brand.ink, extraSwatches:brand.extraSwatches?.length?[...brand.extraSwatches]:undefined } : {}),
      ...(scope.fonts ? { font: brand.font, heading: brand.heading,labelStyle:brand.labelStyle?{...brand.labelStyle}:undefined } : {}),
    }
    const styled = scope.colors ? pageColours(page, next) : page
    let result = scope.logo ? withBrand(styled, next) : { ...styled, brand: next }
    if (scope.logo && next.logo && !stack(result).some((l) => l.kind === 'brand')) {
      let logoId = 'kit-logo'
      while (stack(result).some((l) => l.id === logoId)) logoId += '1'
      result = {
        ...result,
        layers: [
          ...stack(result),
          { id: logoId, name: 'Logo', kind: 'brand', x: 0.065, y: 0.048, w: 0.22 },
        ],
      }
    }
    if (scope.fonts && result.layers)
      result = {
        ...result,
        layers: result.layers.map((l) =>
          l.kind === 'text' && !l.locked
            ? { ...l, face: brandFieldFace(brand,l.field)??brand.font, ...(l.field==='label'&&brand.labelStyle?{bold:brand.labelStyle.bold}:{}) }
            : l,
        ),
      }
    return { ...result, ownTheme: scope.all ? undefined : true }
  })
}
export function ApplyKit({
  kit,
  fr,
  close,
  rows,
  apply,
  workspace,
}: Pick<Editor, 'kit' | 'fr' | 'close'> & { rows: Summary[]; apply: EditTarget; workspace:string }) {
  const t = translator(fr)
  const [doc, open] = useState<Project>()
  const [index, select] = useState(0)
  const [busy, wait] = useState(false)
  const [error, report] = useState('')
  const [copy, setCopy] = useState(true)
  const [scope, set] = useState<Scope>({
    all: true,
    logo: !!kit.brand.logo,
    fonts: true,
    colors: true,
    preserve: true,
  })
  const policy=usePolicy()
  const current=useRef(policy);current.current=policy
  const canPhoto=policy.can('assets.read')&&policy.can('projects.read')&&policy.can('projects.write')&&policy.enabled('tool.media')&&workspace===localNamespace()
  const eligible=included.filter(asset=>{
    const key=mediaRule(asset)
    return key&&photoAccess(key).every(k=>policy.enabled(k))
  })
  const kitPhotos=canPhoto?eligible.filter(a=>kit.photos?.includes(a.id)):[]
  const [proof,setProof]=useState<Map<string,BundledPhotoProof>>()
  const [loadingPhotos,loading]=useState(false)
  const [photoError,photoFailed]=useState(false)
  const [photoSource,choosePhoto]=useState('')
  const [chosenTargets,chooseTargets]=useState<string[]>([])
  const begin = useOperation(kit,workspace)
  const beginPhoto=useOperation(doc,kit,workspace,canPhoto,policy.plan,JSON.stringify(policy.matrix),JSON.stringify(policy.licences))
  const beginApply=useOperation(doc,kit,workspace,scope,index,photoSource,chosenTargets,canPhoto,policy.plan,JSON.stringify(policy.matrix),JSON.stringify(policy.licences))
  const options = rows.filter((r) => r.contentType !== 'video')
  const currentProof=new Map([...(proof??[])].filter(([key])=>eligible.some(a=>mediaRule(a)===key)))
  const photoScope={all:scope.all,preserve:scope.preserve,index}
  const targets=doc&&canPhoto?photoTargets(doc,photoScope,currentProof).filter(t=>t.source!==photoSource):[]
  const selectedTargets=targets.filter(t=>chosenTargets.includes(photoTargetKey(t)))
  const sourceIsKit=kitPhotos.some(a=>mediaRule(a)===photoSource)&&currentProof.has(photoSource)&&
    !doc?.imageSources?.some(row=>row.working===currentProof.get(photoSource)?.working)
  const plan:BrandPhotoPlan|undefined=sourceIsKit&&selectedTargets.length>0&&selectedTargets.length===chosenTargets.length?
    {source:photoSource,targets:selectedTargets}:undefined
  const pages = doc ? (plan?replaceBrandPhotos(doc,stylePages(doc,kit,scope,index),photoScope,currentProof,plan):stylePages(doc,kit,scope,index)) : []
  const changed = pages.filter((p, n) => p !== doc?.pages[n]).length
  const labels = {
    all: t('Apply to all pages', 'Appliquer à toutes les pages'),
    logo: t('Logo', 'Logo'),
    colors: t('Brand colours', 'Couleurs de marque'),
    fonts: t('Heading and body fonts', 'Polices de titre et de texte'),
    preserve: t('Preserve custom themes', 'Préserver les thèmes personnalisés'),
  }
  const failure = t(
    'Cannot update this project. Check its version, size and permissions.',
    'Vérifiez la version, la taille et les droits du projet.',
  )
  function resetPhotos(){setProof(undefined);choosePhoto('');chooseTargets([]);photoFailed(false);loading(false)}
  async function preparePhotos() {
    if(!doc||!canPhoto||!kitPhotos.length||loadingPhotos||proof)return
    const guard=beginPhoto()
    loading(true);photoFailed(false)
    try{
      const keys=new Set([...candidateKeys(doc,{all:true,preserve:false,index:0}),...kitPhotos.map(a=>mediaRule(a)!)])
      const values=new Map<string,BundledPhotoProof>()
      for(const asset of eligible){
        const key=mediaRule(asset)!
        if(!keys.has(key))continue
        const bundled=await jpegSource(asset.src)
        guard()
        if(!validLayerPhoto(bundled))throw Error()
        const working=await workingHash(bundled)
        guard()
        values.set(key,{photo:bundled,working})
      }
      if(workspace!==localNamespace())throw Error()
      setProof(values)
    }catch(e){if((e as Error)?.name!=='AbortError')photoFailed(true)}
    finally{loading(false)}
  }
  function checkPlan(){
    if(!plan)return
    const r=current.current
    if(workspace!==localNamespace()||!r.can('assets.read')||!r.can('projects.read')||!r.can('projects.write')||
      !r.enabled('tool.media')||!kit.photos?.some(id=>'photo.studio-'+id===plan.source)||
      [plan.source,...plan.targets.map(t=>t.source)].some(key=>photoAccess(key).some(k=>!r.enabled(k))))throw Error()
  }
  async function load(key: string) {
    const guard = begin()
    resetPhotos()
    report('')
    open(undefined)
    select(0)
    if (!key) return
    wait(true)
    try {
      const next = await request<Project>('/' + encodeURIComponent(key))
      guard()
      if (
        next.id !== key ||
        next.videoProject ||
        next.revision !== options.find((row) => row.id === key)?.revision
      )
        throw Error()
      open(next)
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') report(failure)
    } finally {
      wait(false)
    }
  }
  async function submit() {
    if (!doc || busy) return
    if(chosenTargets.length&&!plan)return
    const active=beginApply()
    const guard=()=>{active();checkPlan()}
    wait(true)
    try {
      guard()
      await apply(doc, index, guard, (base) => ({
        pages: plan?replaceBrandPhotos(base,stylePages(base,kit,scope,index),photoScope,currentProof,plan):stylePages(base, kit, scope, index),
        imageSources: base.imageSources,
      }), copy?'copy':'edit')
    } catch (e) {
      if ((e as Error)?.name !== 'AbortError') report(copy?
        t('Cannot create the copy. Check the saved source, size and project or media permissions.',
          'Impossible de créer la copie. Vérifiez la source, la taille et les droits du projet ou des médias.'):failure)
    } finally {
      wait(false)
    }
  }
  const cancel = () => {
    if (!busy) close()
  }
  return (
    <Dialog
      title={t('Apply ', 'Appliquer ') + kit.brand.name}
      close={cancel}
      onEscape={cancel}
      width={740}
    >
      <div className="file-review kit-editor kit-apply-editor">
        <div className="kit-edit-grid">
          <div className="kit-preview">
            {doc ? (
              <Preview p={pages[index]} format={doc.format} lang={doc.locale} scale={0.36} />
            ) : (
              <small>
                {t('Choose a project to preview', 'Sélectionnez un projet pour voir l’aperçu')}
              </small>
            )}
          </div>
          <section>
            <label>
              {t('Project', 'Projet')}
              <select value={doc?.id ?? ''} disabled={busy} onChange={(e) => void load(e.target.value)}>
                <option value="">{t('Select a project', 'Sélectionner un projet')}</option>
                {options.map((row) => (
                  <option key={row.id} value={row.id}>
                    {row.name}
                  </option>
                ))}
              </select>
            </label>
            {doc && doc.pages.length > 1 && (
              <label>
                Page
                <select value={index} disabled={busy} onChange={(e) => {if(!scope.all)chooseTargets([]);select(Number(e.target.value))}}>
                  {doc.pages.map((p, i) => (
                    <option key={p.id} value={i}>
                      Page {i + 1}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {(Object.keys(labels) as (keyof Scope)[]).map((key) => (
              <label key={key}>
                <input
                  type="checkbox"
                  aria-label={labels[key]}
                  disabled={busy || (key === 'logo' && !kit.brand.logo)}
                  checked={scope[key]}
                  onChange={(e) => {if(key==='all'||key==='preserve')chooseTargets([]);set({ ...scope, [key]: e.target.checked })}}
                />
                {labels[key]}
                {key==='logo'&&kit.brand.logo&&<small>{t('Primary artwork','Logo principal')}</small>}
              </label>
            ))}
            {doc&&kitPhotos.length>0&&<details key={doc.id} className="kit-photo-replacement" onToggle={e=>{if(e.currentTarget.open)void preparePhotos()}}>
              <summary>{t('Replace selected photos','Remplacer des photos sélectionnées')}{plan?' · '+plan.targets.length:''}</summary>
              <small>{t('Optional. Only verified included photos in unlocked, ungrouped layers. Frame and styling stay; crop resets. Review image captions and alt text.','Facultatif. Uniquement les photos incluses vérifiées dans des calques libres et non groupés. Cadre et style conservés ; recadrage réinitialisé. Vérifiez légendes et textes alternatifs.')}</small>
              {loadingPhotos&&<progress aria-label={t('Checking photo sources','Vérification des sources')}/>}
              {photoError&&<p role="alert">{t('Could not verify photo sources. No replacement will be applied.','Impossible de vérifier les sources. Aucun remplacement ne sera effectué.')}</p>}
              {proof&&<><div className="kit-brand-photo-choices" role="group" aria-label={t('Brand replacement photo','Photo de marque de remplacement')}>
                {kitPhotos.filter(a=>{
                  const item=currentProof.get(mediaRule(a)!)
                  return item&&!doc.imageSources?.some(row=>row.working===item.working)
                }).map(a=><button type="button" key={a.id} aria-label={a.name} aria-pressed={photoSource===mediaRule(a)} disabled={busy}
                  onClick={()=>{choosePhoto(mediaRule(a)!);chooseTargets([])}}>
                  <img src={a.src} alt=""/><small>{a.name}</small>
                </button>)}
              </div>
              {photoSource&&<div className="kit-photo-targets" role="group" aria-label={t('Photo layers to replace','Calques photo à remplacer')}>
                {targets.length===0&&<small>{t('No verified editable photo layers in this scope.','Aucun calque photo modifiable vérifié dans cette portée.')}</small>}
                {targets.map(target=>{
                  const key=photoTargetKey(target)
                  return <label key={key}><input type="checkbox" disabled={busy} checked={chosenTargets.includes(key)} onChange={e=>{
                    chooseTargets(e.target.checked?[...chosenTargets,key]:chosenTargets.filter(k=>k!==key))
                    if(scope.all)select(target.index)
                  }}/><span>{t('Page','Page')} {target.index+1} · {target.name}</span></label>
                })}
              </div>}
              {chosenTargets.length>0&&<button type="button" className="sb" disabled={busy} onClick={()=>chooseTargets([])}>{t('Clear photo selection','Effacer la sélection photo')}</button>}
              </>}
            </details>}
            {doc && (
              <small>
                {changed}{' '}
                {t(
                  'pages affected. Locked branding stays unchanged.',
                  'pages concernées. Les éléments verrouillés restent inchangés.',
                )}
              </small>
            )}
            <div className="kit-copy-choice">
              <label>
                <input type="checkbox" disabled={busy} checked={copy} onChange={e=>setCopy(e.target.checked)}/>
                {t('Apply to a new copy','Appliquer à une nouvelle copie')}
              </label>
              <small>{copy?t('A new editable project opens. The saved original stays unchanged.',
                'Un nouveau projet modifiable s’ouvre. L’original reste inchangé.'):
                t('Changes apply to the saved project. Undo is available in the editor.',
                  'Les modifications s’appliquent au projet enregistré. Annuler est disponible dans l’éditeur.')}</small>
            </div>
          </section>
        </div>
        <Actions
          {...{ fr, busy, error, close }}
          label={copy?t('Apply to copy','Appliquer à la copie'):t('Apply kit', 'Appliquer le kit')}
          disabled={
            !changed ||
            !(scope.logo || scope.fonts || scope.colors || plan) ||
            (chosenTargets.length>0&&!plan) ||
            pages.some((p) => stack(p).length > 64)
          }
          submit={() => void submit()}
        />
      </div>
    </Dialog>
  )
}
