import { zipSync, strToU8, unzipSync } from 'fflate'
import { createHash } from 'node:crypto'
import { fileType, projectMime, packMime } from '../../src/ports/nativeFiles.ts'
import { projectCategory } from '../../src/features/projects/category.ts'
const digest = (b) => createHash('sha256').update(b).digest('hex')
const json = (v) => strToU8(JSON.stringify(v))
export function envelope(fields, payload, options = {}) {
  const files = Object.entries(payload).map(([path, b]) => ({
    path,
    size: b.length,
    type: fileType(path),
    sha256: digest(b),
  }))
  const manifest = json({ version: 1, files, ...fields })
  return Buffer.from(
    zipSync(
      { 'manifest.json': manifest, 'manifest.sha256': strToU8(digest(manifest)), ...payload },
      options,
    ),
  )
}
export function versopack(m, payload) {
  const draft = !!m.pack_id
  return envelope(
    {
      format: 'verso.pack',
      packId: m.pack_id || m.id,
      name: 'Test',
      packKind: 'assets',
      visibility: draft ? 'public-candidate' : 'local',
      releaseStatus: draft ? 'candidate-review-required' : 'local',
      projects: [],
      catalogs: ['catalog.json'],
    },
    { 'catalog.json': json(m), ...payload },
  )
}
export function projectInput(doc) {
  const writing = !!doc.blocks
  const path = writing ? 'article.json' : 'project.json'
  const fields = {
    format: 'verso.project',
    documentKind: writing ? 'writing' : 'visual',
    documentPath: path,
    projectType: writing ? doc.kind || 'article' : projectCategory(doc),
    projectId: doc.id || 'fixture',
    name: writing ? doc.title : doc.name,
    locales: writing ? [doc.locale || 'en'] : ['en', 'fr'],
    fonts: writing
      ? []
      : [
          ...new Set(
            [
              'Inter',
              ...doc.pages.flatMap((p) => [
                p.brand?.font,
                p.brand?.heading,
                ...(p.layers || []).map((l) => l.face),
              ]),
            ].filter(Boolean),
          ),
        ],
  }
  return {
    name: 'project.verso',
    mimeType: projectMime,
    buffer: envelope(fields, {
      [path]: json(writing ? { locale: 'en', ...doc } : { ...doc, schema: 2, id: fields.projectId }),
    }),
  }
}
export const readVisual = (buffer) =>
  JSON.parse(Buffer.from(unzipSync(new Uint8Array(buffer))['project.json']))
export const packInput = (data) => ({
  name: 'pack.versopack',
  mimeType: packMime,
  buffer: envelope(
    {
      format: 'verso.pack',
      packId: data.id,
      name: data.name,
      packKind: 'assets',
      catalogs: ['backgrounds.json'],
      projects: [],
      visibility: 'local',
      releaseStatus: 'local',
    },
    { 'backgrounds.json': json(data) },
  ),
})
export const backgroundCatalog = (buffer) =>
  JSON.parse(Buffer.from(unzipSync(new Uint8Array(buffer))['backgrounds.json']))
export const brandCatalog = (buffer) =>
  JSON.parse(Buffer.from(unzipSync(new Uint8Array(buffer))['brand.json']))
