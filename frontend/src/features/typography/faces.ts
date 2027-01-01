// Immutable project IDs are distinct from the editable or translated labels.
export const fontNames = {
  Inter: 'Inter',
  DM: 'DM Sans',
  Montserrat: 'Montserrat',
  Manrope: 'Manrope',
  SpaceGrotesk: 'Space Grotesk',
  Narrow: 'Barlow Condensed',
  PlayfairDisplay: 'Playfair Display',
  CormorantGaramond: 'Cormorant Garamond',
  LiberationSerif: 'Liberation Serif',
  Display: 'Bodoni Moda',
  Fraunces: 'Fraunces',
  Caveat: 'Caveat',
  Mono: 'DM Mono',
  CinzelDecorative: 'Cinzel Decorative',
  GreatVibes: 'Great Vibes',
  Parisienne: 'Parisienne',
  Prata: 'Prata',
  Marcellus: 'Marcellus',
  DMSerifDisplay: 'DM Serif Display',
  BebasNeue: 'Bebas Neue',
  Unbounded: 'Unbounded',
  BricolageGrotesque: 'Bricolage Grotesque',
} as const
export type BuiltIn = keyof typeof fontNames
export type Custom = `StudioFont_${string}`
export type Face = BuiltIn | Custom
export const builtInFaces = Object.keys(fontNames) as BuiltIn[]
export const builtInFace = (value: string): value is BuiltIn => Object.hasOwn(fontNames, value)
export const validFace = (value: unknown): value is Face =>
  typeof value === 'string' && (builtInFace(value) || /^StudioFont_[0-9a-f]{32}$/.test(value))
