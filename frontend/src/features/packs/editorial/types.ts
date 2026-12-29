import type { BookCover } from '../../articles/bookCover.ts'
import type { BookLayout } from '../../articles/bookDesign.ts'

// A short feature and a companion field guide. Keep corresponding examples
// together in each language so neither edition depends on machine translation.
type Lesson = [
  title: string, rationale: string, activity: string, exercise: string, check: string,
]
export type Edition = {
  story: [title: string, deck: string, lead: string, heading: string, example: string, pull: string, close: string]
  guide: [title: string, subtitle: string, premise: string, opening: string, motto: string]
  lessons: [Lesson, Lesson, Lesson]
  card: [title: string, instruction: string, first: string, second: string, third: string, closing: string]
}
export type Shape = [kind:'box'|'ellipse'|'rule', colour:0|1|2|3, x:number, y:number, width:number, height:number]
export type Series = {
  palette: [paper:string, ink:string, accent:string, secondary:string]
  font: BookCover['font']
  style: BookLayout['style']
  align: BookCover['align']
  art: Shape[]
}
export type Volume = {
  jacket: Series
  en: Edition
  fr: Edition
}
