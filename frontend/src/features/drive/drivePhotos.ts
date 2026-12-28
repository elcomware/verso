import { id } from '../projects/model'
import { localNamespace } from '../../adapters/platform'
import { storage, type Asset } from '../media/mediaStore'
import { prepareImage, sameImage } from '../media/mediaFiles'
import { localOriginalName } from './driveDraft'

export type DrivePhoto = { id: string; name: string; preview?: string; file: File }

function checkScope(scope: string) {
  if (scope !== localNamespace()) throw Error('Workspace changed')
}

// Only the user's own stored originals are eligible. Do not silently include
// generated previews, third-party stock or purchased artwork.
export async function drivePhotos(scope: string): Promise<DrivePhoto[]> {
  checkScope(scope)
  const assets = await storage(scope)
  checkScope(scope)
  return assets.flatMap((asset) => {
    const file = asset.original
    if (
      asset.source !== 'My uploads' || asset.credit || !file?.size ||
      file.size > 20 * 1024 * 1024 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
    ) return []
    const name = localOriginalName(asset.name, file.type)
    const preview = asset.src.startsWith('data:image/jpeg;base64,') ? asset.src : undefined
    return [{ id: asset.id, name, preview, file: new File([file], name, { type: file.type }) }]
  })
}

export async function importDrivePhoto(scope: string, file: File) {
  checkScope(scope)
  const prepared = await prepareImage(file)
  if (prepared.original.type !== file.type) throw Error('Image type changed')
  const asset: Asset = {
    id: Date.now() + '-' + id(),
    name: file.name.replace(/\.[^.]+$/, '').slice(0, 80).trim() || 'Verso',
    source: 'My uploads',
    category: 'Imported',
    collection: 'My uploads',
    kind: 'Photo',
    tags: '',
    origin: file.name,
    ...prepared,
  }
  checkScope(scope)
  const rows = await storage(scope, { kind: 'add', items: [asset] })
  checkScope(scope)
  const result = rows.find((row) => sameImage(row, asset))
  if (!result) throw Error('Unable to confirm image storage')
  return result.id === asset.id
}
