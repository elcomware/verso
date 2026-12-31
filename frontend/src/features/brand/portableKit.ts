import { jsonBytes, parseJSON, seal, unpack } from '../../ports/nativeFiles.ts'

export function kitFile(data: { format: string; brand: { name: string } }) {
  return seal(
    'pack',
    {
      packKind: 'assets',
      packId: 'verso.brand',
      name: data.brand.name || 'Verso',
      visibility: 'local',
      releaseStatus: 'local',
      catalogs: ['brand.json'],
      projects: [],
    },
    { 'brand.json': jsonBytes(data) },
  )
}
// Brand kits and background collections keep their existing preview and
// explicit confirmation flow, not a second installation in the asset DB.
export async function kitCatalog(file: File, kind: 'brand' | 'backgrounds') {
  const path = kind + '.json'
  const { info, files } = await unpack(file, 'pack')
  if (
    info.packKind !== 'assets' ||
    info.visibility !== 'local' ||
    info.releaseStatus !== 'local' ||
    info.files.length !== 1 ||
    !Array.isArray(info.catalogs) ||
    info.catalogs.length !== 1 ||
    info.catalogs[0] !== path ||
    !Array.isArray(info.projects) ||
    info.projects.length
  )
    throw Error('Invalid Verso pack / Pack Verso invalide')
  const data = parseJSON(files[path])
  if (
    kind === 'brand'
      ? info.packId !== 'verso.brand' || info.name !== (data.brand?.name || 'Verso')
      : info.packId !== data.id || info.name !== data.name
  )
    throw Error('Invalid catalog / Catalogue invalide')
  return data
}
