import {validBrand,brandWithPalette,sameBrand,type Brand} from './brand.ts'
import {validFace,type Face} from '../typography/faces.ts'
import {validLogoRoles,type LogoSurface} from './logoRoles.ts'
import {validSeries,type Series} from './brandSeriesModel.ts'

export type Swatch = { name: string; hex: string; role?: 'accent' | 'ink' | 'paper' }
export type TypeStyle = { name: string; face: Face; bold: boolean; example: string }
export type Kit = {
  photos?: string[]
  brand: Brand
  series?: Series[]
  wordmark: string
  variations: string[]
  monochrome?: string
  primarySurface?: LogoSurface
  colors: Swatch[]
  styles: TypeStyle[]
  rules: string
  tone: string
  rights: string
}
const cssHex=/^#[0-9a-f]{6}$/i
export function validProfile(k: Kit) {
  return (
    k &&
    validBrand(k.brand) &&
    (k.photos===undefined || (Array.isArray(k.photos) && k.photos.length<=12 &&
      new Set(k.photos).size===k.photos.length && k.photos.every(id=>typeof id==='string' && id.length<=160))) &&
    (k.series === undefined || validSeries(k.series)) &&
    k.brand.logo.length <= 600000 &&
    [k.wordmark, k.rules, k.tone, k.rights].every((v) => typeof v === 'string' && v.length <= 3000) &&
    k.wordmark.length <= 80 &&
    validLogoRoles(k) &&
    Array.isArray(k.styles) &&
    k.styles.length >= 3 &&
    k.styles.length <= 12 &&
    k.styles.every(
      (s) =>
        s &&
        validFace(s.face) &&
        typeof s.name === 'string' &&
        s.name.length <= 40 &&
        typeof s.example === 'string' &&
        s.example.length <= 80 &&
        typeof s.bold === 'boolean',
    ) &&
    Array.isArray(k.colors) &&
    k.colors.length >= 3 &&
    k.colors.length <= 16 &&
    k.colors.every(
      (c) =>
        c &&
        cssHex.test(c.hex) &&
        typeof c.name === 'string' &&
        c.name.length <= 40 &&
        (!c.role || ['ink', 'accent', 'paper'].includes(c.role)),
    ) &&
    (!k.brand.labelStyle || (k.brand.labelStyle.face===k.styles[2].face&&k.brand.labelStyle.bold===k.styles[2].bold)) &&
    (!k.brand.extraSwatches?.length || sameBrand(k.brand,brandWithPalette(k.brand,k.colors))) &&
    (['ink', 'accent', 'paper'] as const).every(
      (role) => k.colors.filter(c => c.role === role).length === 1 &&
        k.colors.find(c => c.role === role)?.hex === k.brand[role],
    )
  )
}
export function canonicalKit(k:Kit):Kit {
  const label=k.styles[2]
  return {...k,brand:{...brandWithPalette(k.brand,k.colors),labelStyle:{face:label.face,bold:label.bold}}}
}
