import { sections } from './sections'

const plates: Record<string, () => Promise<{default:string}>> = {
  'school':()=>import('./plates/school.jpg?inline'),
  'school-world':()=>import('./plates/school-world.jpg?inline'),
  'ngo':()=>import('./plates/ngo.jpg?inline'),
  'ngo-world':()=>import('./plates/ngo-world.jpg?inline'),
  'faith':()=>import('./plates/faith.jpg?inline'),
  'faith-world':()=>import('./plates/faith-world.jpg?inline'),
  'commerce':()=>import('./plates/commerce.jpg?inline'),
  'commerce-world':()=>import('./plates/commerce-world.jpg?inline'),
  'enterprise':()=>import('./plates/enterprise.jpg?inline'),
  'enterprise-world':()=>import('./plates/enterprise-world.jpg?inline'),
  'education':()=>import('./plates/education.jpg?inline'),
  'education-world':()=>import('./plates/education-world.jpg?inline'),
  'summit':()=>import('./plates/summit.jpg?inline'),
  'summit-world':()=>import('./plates/summit-world.jpg?inline'),
  'hotel':()=>import('./plates/hotel.jpg?inline'),
  'hotel-world':()=>import('./plates/hotel-world.jpg?inline'),
  'restaurant':()=>import('./plates/restaurant.jpg?inline'),
  'restaurant-world':()=>import('./plates/restaurant-world.jpg?inline'),
  'skincare':()=>import('./plates/skincare.jpg?inline'),
  'skincare-world':()=>import('./plates/skincare-world.jpg?inline'),
  'craft':()=>import('./plates/craft.jpg?inline'),
  'craft-world':()=>import('./plates/craft-world.jpg?inline'),
  'property':()=>import('./plates/property.jpg?inline'),
  'property-world':()=>import('./plates/property-world.jpg?inline'),
  'travel':()=>import('./plates/travel.jpg?inline'),
  'travel-world':()=>import('./plates/travel-world.jpg?inline'),
  'architecture':()=>import('./plates/architecture.jpg?inline'),
  'architecture-world':()=>import('./plates/architecture-world.jpg?inline'),
  'software':()=>import('./plates/software.jpg?inline'),
  'software-world':()=>import('./plates/software-world.jpg?inline'),
}

// Load the exact photograph from the private review edition only when needed.
export function photograph(name: string, alternate: boolean) {
  const key = sections[name].image + (alternate ? '-world' : '')
  return plates[key]().then(m => m.default)
}
