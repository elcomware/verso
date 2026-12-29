import type { EditionKey } from '../creative/editions'
import type { Brief, Topic, Pair } from '../creative/ideaTopics'
import type { Locale } from '../projects/model'

// The photographic triptych has three pages. The five-slide brief needs
// a cover, three distinct points and an ending in every proposed layout.
export type Family=Exclude<EditionKey,'citrus'>
export type Layout='mix'|'illustrated'|Family
export const families:Family[]=['signal','lilac','ledger','current','atlas','dusk']
const first:Record<Brief['style'],Family>={
  editorial:'atlas',modern:'lilac',bold:'signal',vintage:'ledger',
}

export function suggestion(layout:Layout,style:Brief['style'],slot:number,edition:number) {
  if(layout==='illustrated')return
  if(layout!=='mix')return {key:layout,variant:slot}
  // Retain the illustrated opening set and the recurring teaching layout.
  // Each pair of subsequent batches samples all six families. Rotate their
  // composition independently of the palette, even with a fixed brand kit.
  if(!edition||slot===1)return
  const start=families.indexOf(first[style])
  const index=start+(edition-1)*3+(slot===0?0:slot-1)
  return {key:families[index%families.length],variant:Math.floor((edition-1)/2)%4}
}

const closing={
  symbol:123,
  label:['Your next step','À vous de jouer'] as Pair,
  note:['Which step will you try first?','Par quelle étape allez-vous commencer ?'] as Pair,
}
export function storyText(topic:Topic,locale:Locale) {
  const lang=Number(locale==='fr')
  return {
    label:topic.label[lang],
    slides:[{title:topic.title[lang],body:topic.intro[lang]},
      ...[...topic.steps,topic.closing??closing].map(s=>({title:s.label[lang],body:s.note[lang]}))],
  }
}
export type StoryText=ReturnType<typeof storyText>
export function withStoryText(topic:Topic,locale:Locale,copy:StoryText) {
  const lang=Number(locale==='fr'),next=structuredClone(topic)
  next.label[lang]=copy.label.trim()
  next.title[lang]=copy.slides[0].title.trim()
  next.intro[lang]=copy.slides[0].body.trim()
  next.closing??=structuredClone(closing)
  for(const [i,step] of [...next.steps,next.closing].entries()){
    step.label[lang]=copy.slides[i+1].title.trim()
    step.note[lang]=copy.slides[i+1].body.trim()
  }
  return next
}
