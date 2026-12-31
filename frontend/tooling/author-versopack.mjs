// Produce a local evaluation pack from an authoring catalog.
// Never fetch external resources or overwrite an existing output.
import { readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { packExtension, seal, jsonBytes } from '../src/ports/nativeFiles.ts'
import { readPack, hash } from '../src/features/media/versopack.ts'
const [, , source, target] = process.argv
if (!source || !target?.endsWith(packExtension))
  throw Error('Usage: node tooling/author-versopack.mjs catalog.json output.versopack')
const manifest = JSON.parse(await readFile(source, 'utf8'))
const payload = Object.create(null)
payload['catalog.json'] = jsonBytes(manifest)
for (const a of manifest.assets)
  for (const r of [a, a.preview, a.thumbnail]) {
    if (!r) continue
    if (!/^(?:[\w-]+\/)*[\w-][\w.-]*$/.test(r.file)) throw Error('Invalid relative path')
    const data = await readFile(resolve(dirname(source), r.file))
    if ((await hash(data)) !== r.sha256) throw Error('Asset checksum mismatch')
    if (r.file === 'catalog.json') throw Error('Reserved filename')
    payload[r.file] = data
  }
const pack = await seal(
  'pack',
  {
    packId: manifest.id,
    packKind: 'assets',
    name: manifest.source,
    visibility: 'local',
    releaseStatus: 'local',
    catalogs: ['catalog.json'],
    projects: [],
  },
  payload,
)
// The sample uses only recipes. Images require the browser decoder on install.
if (
  manifest.assets.every((a) => ['typography', 'palette', 'component'].includes(a.type) && !a.preview && !a.thumbnail)
)
  await readPack(pack)
await writeFile(target, new Uint8Array(await pack.arrayBuffer()), { flag: 'wx' })
