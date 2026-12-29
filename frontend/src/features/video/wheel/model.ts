import type { Page } from '../../projects/model.ts'

// Stored in project timing, in centimetres, revolutions and seconds. Labels
// can change independently of the view IDs in an existing portable project.
export const wheelViews = {
  ride: ['Rolling distance', 'Distance parcourue'],
  unroll: ['Circumference', 'Circonférence'],
  ratio: ['Diameter and π', 'Diamètre et π'],
  turn: ['Rotational symmetry', 'Symétrie de rotation'],
  gears: ['Gear ratio', 'Rapport de transmission'],
  loop: ['One hole', 'Un seul trou'],
  slope: ['Instantaneous speed', 'Vitesse instantanée'],
  area: ['Growth ring', 'Couronne circulaire'],
  scatter: ['Measurement error', 'Erreur de mesure'],
  spin: ['Chance wheel', 'Roue du hasard'],
  orbit: ['3D wheel', 'Roue 3D'],
  proof: ['Area proof', 'Démonstration de l’aire'],
} as const
export type Wheel = {
  view: keyof typeof wheelViews
  radius: number
  turns: number
  start?: number
  span?: number
  accent?: string
  seed?: number
}

const fields = ['view','radius','turns','start','span','accent','seed']
export function validWheel(w: Wheel) {
  return !!w && typeof w === 'object' && !Array.isArray(w) &&
    Object.keys(w).every(k => fields.includes(k)) &&
    typeof w.view === 'string' && Object.hasOwn(wheelViews, w.view) &&
    Number.isInteger(w.radius) && w.radius >= 10 && w.radius <= 50 &&
    Number.isFinite(w.turns) && w.turns >= 0 && w.turns <= 6 &&
    (w.start === undefined || (Number.isFinite(w.start) && w.start >= 0 && w.start <= (w.span ?? 86400))) &&
    (w.span === undefined || (Number.isFinite(w.span) && w.span > 0 && w.span <= 86400)) &&
    (w.accent === undefined || (typeof w.accent === 'string' && /^#[a-f0-9]{6}$/i.test(w.accent))) &&
    (w.seed === undefined || (Number.isInteger(w.seed) && w.seed >= 0 && w.seed <= 0xffffffff))
}

// Both halves of a split sample the original clock, even after a second cut.
export function wheelSegment(w: Wheel, offset: number, duration: number): Wheel {
  const span = w.span ?? duration
  return {...w, span, start: Math.min(span, (w.start ?? 0) + offset)}
}

export function withWheelRadius(pages: Page[], radius: number) {
  return pages.map(page => {
    const t = page.timing
    if (!t?.wheel || t.wheel.radius === radius) return page
    return {...page, timing:{...t, wheel:{...t.wheel, radius}}}
  })
}

export function newWheel(view: Wheel['view'] = 'ride', radius = 30): Wheel {
  return {view, radius, turns: view === 'turn' ? .125 : view === 'spin' ? 3.375 : 1}
}
