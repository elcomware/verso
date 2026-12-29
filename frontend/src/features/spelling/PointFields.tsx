import { useState } from 'react'
import { categories, statuses, type Point } from '../../verso-agent/index.ts'

type Text = (en: string, fr: string) => string
type Filter = Point['category'] | ''
export function categoryLabel(t:Text, key:Point['category']) {
  return {
    fact:t('Fact','Fait'), product:t('Product','Produit'), service:t('Service','Service'),
    problem:t('Audience problem','Problème du public'), term:t('Preferred term','Terme privilégié'),
    publication:t('Prior publication','Publication antérieure'),
  }[key]
}
export function statusLabel(t:Text, key:Point['status']) {
  return {pending:t('For review','À vérifier'), approved:t('Approved','Approuvé'), revoked:t('Revoked','Révoqué')}[key]
}
export function CategoryField({value,set,t}: {value:Point['category'];set:(v:Point['category'])=>void;t:Text}) {
  return <select data-access="action.spelling.point_category" aria-label={t('Point category','Catégorie du point')} value={value} onChange={e=>set(e.target.value as Point['category'])}>
    {categories.map(k=><option key={k} value={k}>{categoryLabel(t,k)}</option>)}
  </select>
}

export function usePointFilters(t:Text, manage=false) {
  const [query, search] = useState('')
  const [category, filter] = useState<Filter>('')
  const [status, show] = useState<Point['status'] | ''>('')
  const reset = () => {search(''); filter(''); show('')}
  const fields = <div className="vs-point-filters">
    <input type="search" autoComplete="off" placeholder={t('Search points or sources','Rechercher un point ou une source')}
      aria-label={t('Search points or sources','Rechercher un point ou une source')} value={query} onChange={e=>search(e.target.value)}/>
    <select data-access="action.spelling.filter_by_category" aria-label={t('Filter by category','Filtrer par catégorie')} value={category} onChange={e=>filter(e.target.value as Filter)}>
      <option value="">{t('All categories','Toutes les catégories')}</option>
      {categories.map(k=><option key={k} value={k}>{categoryLabel(t,k)}</option>)}
    </select>
    {manage && <select data-access="action.spelling.filter_by_status" aria-label={t('Filter by status','Filtrer par statut')} value={status} onChange={e=>show(e.target.value as typeof status)}>
      <option value="">{t('All statuses','Tous les statuts')}</option>
      {statuses.map(k=><option key={k} value={k}>{statusLabel(t,k)}</option>)}
    </select>}
  </div>
  return {query, category, status, reset, fields}
}
