import type { Lesson } from './lesson.ts'
import { fractions } from './diagrams/fractions.ts'
import { pendulum } from './diagrams/pendulum.ts'
import { market } from './diagrams/market.ts'
import { tissue } from './diagrams/tissue.ts'
import { paper } from './diagrams/ink.ts'

const scenes = { fractions, pendulum, market, tissue }

// The same isolated illustration pass is used for the working preview, scene
// thumbnails and export. Headings and explanations stay editable text layers.
export function drawLesson(ctx:CanvasRenderingContext2D, w:number, h:number, lesson:Lesson,
  time:number, duration:number, fr:boolean) {
  if (!(w>0 && h>0)) return
  const scale=Math.min(.90*w/470,.49*h/480)
  const width=Math.min(1320,.90*w/scale)
  const t=Math.max(0,Math.min(time,duration))
  ctx.save()
  try {
    ctx.fillStyle=paper
    ctx.fillRect(0,0,w,h)
    ctx.translate(w/2,.51*h)
    ctx.scale(scale,scale)
    ctx.translate(-width/2,-240)
    ctx.lineCap='round'
    ctx.lineJoin='round'
    ctx.textAlign='center'
    ctx.textBaseline='middle'
    scenes[lesson.topic]({c:ctx, w:width, lesson, fr, scale, t, p:t/Math.max(.001,duration)})
  } finally {
    ctx.restore()
  }
}
