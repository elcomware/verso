import { usePolicy } from '../../app/Policy'
import { blockedLayerKey, requireLayers } from '../creative/access'
import { useEffect, useState } from 'react'
import { captureLayers, duplicateLayers, pasteLayers, removeLayer, removeGroup, lockGroup, toggleGroupVisibility, ungroup, type LayerClip } from './layerFolders'
import { inFolder, pathOf, withPath } from './folderTree'
import { stack } from './layers'
import {containerPaths,createContainer,editContainer,reorderEmpty,withoutContainer,validContainers,type Flow,type FlowOptions} from './containers'
import { id, type Page } from '../projects/model'
import type { Scene } from '../rendering/scene'

type Options = {
  p: Page
  scene: Scene
  selection: string
  select: (id?:string,edit?:boolean,single?:boolean,key?:string) => void
  change: (delta: Partial<Page>) => void
  notify: (message: string) => void
  disabled: boolean
  single: boolean
  selectedFolder?: string
  multi?: Set<string>
  selectMany?:(ids:string[])=>void
  fr: boolean
}

export function useLayerActions({ p, scene, selection, select, change, notify, disabled, single, selectedFolder, fr, multi, selectMany }: Options) {
  // Local clipboard only, scoped to this mounted editor. No clipboard permissions
  // or persistent copies of users' artwork on a shared device.
  const [clipboard, store] = useState<LayerClip | null>(null)
  const [repeats, increment] = useState(0)
  useEffect(() => {
    increment(0)
  }, [p.id])
  const rights=usePolicy()
  const layers = stack(p)
  const at = layers.findIndex((l) => l.id === selection)
  const current = layers[at]
  const folder = selectedFolder || current?.folderId
  const whole = !single && folder
  const together=!!multi&&multi.size>1
  const groupLocked = (key: string) => layers.some(l => inFolder(l, key) && l.locked)
  const lockedFolder = !!whole && groupLocked(whole)
  function toggleLock(key = folder) {
    if (!key) return
    change({ layers: lockGroup(p, key, !groupLocked(key)) })
  }
  function deleteGroup(key = folder) {
    if (!key || groupLocked(key)) return
    change({ layers: removeGroup(p, key),containers:withoutContainer(p,key) })
    if ((current && inFolder(current, key)) || selectedFolder===key) select()
  }
  function toggleVisibility(key: string) {
    if (!key || groupLocked(key)) return
    const next = toggleGroupVisibility(p, key)
    if (next.some((l, i) => l !== layers[i])) change({ layers: next })
  }
  function nameFor(layout?:Flow) {
    const base=layout==='row'?(fr?'Rangée':'Row'):layout==='column'?(fr?'Colonne':'Column'):(fr?'Groupe':'Group')
    const names=new Set([...containerPaths(p).values()].map(path=>path.at(-1)!.name))
    let count=1
    while(names.has(base+' '+count))count++
    return base+' '+count
  }
  function limit() {
    notify(fr?'Vérifiez les verrous et les limites de 8 niveaux et 64 conteneurs.':'Check locks and the limits of 8 levels and 64 containers.')
    return false
  }
  function newGroup(parent?:string,layout?:Flow) {
    if(!rights.requireAccess('layer.group'))return false
    const key=id()
    const patch=createContainer(p,{id:key,name:nameFor(layout),parent,layout})
    if(!patch)return limit()
    change(patch)
    select('',false,false,key)
    return true
  }
  function updateGroup(key:string,name:string,layout?:Flow,options?:FlowOptions) {
    if(!rights.can('projects.write')||!rights.requireAccess('layer.group'))return false
    const patch=editContainer(p,key,name,layout,options)
    if(!patch)return limit()
    change(patch)
    return true
  }
  function groupPair(first:string,second?:string) {
    const start=layers.find(l=>l.id===first)
    if(!start)return newGroup()
    const branch=!second&&whole?whole:undefined
    const prefix=pathOf(start)
    if(branch)prefix.splice(prefix.findIndex(f=>f.id===branch))
    const parent=prefix.at(-1)?.id
    if(second&&!layers.some(l=>l.id===second&&l.folderId===parent))return false
    const node={id:id(),name:nameFor()}
    const patch=createContainer(p,{...node,parent})
    if(!patch)return limit()
    const chosen=layers.filter(l=>together?multi.has(l.id):branch?inFolder(l,branch):l.id===first||l.id===second)
    if(together&&chosen.some(l=>l.folderId!==parent))return limit()
    if(chosen.some(l=>l.locked||pathOf(l).length>=8))return limit()
    if(branch)patch.containers=patch.containers!.map(c=>c.id===branch?{...c,parent:node.id}:c)
    patch.layers=layers.map(l=>chosen.includes(l)?withPath(l,[...prefix,node,...pathOf(l).slice(prefix.length)]):l)
    if(!validContainers({...p,...patch}))return limit()
    change(patch)
    select(first,false,false,node.id)
    return true
  }
  function dissolve(key = folder) {
    if (!key || groupLocked(key)) return
    change({ layers: ungroup(p, key),containers:withoutContainer(p,key,true) })
    select(current?.id,false,true)
  }
  function reorder(delta: number) {
    if(!current&&selectedFolder){
      const containers=reorderEmpty(p,selectedFolder,delta)
      if(containers)change({containers})
      return
    }
    if (!current || current.locked || lockedFolder) return
    const chosen = (l: typeof current) => together?multi.has(l.id):whole ? inFolder(l, whole) : l.id === current.id
    const block = layers.filter(chosen)
    if(block.some(l=>l.locked))return
    const next = layers.filter(l => !chosen(l))
    const edge = layers.indexOf(delta > 0 ? block[block.length - 1] : block[0])
    const spot = layers.slice(0, edge).filter(l => !chosen(l)).length
    next.splice(Math.max(0, Math.min(spot + delta, next.length)), 0, ...block)
    change({ layers: next })
  }
  const selectionLayers=together?layers.filter(l=>multi.has(l.id)):whole?layers.filter(l=>inFolder(l,whole)):current?[current]:[]
  function copy() {
    if(!rights.requireAccess('layer.copy'))return
    if (!current||!requireLayers(selectionLayers,rights)) return
    store(captureLayers(p, scene, current, single, folder, multi))
    increment(0)
    notify(whole ? (fr ? 'Groupe copié' : 'Group copied') : (fr ? 'Calque copié' : 'Layer copied'))
  }
  function insert(clip: LayerClip, repeat: number) {
    try {
      if(!requireLayers(clip.layers,rights))return false
      const pasted = pasteLayers(p, clip, repeat)
      change({ layers: pasted.layers,...('containers' in pasted ? {containers:pasted.containers} : {}) })
      const added=pasted.layers.slice(layers.length)
      if(selectMany&&added.length>1&&added.every(l=>!l.folderId))selectMany(added.map(l=>l.id))
      else select(pasted.selection)
      return true
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Cannot paste the selected layers.')
      return false
    }
  }
  function paste() {
    if(!rights.requireAccess('layer.paste'))return
    if (clipboard && insert(clipboard, repeats)) increment(repeats + 1)
  }
  function duplicate() {
    if(!rights.requireAccess('layer.duplicate'))return
    if (!current) return
    try {
      if(!requireLayers(selectionLayers,rights))return
      if(together&&selectMany){
        const copy=pasteLayers(p,captureLayers(p,scene,current,true,undefined,multi))
        const added=copy.layers.slice(layers.length).map((l,i)=>withPath(l,pathOf(selectionLayers[i])))
        change({layers:[...layers,...added]})
        selectMany(added.map(l=>l.id))
        return true
      }
      const copy = duplicateLayers(p, scene, current, single, folder)
      if (!copy) return limit()
      change({ layers: copy.layers, ...('containers' in copy ? { containers: copy.containers } : {}) })
      select(copy.selection, false, single, copy.folder)
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Cannot duplicate the selected layers.')
    }
  }
  function remove() {
    if (!current || current.locked) return
    if(together){
      if(selectionLayers.some(l=>l.locked))return
      const rest=selectionLayers.reduce((layers,layer)=>removeLayer({...p,layers},layer),layers)
      change({layers:rest})
      select()
      return
    }
    if (whole) return deleteGroup(whole)
    change({ layers: removeLayer(p, current) })
    select()
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        disabled ||
        e.defaultPrevented ||
        e.altKey ||
        !(e.ctrlKey || e.metaKey) ||
        document.querySelector('dialog[open]')
      )
        return
      const el = e.target as HTMLElement
      if (el.isContentEditable || el.closest?.('input,textarea,select')) return
      const k = e.key.toLowerCase()
      if (e.shiftKey && k !== 'g') return
      if (k === 'v' && clipboard) paste()
      else if(k==='g'&&e.shiftKey&&folder&&!together)dissolve()
      else if(k==='g'&&!e.shiftKey){if(rights.requireAccess('layer.group'))groupPair(selection)}
      else if (!current) return
      else if (k === 'd') duplicate()
      else if (k === 'c' && !window.getSelection()?.toString()) copy()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  return {
    copy,
    paste,
    duplicate,
    remove,
    reorder,
    hasClipboard: !!clipboard,
    blockedCopy:blockedLayerKey(selectionLayers,rights),
    blockedPaste:clipboard?blockedLayerKey(clipboard.layers,rights):undefined,
    lockedFolder,
    groupLocked,
    toggleLock,
    toggleVisibility,
    deleteGroup,
    newGroup,
    updateGroup,
    groupPair,
    dissolve,
  }
}
