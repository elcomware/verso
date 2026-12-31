import type { Brand } from '../features/brand/brand'
import type { Page } from '../features/projects/model'

export type Languages<T> = { en: T; fr: T }
export type Representation = {
  file: string
  mime: string
  sha256: string
  width?: number
  height?: number
  durationMs?: number
}
export type Primitive =
  | { kind: 'action'; motion: import('../features/animation/objectMotion').ObjectMotion }
  | { kind: 'stage'; stage: import('../features/video/stage3d/validateStage').Stage }
  | { kind: 'transition'; dissolve: number }
  | { kind: 'stroke'; path: string; order: number; width: number; color: string }
  | { kind: 'bitmap' | 'vector'; asset: string; opacity: number }
  | { kind: 'sprite'; frames: string[]; fps: number }
  | { kind: 'rig'; joints: { id: string; parent?: string }[] }
  | { kind: 'pose'; rig: string; rotations: Record<string, number[]> }
  | { kind: 'clip'; rig?: string; durationMs: number; tracks: string[] }
  | { kind: 'material'; texture?: string; color: string }
  | { kind: 'scene'; nodes: string[] }
  | { kind: 'audio' | 'video'; asset: string; startMs: number; durationMs: number }
export type Capability = 'place' | 'recolor' | 'typeset' | 'draw' | 'animate' | 'play' | 'orbit'
export type Component = { schema: 1; parts: Primitive[] }
export type Composition = Pick<Page, 'id' | 'layers' | 'background' | 'brand' | 'timing' | 'duration'>
export type Template = { schema: 1; pages: Composition[] }
export interface Engine {
  capabilities: readonly Capability[]
  supports(part: Primitive): boolean
}
export type Recipe = Partial<Pick<Brand, 'font' | 'heading' | 'accent' | 'ink' | 'paper'>>
export type CreativeAsset = Representation & {
  id: string
  names: Languages<string>
  keywords: Languages<string[]>
  category: string
  type: 'image' | 'background' | 'typography' | 'palette' | 'model' | 'component' | 'sound'
  dependencies: string[]
  role?: string
  subject?: string
  faceVisibility?: string
  orientation?: string
  descriptions?: Languages<string>
  copySpace?: string
  palette?: string[]
  thumbnail?: Representation
  preview?: Representation
  editable?: string[]
}
export type PackStarter = Representation & {starterId:string;projectType:string;locales:string[];name:string;creativeMode?:string}
export type PackManifest = {
  starters?: PackStarter[]
  resources?: Representation[]
  privateWorkspace?:string
  schema: 1
  id: string
  version: number
  source: string
  provenance?: string
  license: string
  plan: 'free'
  assets: CreativeAsset[]
}
export type Entry = {
  model?: { rig: boolean }
  meta: CreativeAsset
  capabilities: Capability[]
  component?: Component
  recipe?: Recipe
  preview?: string
}
export type Revision = { manifest: PackManifest; assets: Entry[] }
export type Installed = Revision & { previous?: Revision }
export type Bundle = Installed & { blobs: Map<string, Blob> }
export interface LibraryPort {
  list(): Promise<Installed[]>
  install(packs: Bundle[], expected?: PackManifest): Promise<void>
  rollback(pack: Installed): Promise<void>
  remove(id: string, version: number): Promise<void>
  open(pack: Installed): Promise<Bundle>
}
