import type { Project } from '../features/projects/model'
export type EditorProps = {
  workspaceKey?: string
  target?: React.RefObject<import('../features/editor/SidePanels').EditorMemory | null>
  reloadProject?: (doc: Project) => void
  lastRevision?: () => number
  browserStorage?: () => void
  signedIn?: boolean
  projectSync?: boolean
  accountEmail?: string
  accountSettings?: () => void
  workflow?: import('../features/editor/Workflow').Stage
  write?: () => void
  publish?: () => void
  exportAs?: (kind:string) => void
  queueAvailable?: boolean
  inVideo?: boolean
  sourcesChanged?: () => void
  audioSync?: {busy:boolean;progress:string;revision:number;edited:()=>void}
  motion?: () => void
  canvas: () => void
  p: Project
  i: number
  select: (n: number) => void
  edit: (patch: Partial<Project>, remember?: boolean, group?: symbol) => void
  cancelEdit?: (group: symbol) => void
  organisationName?: string
  save: () => Promise<void>
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
  home: () => void
  openTool: (tool: Tool | 'Projects') => void
  exportDesign: () => void
  dueCount: number
  schedule: () => void
  scheduleFor?: (network:string, styles?:import('../features/planner/socialSchedule').Piece[], previewProfile?:string) => void
  windows: React.ReactNode
  notify: (msg: string) => void
  onlineImage: (fn: (url: string) => void, target?: 'Layer') => void
  media: (fn: (url: string) => void, target?: 'Saved' | 'Layer') => void
  currentPlan: import('../features/plans/plans').Plan
}
export type View =
  | 'create'
  | 'diagrams'
  | 'videos'
  | 'articles'
  | 'books'
  | 'landing'
  | 'home'
  | 'projects'
  | 'templates'
  | 'posters'
  | 'mockup'
  | 'brand'
  | 'media'
  | 'planner'
  | 'channels'
  | 'settings'
  | 'trash'
  | 'help'
  | 'quick'
  | 'info'
  | 'packs'
  | 'write'
  | 'publish'
  | 'canvas'
  | 'motion'
export type Nav = (v: View) => void
export type Tool = 'Brand' | 'Backgrounds' | 'Templates' | 'Caption' | 'Photo' | 'Packs' | 'Resize'
