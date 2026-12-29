import type { Face } from '../typography/faces'
import type { Locale } from '../projects/model'
import type { Collection } from '../catalog/guidedProjects'

export type Artwork = 'carousel' | 'poster' | 'infographic' | 'diagram'
export type Style = 'editorial' | 'modern' | 'vintage' | 'bold'
export type Recipe = {
  item: Collection
  locale: Locale
  kind: Artwork
  style: Style
  layout: number
  pattern: number
  ornament: number
  rhythm: number
  seed: number
  heading: Face
  body: Face
  paper: string
  ink: string
  accent: string
  secondary: string
  tint: string
}
