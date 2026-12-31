import { ownerScope } from '../../adapters/ownerScope.ts'
import { unpack, seal, parseJSON, type Budget } from '../../ports/nativeFiles.ts'
import { articleFile, readArticleFile, type Article } from '../articles/articlePlan.ts'
import { id, importProject, type Project } from './model.ts'
import { projectCategory } from './category.ts'
import { validFace } from '../typography/faces.ts'
import { fontAvailable } from '../typography/localFonts.ts'
import { maxVideoScenes } from '../plans/plans.ts'

export type Intent = 'open' | 'copy' | 'starter'
function check(ok: unknown): asserts ok {
  if (!ok)
    throw Error(
      'Invalid Verso project or missing dependency / Projet Verso invalide ou dépendance absente',
    )
}
// Attribution remains in the editable bilingual captions. The inventory
// supplies hashes; neither an export nor a valid checksum grants a licence.
export function transferRights(kind: 'writing' | 'visual') {
  return {
    schema: 1, commercialUse: 'verify', redistribution: 'verify',
    appliesTo: 'files',
    credits: kind === 'writing' ? ['article.json#/blocks/*/caption'] :
      ['project.json#/pages/*/en/caption', 'project.json#/pages/*/fr/caption'],
  }
}
export function privateDesign(project: Project) {
  // Earlier standalone studio deliveries have a reserved brand title but no edition.
  return project.ownerRestricted === true || /^elcomware\s+[—–-]\s+/i.test(project.name) ||
    project.pages.some(page => page.edition === 'account-brand')
}
export function writingFile(a: Article) {
  return seal(
    'project',
    {
      documentKind: 'writing',
      rights: transferRights('writing'),
      documentPath: 'article.json',
      projectType: a.kind || 'article',
      projectId: a.id,
      name: a.title,
      locales: [a.locale || 'en'],
      fonts: [],
    },
    { 'article.json': new TextEncoder().encode(articleFile({ ...a, locale: a.locale || 'en' })) },
  )
}
function freshIds() {
  const ids = new Map<string, string>()
  return (old: string) => {
    if (!ids.has(old)) ids.set(old, id())
    return ids.get(old)!
  }
}
export function rekey(p: Project) {
  const pageId = freshIds()
  if (p.mockup?.start) p.mockup.start = pageId(p.mockup.start)
  for (const page of p.pages) {
    page.id = pageId(page.id)
    const object = freshIds()
    const folder = freshIds()
    for (const c of page.containers ?? []) {
      c.id = folder(c.id)
      if (c.parent) c.parent = folder(c.parent)
    }
    for (const l of page.layers ?? []) {
      if (l.interaction?.target) l.interaction.target = pageId(l.interaction.target)
      // wash is an engine sentinel, not an arbitrary object ID.
      if (l.visual?.kind==='connector'){
        l.visual.from=object(l.visual.from)
        l.visual.to=object(l.visual.to)
      }
      if (l.id !== 'wash') l.id = object(l.id)
      if (l.folderId) l.folderId = folder(l.folderId)
      if (l.hiddenBy) l.hiddenBy = folder(l.hiddenBy)
      for (const a of l.ancestors ?? []) a.id = folder(a.id)
    }
  }
  for (const c of p.reviewComments ?? []) {
    c.id = id()
    c.projectId = p.id
    c.pageId = pageId(c.pageId)
  }
  return p
}
export async function readProject(file: Blob, intent: Intent, budget?: Budget) {
  const { info: m, files } = await unpack(file, 'project', budget)
  check(
    typeof m.projectId === 'string' &&
      /^[\w-]{1,64}$/.test(m.projectId) &&
      typeof m.name === 'string' &&
      Array.isArray(m.locales) &&
      m.locales.length &&
      new Set(m.locales).size === m.locales.length &&
      m.locales.every((l: string) => ['en', 'fr'].includes(l)) &&
      Array.isArray(m.fonts) &&
      m.fonts.every(validFace) &&
      m.fonts.every(fontAvailable),
  )
  if (m.rights !== undefined) {
    const expected = transferRights(m.documentKind)
    check(m.rights && Object.keys(m.rights).length === Object.keys(expected).length &&
      Object.entries(expected).every(([key,value]) => JSON.stringify(m.rights[key]) === JSON.stringify(value)))
  }
  const source = new TextDecoder('utf-8', { fatal: true }).decode(files[m.documentPath])
  if (m.documentKind === 'writing') {
    check(
      m.documentPath === 'article.json' &&
        m.files.length === 1 &&
        !m.fonts.length &&
        !m.attachments &&
        !m.creativeMode,
    )
    const article = readArticleFile(source)
    check(
      m.projectType === (article.kind || 'article') &&
        m.name === article.title &&
        m.locales.length === 1 &&
        m.locales[0] === article.locale,
    )
    if (intent === 'open') {
      article.id = m.projectId
      const ids = new Set<string>()
      const blocks = JSON.parse(source).blocks
      article.blocks.forEach((b, i) => {
        const key = blocks[i].id
        check(typeof key === 'string' && /^[\w-]{1,64}$/.test(key) && !ids.has(key))
        ids.add(key)
        b.id = key
      })
    } else {
      article.site = ''
      article.scheduledAt = ''
      const group = freshIds()
      for (const b of article.blocks) for (const g of b.groups ?? []) g.id = group(g.id)
    }
    return { kind: 'writing' as const, article, info: m }
  }
  check(m.documentKind === 'visual' && m.documentPath === 'project.json')
  const original: Project = JSON.parse(source)
  check(original.narrationScript === undefined && original.creativeMode === undefined)
  const project = importProject(source)
  if (privateDesign(project) && !ownerScope()) throw Error('Private workspace required / Espace privé requis')
  check(
    original.schema === 2 &&
      original.id === m.projectId &&
      original.name === m.name &&
      m.locales.includes(project.locale) &&
      projectCategory(project) === m.projectType,
  )
  if (intent === 'open') {
    project.id = m.projectId
    project.name = m.name
  } else {
    project.contentType ??= m.projectType
    rekey(project)
  }
  if (m.creativeMode !== undefined) {
    check(m.projectType === 'video' && ['video', 'whiteboard', '2d', '3d'].includes(m.creativeMode))
    project.creativeMode = m.creativeMode
    // A solo presenter and a column of right-hand copy share the stage.
    // Respect explicit framing and never change ordinary imports or originals.
    if (intent === 'starter' && ['2d', '3d'].includes(m.creativeMode)) {
      for (const page of project.pages) {
        const stage = page.timing?.stage
        const layers = page.layers ?? []
        if (stage && !stage.frame && stage.noriModel === 'hidden' && stage.pipModel !== 'hidden' &&
            layers.length && layers.every(l => l.kind === 'text' && (l.x ?? 0) >= 0.5))
          stage.frame = 'left'
      }
    }
  }
  if (m.attachments !== undefined) {
    check(m.projectType === 'video' && Array.isArray(m.attachments) && m.attachments.length === 1)
    const a = m.attachments[0]
    check(a.role === 'narration-script' && a.path === 'attachments/voiceover-script.json')
    const { status, ...script } = parseJSON(files[a.path])
    check(status === undefined || typeof status === 'string')
    check(
      script &&
        Object.keys(script).length &&
        Object.keys(script).every(
          (l) =>
            m.locales.includes(l) &&
            Array.isArray(script[l]) &&
            script[l].length <= maxVideoScenes &&
            script[l].every(
              (s: unknown) => typeof s === 'string' && new TextEncoder().encode(s).length <= 10000,
            ),
        ),
    )
    project.narrationScript = script
  }
  return { kind: 'visual' as const, project, info: m, files, original }
}
