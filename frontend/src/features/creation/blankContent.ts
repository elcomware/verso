import { blankPage, createProject, type Locale, type Project } from '../projects/model.ts'
import type { Brand } from '../brand/brand.ts'

// Starting empty changes the document shape, never the entry stage. An outline
// needs independent pages, even when every page starts with the same brand.
export const blankFormats = {
  create: ['Blank post', 'Publication vierge', 'Untitled post', 'Publication sans titre'],
  posters: ['Blank poster', 'Affiche vierge', 'Untitled poster', 'Affiche sans titre'],
  quick: ['Blank carousel', 'Carrousel vierge', 'Untitled carousel', 'Carrousel sans titre'],
  info: ['Blank infographic', 'Infographie vierge', 'Untitled infographic', 'Infographie sans titre'],
  diagrams: ['Blank diagram', 'Diagramme vierge', 'Untitled diagram', 'Diagramme sans titre'],
  videos: ['Blank video', 'Vidéo vierge', 'Untitled video', 'Vidéo sans titre'],
} as const
export type BlankFormat = keyof typeof blankFormats

export function blankContent(kind: BlankFormat, locale: Locale, limit: number, brand?: Brand): Project {
  const count = kind === 'quick' ? Math.max(1, Math.min(3, limit)) : 1
  return {
    ...createProject(brand),
    contentType: ({ create:'poster', posters:'poster', quick:'carousel', info:'infographic',
      diagrams:'diagram', videos:'video' } as const)[kind],
    name: blankFormats[kind][locale === 'fr' ? 3 : 2],
    locale,
    pages: Array.from({ length: count }, () => blankPage(brand)),
    ...(kind === 'videos' ? { videoProject: true, platform: 'Other', format: 'story' } as const :
      kind === 'diagrams' ? { platform: 'Other', format: 'landscape' } as const : {}),
  }
}
