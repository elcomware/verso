export type Placement = 'free' | 'top' | 'bottom' | 'right'

// Left stays the default; a stored free position remains a floating palette.
export function restorePlacement(raw: string): Placement {
  return raw === '"top"' ? 'top' : raw === '"bottom"' ? 'bottom' : raw === '"right"' ? 'right' : 'free'
}
