/// <reference types="vite/client" />
import { included } from '../media/mediaStore'
import { features } from '../../app/release'
import { packNames } from '../plans/buildAccess'
import { photograph } from '../packs/photography'
import { sections, alternateAlt } from '../packs/sections'
import { jpegSource } from '../catalog/catalog'
import { entitled, type Pack, type Rights } from './access'

const previews = import.meta.glob<string>('../../../../assets/builtin/images/preview/*.webp',{eager:true, import:'default',query:'?url'})
const originals = import.meta.glob<string>('../../../../assets/builtin/images/creative/*.jpg',{import:'default',query:'?inline'})
export const original = (key:string) => originals['../../../../assets/builtin/images/creative/'+key+'.jpg']()
export const sample = (key:string) => previews['../../../../assets/builtin/images/preview/'+key+'.webp']
export type Photo = {
  id:string; label:readonly [string,string]; keywords:string; pack?:Pack; preview:string
  load:()=>Promise<string>
}
const titles = ['Ombre et lumière','Premières lueurs','Havre de paix','Forme moderne','Création','À table',
  'Soin du corps','Nouvelles voix','Lignes côtières','Vue sur l’île','Soie en mouvement','Le son','En fleurs','Après la tombée de la nuit','Jour de course']
const beauty = [
  ['Fragrance portrait','Portrait parfumé'],['Testing a fragrance','Essai de parfum'],['Bottle and cap','Flacon et bouchon']
] as const
// The editor, media picker and template compiler reference the same original.
export const photos:Photo[] = [
  ...(['listening','goals','conversation','progress'] as const).map((name,i):Photo=>{
    const id='english-'+name
    const labels = [['Listening practice','Exercice d’écoute'],['Daily checklist','Objectif du jour'],
      ['Language partners','Partenaires de conversation'],['Learner with books','Lecteur et ses livres']] as const
    return {id,label:labels[i],pack:'Violet Grid',keywords:'Indigo Wave education anglais English language learning IA AI',
      preview:sample(id),load:()=>original(id)}
  }),
  ...beauty.map((label,i):Photo=>{
    const key='beauty-'+(i+1)
    return {id:key,label,pack:'Coral Noir',keywords:'beauty beauté perfume parfum product IA AI',
      preview:sample(key),load:()=>original(key)}
  }),
  ...included.map((a,i):Photo=>({id:'studio-'+a.id,label:[a.name,titles[i]],keywords:a.category+' '+a.tags,
    preview:a.src,load:()=>jpegSource(a.src)})),
  ...packNames.filter(()=>features.packs).flatMap(pack=>[false,true].map((alternate):Photo=>{
    const source=sections[pack], key=source.image+(alternate?'-world':'')
    return {id:'plate-'+key,pack,keywords:key,label:alternate?alternateAlt[source.image]:source.alt,
      preview:sample(key),load:()=>photograph(pack,alternate)}
  })),
]
export function photoAllowed(photo:Photo,rights:Rights) {
  return rights.enabled('photo.'+photo.id) && rights.can('assets.read') && rights.can('projects.write') && entitled(photo.pack,rights)
}
export const normalise=(s:string)=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()
export function matchesPhoto(p:Photo,q:string) {
  const words=normalise([...p.label,p.keywords,p.pack??'Verso'].join(' '))
  return normalise(q).split(/\s+/).every(term=>words.includes(term))
}
