import { sections } from './sections'

const plates: Record<string, () => Promise<{default:string}>> = {
  'school':()=>import('../../../../assets/builtin/images/plates/school.jpg?inline'),
  'school-world':()=>import('../../../../assets/builtin/images/plates/school-world.jpg?inline'),
  'ngo':()=>import('../../../../assets/builtin/images/plates/ngo.jpg?inline'),
  'ngo-world':()=>import('../../../../assets/builtin/images/plates/ngo-world.jpg?inline'),
  'faith':()=>import('../../../../assets/builtin/images/plates/faith.jpg?inline'),
  'faith-world':()=>import('../../../../assets/builtin/images/plates/faith-world.jpg?inline'),
  'commerce':()=>import('../../../../assets/builtin/images/plates/commerce.jpg?inline'),
  'commerce-world':()=>import('../../../../assets/builtin/images/plates/commerce-world.jpg?inline'),
  'enterprise':()=>import('../../../../assets/builtin/images/plates/enterprise.jpg?inline'),
  'enterprise-world':()=>import('../../../../assets/builtin/images/plates/enterprise-world.jpg?inline'),
  'education':()=>import('../../../../assets/builtin/images/plates/education.jpg?inline'),
  'education-world':()=>import('../../../../assets/builtin/images/plates/education-world.jpg?inline'),
  'summit':()=>import('../../../../assets/builtin/images/plates/summit.jpg?inline'),
  'summit-world':()=>import('../../../../assets/builtin/images/plates/summit-world.jpg?inline'),
  'hotel':()=>import('../../../../assets/builtin/images/plates/hotel.jpg?inline'),
  'hotel-world':()=>import('../../../../assets/builtin/images/plates/hotel-world.jpg?inline'),
  'restaurant':()=>import('../../../../assets/builtin/images/plates/restaurant.jpg?inline'),
  'restaurant-world':()=>import('../../../../assets/builtin/images/plates/restaurant-world.jpg?inline'),
  'skincare':()=>import('../../../../assets/builtin/images/plates/skincare.jpg?inline'),
  'skincare-world':()=>import('../../../../assets/builtin/images/plates/skincare-world.jpg?inline'),
  'craft':()=>import('../../../../assets/builtin/images/plates/craft.jpg?inline'),
  'craft-world':()=>import('../../../../assets/builtin/images/plates/craft-world.jpg?inline'),
  'property':()=>import('../../../../assets/builtin/images/plates/property.jpg?inline'),
  'property-world':()=>import('../../../../assets/builtin/images/plates/property-world.jpg?inline'),
  'travel':()=>import('../../../../assets/builtin/images/plates/travel.jpg?inline'),
  'travel-world':()=>import('../../../../assets/builtin/images/plates/travel-world.jpg?inline'),
  'architecture':()=>import('../../../../assets/builtin/images/plates/architecture.jpg?inline'),
  'architecture-world':()=>import('../../../../assets/builtin/images/plates/architecture-world.jpg?inline'),
  'software':()=>import('../../../../assets/builtin/images/plates/software.jpg?inline'),
  'software-world':()=>import('../../../../assets/builtin/images/plates/software-world.jpg?inline'),
}

// Load the exact photograph from the private review edition only when needed.
export function photograph(name: string, alternate: boolean) {
  const key = sections[name].image + (alternate ? '-world' : '')
  return plates[key]().then(m => m.default)
}
