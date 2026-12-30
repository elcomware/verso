import type { Entry, Installed } from '../../ports/creative'
export const categories = [
  ['Photos', 'Photos'],
  ['Backgrounds', 'Arrière-plans'],
  ['Illustrations', 'Illustrations'],
  ['Patterns / Textures', 'Motifs / Textures'],
  ['Icons / Objects', 'Icônes / Objets'],
  ['Fonts / Styles', 'Polices / Styles'],
  ['Audio / Voices', 'Audio / Voix'],
  ['Footage', 'Séquences'],
  ['Whiteboard', 'Tableau blanc'],
  ['2D', '2D'],
  ['3D', '3D'],
] as const
function category({ meta: m, component }: Entry) {
  const text = [m.category, m.role, ...m.keywords.en].join(' ').toLowerCase()
  if (m.type === 'model' || component?.parts.some((p) => p.kind === 'stage')) return 10
  if (m.type === 'sound') return 6
  if (m.type === 'palette' || m.type === 'typography') return 5
  if (/whiteboard|doodle/.test(text) || component?.parts.some((p) => p.kind === 'stroke')) return 8
  if (m.type === 'component' || /sprite|character|2d/.test(text)) return 9
  if (/pattern|texture/.test(text)) return 3
  if (m.type === 'background') return 1
  if (/icon|object/.test(text)) return 4
  if (/illustration/.test(text) || m.mime === 'image/svg+xml') return 2
  return 0
}
export function catalog(pack: Installed, filter: string, query: string) {
  const terms = query.trim().toLowerCase().split(/\s+/)
  return pack.assets.filter((entry) => {
    const m = entry.meta,
      c = category(entry)
    const text = [
      pack.manifest.source,
      pack.manifest.license,
      ...categories[c],
      m.category,
      m.type,
      m.role,
      m.mime,
      m.names.en,
      m.names.fr,
      ...m.keywords.en,
      ...m.keywords.fr,
    ]
      .join(' ')
      .toLowerCase()
    return (!filter || c === Number(filter)) && terms.every((term) => text.includes(term))
  })
}
