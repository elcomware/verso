import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// A disabled screen is replaced before Vite reads its code or dependencies.
// Keep the signatures of hooks that the shell must call on every render.
const none = name => 'export const ' + name + ' = () => null'
const adapters = {
  agent: { Wizard: 'export default () => null' },
  articles: { Articles: none('Board'), WritingGallery: [none('WritingGallery'),none('Thumbnail'),none('ReadingCopy')].join(';'), articlePlan: 'export function readArticleFile(){throw Error("Writing disabled")}' },
  drive: {
    DriveBackups: none('DriveBackups') + '; export function useDriveBackups() {}',
    DriveFiles: none('DriveFiles'),
  },
  google: { GoogleAccount: none('GoogleAccount') },
  video: {
    encode: "export function video() { throw Error('Video export is unavailable.') } export const videoPreflight = video",
    VideoCheck: none('VideoCheck') + '; export const useVideoCheck = () => ({ready:false})',
    FilmStarters: none('FilmStarters'), MotionView: none('MotionView'), RenderedVideo: none('RenderedVideo'),
  },
  ai: { Generate: none('Generate') },
  packs: {
    PackMotifs: none('PackMotifs'),
    photography:'export function photograph(){throw Error("Packs disabled")}', sections:'export const sections={},alternateAlt={}', 'motifs/library':'export const motifs=[]',
    IndustryLibrary: 'export default () => null',
    PackStore: none('PackStore') + '; export const usePackShelf = () => ({installed:[], saved:[]})',
    PackRecovery: none('PackRecovery'), PackOffers: none('AnnualButton'),
    packFrench: 'export const packFrench = {}',
  },
  planner: {
    Agenda: none('Agenda'), ConnectedAccounts: none('ConnectedAccounts'),
    Planner: 'export default () => null; export const useDueReminders = () => 0',
  },
  teams: {
    Organisation: none('Organisation'), OrganisationSwitcher: none('OrganisationSwitcher'),
    KitReleases: none('KitReleases'), PreferenceSync: none('PreferenceSync'),
    ProjectSync: none('ProjectSync'), SharedReviews: none('SharedReviews'),
  },
  plans: { PlanAdmin: none('PlanAdmin'), PlanList: none('PlanList') },
}

// These files are shared contracts, data readers, or shell/account controls.
// Removing one editor must not make saved work unreadable by another.
const shared = {
  video: ['moon','soundLibrary','timelineSafety','audioMix','clipPreview','motion','motionAudio','useMotionAudio'],
  planner: ['socialSchedule'],
  teams: ['organisationSwitch'],
  plans: ['Billing','billing','plans','buildAccess'],
}
const base = fileURLToPath(new URL('../src/features/', import.meta.url))
export function featureModules(disabled) {
  const blocked = new Map()
  const prefix = '\0verso:absent:'
  if (disabled.includes('articles')) blocked.set(resolve(base,'packs','editorial'), [none('packDocument'),none('jacketImage'),none('addIllustration')].join(';'))
  for (const key of disabled) {
    for (const [name, code] of Object.entries(adapters[key])) blocked.set(resolve(base,key === 'agent' ? 'wizard' : key,name),code)
  }
  return {
    name: 'verso-feature-boundaries',
    enforce: 'pre',
    resolveId(source, importer) {
      if (!importer || !source.startsWith('.')) return
      const id = resolve(dirname(importer), source).replace(/\.tsx?$/, '')
      if (blocked.has(id)) return prefix + id
    },
    load(id) {
      if (id.startsWith(prefix)) return blocked.get(id.slice(prefix.length))
      if (!id.startsWith(base)) return
      const [key, file] = id.slice(base.length).replaceAll('\\','/').split('/')
      if (disabled.includes(key) && !shared[key]?.includes(file.split('.')[0])) {
        this.error('Unexpected import of disabled feature ' + key + '/' + file)
      }
    },
  }
}
