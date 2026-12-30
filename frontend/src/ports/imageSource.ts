export type ImageSource = {
  digest: string
  working: string
  revision: number
  size: number
  mime: string
  source: string
  author: string
  license: string
  attribution: string
  clearance: 'confirmed' | 'relink'
}
export function validImageSources(rows: ImageSource[]) {
  return (
    Array.isArray(rows) &&
    rows.length <= 128 &&
    rows.every(
      (r) =>
        r &&
        [r.digest, r.working].every((s) => typeof s === 'string' && /^[a-f0-9]{64}$/.test(s)) &&
        Number.isSafeInteger(r.revision) &&
        r.revision > 0 &&
        r.revision <= 2147483647 &&
        Number.isSafeInteger(r.size) &&
        r.size > 0 &&
        r.size <= 20 * 1024 * 1024 &&
        ['image/png', 'image/jpeg', 'image/webp'].includes(r.mime) &&
        [r.source, r.author, r.license, r.attribution].every(
          (s) => typeof s === 'string' && new TextEncoder().encode(s).length <= 2048,
        ) &&
        ['confirmed', 'relink'].includes(r.clearance),
    )
  )
}
