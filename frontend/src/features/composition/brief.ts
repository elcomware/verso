import type { Artwork, Style } from './recipe'
import type { Collection } from '../catalog/guidedProjects'
import { motifs } from '../packs/motifs/library'

export const names = Object.fromEntries(motifs.map(m => [m.name, m.labels]))
export const formats: Record<Artwork, [string,string]> = {
  carousel: ['Carousel','Carrousel'], poster: ['Poster','Affiche'],
  infographic: ['Infographic','Infographie'], diagram: ['Diagram','Diagramme'],
}
export const styles: Record<Style, [string,string]> = {
  editorial: ['Editorial','Éditorial'], vintage: ['Vintage','Rétro'],
  modern: ['Modern','Moderne'], bold: ['High contrast','Contraste fort'],
}

const sectors: Record<string,string> = {
  'Hotel essentials':'hotel hotels resort lobby voyageur',
  'Studio collection':'commerce retail boutique magasin furniture mobilier',
  'Campus life':'education school ecole admission campus university universite formation inscription',
  'Field to table':'restaurant cuisine menu food diner repas',
  'The ritual':'cosmetics beaute skin skincare wellness soin',
  'Inside the studio':'ceramics crafts atelier poterie artisanat',
  'Field report':'ngo ong garden gardening jardin potager charity nonprofit volunteering volunteer benevole association humanitarian humanitaire solidarite',
  'Learning together':'lesson cours classroom teacher teaching eleve classe enseignant pedagogie enseignement',
  'Open house':'housing realty homes immobilier maison logement',
  'Summit series':'conference summit event evenement sommet',
  'Trail journal':'travel mountain montagne tourisme randonnee plein air hiking',
  'Design practice':'architect architecture urbanisme batiment',
  'Product pulse':'tech software saas product produit logiciel data',
  'Sunday fellowship':'faith church christian christianity eglise culte paroisse chretien',
  'Business briefing':'business entreprise consulting finance conseil',
}
const words = (s:string) => s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().match(/[a-z0-9]+/g) ?? []

// Prefer a specific match such as a classroom lesson over generic education.
export function readBrief(query:string, packs:Collection[]) {
  const input = new Set(words(query))
  const match = (s:string) => words(s).some(w=>input.has(w))
  let score = 0, item:Collection | undefined
  for (const pack of packs) {
    const priority = words(sectors[pack.name] ?? '').filter(w=>input.has(w)).length
    const label = [...names[pack.name], pack.brand, pack.sector, pack.topic].join(' ')
    const value = 3 * priority + Number(words(label).some(w=>w.length>3 && input.has(w)))
    if (value > score) { score = value; item = pack }
  }
  const kind:Artwork | undefined = match('infogram infographic infographics infographie infographies timeline roadmap chronologie') ? 'infographic'
    : match('diagram diagrams diagramme diagrammes organigramme flowchart flux process processus') ? 'diagram'
    : match('carousel carousels carrousel carrousels carosel slides diapositives') ? 'carousel'
    : match('poster posters affiche affiches post flyer publication photo photos photography photographie photorealistic photorealiste portrait portraits people personnage personnages') ? 'poster' : undefined
  const style:Style | undefined = match('vintage ancien retro heritage') ? 'vintage'
    : match('modern moderne minimal minimaliste') ? 'modern'
    : match('editorial magazine revue journal') ? 'editorial'
    : match('bold expressive contraste contrast vif') ? 'bold' : undefined
  return { item, kind, style }
}
