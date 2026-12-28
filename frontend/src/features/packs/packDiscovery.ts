import { packFrench } from './packFrench'
import type { Collection, PackAsset } from '../catalog/guidedProjects'

export type PackView = PackAsset | 'Campaign series' | 'Video'
export const categories = [
  ['All industries', 'All', 'Tout'],
  ['Education', 'Education', 'Éducation'],
  ['Nonprofit', 'NGO', 'ONG'],
  ['Christian', 'Christian', 'Chrétien'],
  ['Business', 'Business', 'Entreprise'],
] as const

// Each row contains the displayed English and French tags and any search synonyms.
const tags: Record<string, [string, string, string]> = {
  'Hotel essentials': ['Hotel · Weekend', 'Hôtel · Week-end', 'stay resort vacances séjour'],
  'Studio collection': ['Retail · Interiors', 'Boutique · Intérieur', 'furniture shop commerce mobilier ecommerce e-commerce boutique livraison'],
  'Campus life': ['School · Admissions', 'École · Inscriptions', 'university université collège campus études'],
  'Field to table': ['Dining · Menu', 'Cuisine · Menu', 'food restaurant hospitality repas'],
  'The ritual': ['Beauty · Skincare', 'Beauté · Soins', 'wellness bien-être cosmétique'],
  'Inside the studio': ['Craft · Workshop', 'Artisanat · Atelier', 'ceramics pottery céramique poterie'],
  'Field report': ['NGO · Impact', 'ONG · Impact', 'charity association nonprofit non-profit community solidarité'],
  'Learning together': ['School · Teaching', 'École · Pédagogie', 'teacher class enseignant professeur formation'],
  'Open house': ['Homes · Tours', 'Immobilier · Visites', 'property maison appartement'],
  'Summit series': ['Conference · Talks', 'Conférence · Débats', 'events summit forum rencontre évènement'],
  'Trail journal': ['Hiking · Tourism', 'Randonnée · Tourisme', 'travel walking sentier marche voyage'],
  'Design practice': ['Architecture · Design', 'Architecture · Design', 'interior architecte chantier'],
  'Product pulse': ['Software · Analytics', 'Logiciel · Analyse', 'saas dashboard tableau de bord technologie'],
  'Sunday fellowship': ['Church · Worship', 'Église · Culte', 'christian christianity christianisme faith ministry prayer chapel chrétien foi prière paroisse'],
  'Business briefing': ['Team · Strategy', 'Équipe · Stratégie', 'company business startup entrepreneurship entrepreneur entrepreneuriat entreprise réunion planning meeting'],
}

const labels: Record<PackView, string> = {
  'Carousel': 'Carrousel',
  'Infographic': 'Infographie',
  'Square post': 'Publication carrée',
  'Artwork': 'Illustration',
  'Photo background': 'Fond photo',
  'Pattern background': 'Fond à motifs',
  'Campaign series': 'Campagne',
  'Video': 'Vidéo',
}
export const viewName = (asset: PackView, fr: boolean) => fr ? labels[asset] : asset
const formats: Record<PackView, string> = {
  'Carousel': 'carousel carousels carrousel carrousels slides',
  'Infographic': 'infographic infographics infographie infographies',
  'Square post': 'square post posts carré publication publications',
  'Artwork': 'artwork illustration dessin',
  'Photo background': 'photo background fond photographie',
  'Pattern background': 'pattern background motif fond',
  'Campaign series': 'campaign series campagne série',
  'Video': 'video videos vidéo vidéos film clip reel reels',
}
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const tokens = (s: string) => fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean)
export function matchesWords(query: string, ...fields: string[]) {
  const text = fold(fields.join(' '))
  return tokens(query).every(word => text.includes(word))
}

export function tagLine(pack: Collection, fr: boolean) {
  return tags[pack.name]?.[fr ? 1 : 0] ?? pack.topic
}

export function findStyle(pack: Collection, query: string) {
  const french = packFrench[pack.name]
  return matchesWords(query, pack.name, pack.topic, pack.sector, pack.brand,
    ...(tags[pack.name] ?? []), ...Object.values(formats),
    ...(categories.find(([sector]) => sector === pack.sector) ?? []),
    pack.title, pack.guide, ...pack.copy, ...pack.steps.flatMap(s => [s.label, s.detail]),
    french.title, french.guide, ...french.copy, ...french.steps.flat())
}

export function requestedView(query: string): PackView | undefined {
  const words = tokens(query)
  let best = 0
  let view: PackView | undefined
  for (const [key, names] of Object.entries(formats)) {
    const terms = tokens(names)
    const score = words.filter(word => terms.includes(word)).length
    if (score > best) {
      best = score
      view = key as PackView
    }
  }
  return view
}
