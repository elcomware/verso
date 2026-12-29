import type { Field, Layer } from '../layers/layers'
import type { Copy, Format } from '../projects/model'

export type Campaign = {
  id: string
  category: number
  series?: string
  palette: [string, string, string]
  face: NonNullable<Layer['face']>
  photo?: number
  review?: 'date' | 'offer' | 'figures'
  en: Copy
  fr: Copy
}
export type EditorialTools = {
  c: Campaign
  row: boolean
  format: Format
  text: (
    field: Field,
    x: number,
    y: number,
    w: number,
    size: number,
    align?: Layer['align'],
    extra?: Partial<Layer>,
  ) => void
  rule: (x: number, y: number, w: number, h?: number) => void
  word: (x: number, y: number, w: number, size: number, en: string, fr: string, id?: string) => void
  image: (x: number, y: number, w: number, h: number, mask?: Layer['mask']) => void
  layers: Layer[]
  accent: string
}
export function copy(
  label: string,
  title: string,
  body: string,
  footer: string,
  caption: string,
  alt: string,
): Copy {
  return { label, title, body, footer, caption, alt }
}
