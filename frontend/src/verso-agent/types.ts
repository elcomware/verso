export const formats=['post','carousel','infographic','diagram','video','article','book'] as const
export type Kind=typeof formats[number]
export type Language='en'|'fr'
export type Tone='direct'|'warm'|'formal'
export type Goal='explain'|'guide'|'invite'
export type Angle='question'|'problem'|'benefit'|'steps'|'contrast'|'advice'
export type Brief={
  topic:string; audience:string; facts:string[]; goal:Goal; tone:Tone; lang:Language
  // An empty action lets the engine supply one.
  action:string
  // Optional explicit native video materializer intent; absent is the original storyboard.
  videoMode?:'whiteboard'
  // Explicitly decline a matched topic. Only the supplied facts ground this draft.
  literal?:boolean
  // Optional author choice among the topics actually supported by this brief.
  focus?:string
}
export type Heading={angle:Angle;title:string}
export type Section={title:string;body:string;locked?:boolean}
export type Copy={title:string;sections:Section[];caption:string}
export type Request={
  brief:Brief; title:string; kind:Kind; maxWords:number
  // Excludes the cover. The last section normally contains the action.
  count:number; seed:number
  // Fixed sections by zero-based index.
  locks?:Record<number,Section>
}

// Wire identifiers supported by the independent agent. The host checks parity in tests.
export const platforms = [
  'Instagram', 'Facebook', 'LinkedIn', 'TikTok', 'YouTube', 'X', 'Pinterest', 'Threads',
  'WhatsApp', 'Bluesky', 'Mastodon', 'Snapchat', 'Other',
] as const
export type Platform = (typeof platforms)[number]
