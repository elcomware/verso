import type { Article } from './articlePlan.ts'

// Estimate silent reading at 200 words per minute, using only visible
// authored words. Never count URLs, encoded images, media runtime, IDs,
// review identity, or the stored schedule as public article metadata.
const words=(text:string)=>text.match(/[\p{L}\p{M}\p{N}]+(?:['’‐-][\p{L}\p{M}\p{N}]+)*/gu)?.length??0
export function readingMinutes(article:Pick<Article,'title'|'excerpt'|'blocks'>):number {
  let count=words(article.title)+words(article.excerpt)
  for(const b of article.blocks) {
    if(b.kind==='table') {
      for(const row of b.cells??[])for(const cell of row)count+=words(cell)
    } else if(b.kind==='image'||b.kind==='audio'||b.kind==='video') {
      if(b.src)count+=words(b.caption??'')
    } else if(!['divider','pagebreak','equation'].includes(b.kind)) {
      count+=words(b.text)
    }
  }
  return Math.ceil(count/200)
}
