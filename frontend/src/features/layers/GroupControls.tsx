import { ActionIcon } from '../../ui/ActionIcon'
import { useMemo, useState } from 'react'
import {
  AlignHorizontalJustifyCenter, AlignHorizontalJustifyStart, AlignHorizontalJustifyEnd,
  AlignVerticalJustifyStart, AlignVerticalJustifyCenter, AlignVerticalJustifyEnd,
  LayoutPanelTop, Move, Eye, EyeOff, Columns2, CopyPlus, Folder, FolderPlus, Group, Layers3, LayoutGrid, LockKeyhole, LockKeyholeOpen,
  MoveHorizontal, MoveVertical, Rows2, AlignHorizontalSpaceBetween, AlignVerticalSpaceBetween, Trash2, Ungroup, UserRound, type LucideIcon,
} from 'lucide-react'
import { ColourShortcut, SelectionColours } from '../canvas/SelectionColours'
import type { useCanvas } from '../canvas/Canvas'
import { groupContents, layerBounds, type GroupLayout } from './layerGroupGeometry'
import type { Layer } from './layers'
import type { Format, Page, Project } from '../projects/model'
import { GraphicInspector } from '../editor/VisualObjects'
import type { PropertyJump } from '../editor/settingIndex'
import { LayoutProperties } from './LayoutProperties'
import { layoutSettings } from './gridSettings'
import { inFolder, maxDepth, pathOf } from './folderTree'
import { ContainerLayout, ContainerName, ParentPath } from './ContainerProperties'
import { GroupSection, GroupSections } from './GroupSections'
import { GroupAppearance } from './GroupAppearance'
import { GroupMotion } from './GroupMotion'
import { usePolicy } from '../../app/Policy'
import { readGraphic } from '../editor/graphicEditing'
import { PortraitProperties } from './PortraitProperties'
import { StackOrder } from './StackOrder'
import { distributeLayers,layerTitle } from './layerFolders'
import { Num } from '../../ui/NumberField'

export { GroupContext } from './GroupContext'

type Engine = ReturnType<typeof useCanvas>

function Action({ title, Icon, run, disabled = false, label }: {
  title: string
  Icon: LucideIcon
  run: () => void
  disabled?: boolean
  label?: string
}) {
  return <button type="button" className="pe-btn" title={title} aria-label={title} disabled={disabled}
    onClick={e => { e.preventDefault(); run() }}><ActionIcon icon={Icon}/>{label}</button>
}

function Lock({ a, layer, suffix = '' }: { a: Engine; layer: Layer; suffix?: string }) {
  const key = layer.folderId!
  const locked = a.layerTools.groupLocked(key)
  const title = locked ? a.fr ? 'Déverrouiller le groupe' : 'Unlock group'
    : a.fr ? 'Verrouiller le groupe' : 'Lock group'
  return <Action title={title + suffix} Icon={locked ? LockKeyhole : LockKeyholeOpen}
    run={() => a.layerTools.toggleLock(key)} />
}

export function GroupHeading({ a, layer, select, layout }: {
  a: Engine; layer: Layer; select: () => void; layout?: 'row'|'column'
}) {
  const name = layer.folderName!, key = layer.folderId!
  const members = a.scene.items.filter(it => inFolder(it.l, key))
  const locked = a.layerTools.groupLocked(key)
  const empty = !members.length
  const hidden = !empty && (members.some(it => it.l.hiddenBy === key) || members.every(it => it.l.hidden))
  const inherited = hidden && members.every(it => it.l.hiddenBy && it.l.hiddenBy !== key)
  const visibility = hidden ? (a.fr ? 'Afficher le groupe ' : 'Show group ') : (a.fr ? 'Masquer le groupe ' : 'Hide group ')
  const title = (a.fr ? 'Sélectionner le groupe ' : 'Select group ') + name
  const selected = a.activeFolder === key
  const Icon = layout === 'row' ? Columns2 : layout === 'column' ? Rows2 : empty ? Folder : Group
  const kind = layout === 'row' ? (a.fr?'Rangée':'Row') : layout === 'column' ? (a.fr?'Colonne':'Column') : ''
  return <>
    <button type="button" className="pe-group-pick" data-outline-path={'group-' + key} title={title} aria-label={title}
      aria-pressed={selected} data-hint={kind ? title + ' · ' + kind : undefined}
      aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown Alt+ArrowLeft Alt+ArrowRight"
      onFocus={e => {
        if (!selected && e.currentTarget.matches(':focus-visible')) a.selectGroup(layer.id, key)
      }}
      onClick={e => { e.preventDefault(); select() }}>
      <ActionIcon icon={Icon}/><span>{name}</span>
    </button>
    <Action title={(a.fr ? 'Nouveau sous-groupe dans ' : 'New subgroup in ') + name} Icon={FolderPlus}
      disabled={locked || pathOf(layer).length >= maxDepth} run={() => a.layerTools.newGroup(key)} />
    <Action title={(a.fr ? 'Supprimer le groupe ' : 'Delete group ') + name} Icon={Trash2}
      disabled={locked} run={() => a.layerTools.deleteGroup(key)} />
    {empty ? <Action title={(a.fr ? 'Verrouiller le groupe ' : 'Lock group ') + name} Icon={LockKeyholeOpen}
      disabled run={() => a.layerTools.toggleLock(key)}/> : <Lock a={a} layer={layer} suffix={' ' + name}/>}
    <Action title={visibility + name} Icon={hidden ? EyeOff : Eye} disabled={empty || inherited || locked}
      run={() => a.layerTools.toggleVisibility(key)} />
  </>
}

export function GroupBar({ a, details }: { a: Engine; details: () => void }) {
  const { layer, locked } = a.group!
  return <div className="pe-text-tools pe-image-tools" role="toolbar" aria-label={a.fr ? 'Actions du groupe' : 'Group actions'}>
    <Action title={a.fr ? 'Réglages du groupe' : 'Group settings'} Icon={Group} run={details}
      label={a.fr ? 'Groupe' : 'Group'} />
    <ColourShortcut a={a} details={details}/>
    <Lock a={a} layer={layer} />
    <Action title={a.fr ? 'Dupliquer le groupe sélectionné' : 'Duplicate selected group'} Icon={CopyPlus} run={a.duplicate} />
    <Action title={a.fr ? 'Dissocier le groupe' : 'Ungroup selection'} Icon={Ungroup}
      disabled={locked} run={() => a.layerTools.dissolve()} />
    <Action title={a.fr ? 'Supprimer le groupe sélectionné' : 'Delete selected group'} Icon={Trash2}
      disabled={locked} run={a.remove} />
  </div>
}

export function GroupInspector({ a, hide, page, project, format, change, jump }: {
  project: Project
  a: Engine; hide: () => void; page: Page; format: Format; change:(patch:Partial<Page>)=>void; jump?:PropertyJump
}) {
  const group = a.group!
  const { layer, locked, items } = group
  const t = (en: string, fr: string) => a.fr ? fr : en
  const rights=usePolicy()
  const graphic=useMemo(()=>rights.enabled('tool.graphics')&&readGraphic(page,layer.folderId!,a.fr?'fr':'en',format),[page,format,layer.folderId,a.fr,rights])
  const portrait=items.length===10&&items.every(({l})=>l.kind==='element'&&l.elementId!>=151&&l.elementId!<=190&&l.folderId===layer.folderId)
  const [gap, setGap] = useState(12)
  const [padding, setPadding] = useState(12)
  const [error, warn] = useState(false)
  const [columns, setColumns] = useState(2)
  const [align, setAlign] = useState(0.5)
  const settings=layoutSettings(page,layer.folderId!)
  const contents = groupContents(group)
  const children = new Map<string, Layer>()
  for (const { l } of items) {
    const child = pathOf(l)[pathOf(layer).length]
    if (child && !children.has(child.id)) children.set(child.id, l)
  }
  for(const child of page.containers??[]){
    if(child.parent===layer.folderId&&!children.has(child.id))children.set(child.id,{kind:'box',id:'',folderId:child.id,folderName:child.name})
  }
  const scale = a.pixelWidth / a.scene.w
  const modes: [GroupLayout, string, LucideIcon][] = [
    ['column', t('Stack', 'Pile'), Rows2],
    ['row', t('Row', 'Rangée'), Columns2],
    ['grid', t(columns + ' columns', columns + ' colonnes'), LayoutGrid],
  ]
  const manual=<GroupSection tab="Layout" icon={LayoutGrid} locked={locked}
    title={settings?t('Free arrangement','Disposition libre'):t('Arrange contents','Répartir le contenu')}
    keywords={settings?'free arrangement disposition libre':'arrange contents spacing gap padding grid columns align stack distribute vertical horizontal position espace marge grille colonnes alignement pile répartir'}>
        {settings&&<ContainerLayout a={a} page={page}/>}
        <div className="pe-pair">
          <div><small>{t('Gap', 'Espacement')}</small>
            <Num text={t('Gap', 'Espacement')} caption="↔" min={0} max={a.pixelWidth} value={gap}
              change={n => { setGap(n); warn(false) }} /></div>
          <div><small>{t('Padding', 'Marge interne')}</small>
            <Num text={t('Padding', 'Marge interne')} caption="↦" min={0} max={a.pixelWidth} value={padding}
              change={n => { setPadding(n); warn(false) }} /></div>
        </div>
        <div className="pe-pair ss-group-grid">
          <label>{t('Grid columns', 'Colonnes')}
            <select data-access="action.layers.grid_columns" value={columns} onChange={e=>setColumns(Number(e.target.value))}>
              {[2,3,4,5,6].map(c=><option key={c}>{c}</option>)}
            </select>
          </label>
          <label>{t('Cell alignment', 'Alignement')}
            <select data-access="action.layers.cell_alignment" value={align} onChange={e=>setAlign(Number(e.target.value))}>
              <option value="0">{t('Start','Début')}</option>
              <option value="0.5">{t('Center','Centré')}</option>
              <option value="1">{t('End','Fin')}</option>
            </select>
          </label>
        </div>
        <div className="pe-group-layouts">
          {modes.map(([mode, name, Icon]) => <Action key={mode} Icon={Icon} label={name} title={name}
            run={() => warn(!a.layoutGroup(mode, gap, padding, columns, align))} />)}
        </div>
        {!children.size&&contents.length>=3&&<div className="pe-pair">
          {(['x','y'] as const).map(axis=><Action key={axis}
            title={axis==='x'?t('Distribute horizontally','Répartir horizontalement'):t('Distribute vertically','Répartir verticalement')}
            label={axis==='x'?t('Horizontal','Horizontal'):t('Vertical','Vertical')}
            Icon={axis==='x'?AlignHorizontalSpaceBetween:AlignVerticalSpaceBetween}
            disabled={contents.some(it=>it.l.hidden)}
            run={()=>{
              try {change({layers:distributeLayers(page,a.scene,new Set(contents.map(it=>it.l.id)),axis)});warn(false)}
              catch{warn(true)}
            }}/>)}
        </div>}
        {contents.length < items.length && <small>{t('The back panel stays in place.', 'Le fond reste en place.')}</small>}
        {error && <small role="alert">{t('Enlarge the group or reduce the gap and padding.', 'Agrandissez le groupe ou réduisez les marges et les espaces.')}</small>}
      </GroupSection>
  const parent=layer.ancestors?.at(-1)
  const frame=parent?layerBounds(a.scene.items.filter(it=>inFolder(it.l,parent.id))):{x:0,y:0,w:a.scene.w,h:a.scene.h}
  const aligners=[
    ['x',0,AlignHorizontalJustifyStart,t('Align group left','Aligner à gauche')],
    ['x',.5,AlignHorizontalJustifyCenter,t('Centre group horizontally','Centrer horizontalement')],
    ['x',1,AlignHorizontalJustifyEnd,t('Align group right','Aligner à droite')],
    ['y',0,AlignVerticalJustifyStart,t('Align group top','Aligner en haut')],
    ['y',.5,AlignVerticalJustifyCenter,t('Centre group vertically','Centrer verticalement')],
    ['y',1,AlignVerticalJustifyEnd,t('Align group bottom','Aligner en bas')],
  ] as const
  const video=rights.enabled('video')
  return <GroupSections a={a} hide={hide} jump={jump} name={<ContainerName a={a} page={page}/>}
    actions={<Lock a={a} layer={layer}/>} path={<ParentPath a={a} page={page}/>}
    colours={<SelectionColours a={a}/>} initial={graphic||portrait?'Content':'Layout'} motion={video}
    footer={<div className="pe-edit-foot ss-group-foot">
      <small>{items.length} {t('layers','calques')}</small>
      <Action title={t('Duplicate selected group','Dupliquer le groupe sélectionné')} Icon={CopyPlus} run={a.duplicate}/>
      <Action title={t('Ungroup','Dissocier')} label={t('Ungroup','Dissocier')} Icon={Ungroup}
        disabled={locked} run={()=>a.layerTools.dissolve()}/>
      <Action title={t('Delete group','Supprimer le groupe')} Icon={Trash2} disabled={locked} run={a.remove}/>
    </div>}>
    {locked&&<small className="ss-group-locked">{t('Unlock the group to edit its members.', 'Déverrouillez le groupe pour le modifier.')}</small>}
    {(graphic||portrait)&&<GroupSection tab="Content" locked={locked} title={portrait?t('Portrait','Personnage'):t('Graphic','Graphique')} icon={portrait?UserRound:Group}
      keywords={portrait?'portrait face skin hair clothing detail couleur personnage visage peau cheveux vêtement':
        'graphic chart measure percent values theme accent position data label graphique mesure valeur légende thème '+(graphic&&graphic.name)}>
      {portrait&&<PortraitProperties group={group} fr={a.fr} page={page} format={format} change={change}/>}
      {graphic&&<GraphicInspector group={group} fr={a.fr} page={page} format={format} change={change}/>}
    </GroupSection>}
    <GroupSection tab="Content" title={t('Edit a layer','Modifier un calque')} icon={Layers3} detail={items.length}
      keywords={'content layers children groups contenu calques groupes '+items.map(it=>layerTitle(it.l,it.raw)).join(' ')}>
      <div className="pe-group-members">
        {[...children].map(([key,l])=><button type="button" key={'child-'+key} onClick={()=>a.selectGroup(l.id,key)}>
          <Group/><span>{pathOf(l).find(f=>f.id===key)?.name}</span>
        </button>)}
        {items.filter(it=>it.l.folderId===layer.folderId).reverse().map(({l,raw})=>
          <button type="button" key={l.id} onClick={()=>a.selectMember(l.id)}>
            <span>{layerTitle(l,raw)||l.kind}</span>{l.locked&&<LockKeyhole/>}
          </button>)}
      </div>
    </GroupSection>
    {settings?<LayoutProperties key={layer.folderId} settings={settings} fr={a.fr} page={page} format={format}
      width={a.pixelWidth} commit={layers=>{
        if(locked)return
        if(!layers.some(l=>l.id===a.selection))a.selectGroup(settings.members[0].id,layer.folderId!)
        change({layers})
      }}/>:<GroupSection tab="Layout" title={t('Auto layout','Disposition automatique')} icon={LayoutPanelTop}
        keywords="auto layout free row column disposition automatique libre rangée colonne" locked={locked}>
        <ContainerLayout a={a} page={page} label={false}/>
      </GroupSection>}
    <GroupSection tab="Layout" section="Position" icon={Move} title={t('Position & size','Position et taille')} locked={locked}
      keywords="position dimensions width height x y alignment centre scale taille largeur hauteur alignement" detail="px">
      <div className="ss-matrix" role="group" aria-label={parent?t('Align inside parent','Aligner dans le parent'):t('Align to page','Aligner sur la page')}>
        {aligners.map(([axis,r,Icon,label])=>
          <Action key={axis+r} Icon={Icon} title={label} run={()=>{
            const size=axis==='x'?'w':'h'
            const next=(frame[axis]+(frame[size]-group[size])*r)*scale
            if(axis==='x')a.placeGroup(next)
            else a.placeGroup(undefined,next)
          }}/>)}
      </div>
      <div className="pe-pair">
        <Num text="X" value={group.x*scale} min={0} max={Math.max(0,a.pixelWidth-group.w*scale)} change={x=>a.placeGroup(x)}/>
        <Num text="Y" value={group.y*scale} min={0} max={Math.max(0,a.pixelHeight-group.h*scale)} change={y=>a.placeGroup(undefined,y)}/>
        <Num text={t('Width','Largeur')} caption={<MoveHorizontal/>} value={group.w*scale}
          min={1} max={a.pixelWidth} change={w=>a.resize(w)}/>
        <Num text={t('Height','Hauteur')} caption={<MoveVertical/>} value={group.h*scale}
          min={1} max={a.pixelHeight} change={h=>a.resize(undefined,h)}/>
      </div>
      <small>{t('Resizing scales all layers together.', 'Les calques conservent leurs proportions.')}</small>
    </GroupSection>
    <GroupSection tab="Layout" section="Stack order" icon={Layers3} title={t('Stack order','Ordre des calques')} locked={locked}
      keywords="layer stacking order send backward back bring forward front ordre calques avancer reculer plan">
      <StackOrder a={a}/>
    </GroupSection>
    {manual}
    <GroupAppearance a={a} page={page} change={change} allowPanel={!portrait&&!graphic&&!settings}/>
    {video&&<GroupMotion project={project} a={a} page={page} change={change}/>}
  </GroupSections>
}
