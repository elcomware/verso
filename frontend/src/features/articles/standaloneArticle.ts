import { articleBook } from './articleBook.ts'
import { articleIssue,markdown,markdownBody } from './articleText.ts'
import type { Article } from './articlePlan.ts'

// A portable publication only. HTML embeds authored local media and uses the
// existing offline document policy. Markdown retains public links and describes
// local media instead of generating dangling relative references or private data.
export function standaloneArticle(a:Article,fr:boolean,format:'html'|'md',byline=''){
  if(a.kind==='book'||articleIssue(a.blocks,fr)||!a.title.trim())throw Error('Invalid article')
  if(format==='html')return new Blob([articleBook(a,fr,'book',undefined,byline)],{type:'text/html;charset=utf-8'})
  const head=['# '+markdown(a.title.trim()),byline.trim()&&markdown(byline.trim()),a.excerpt.trim()&&markdown(a.excerpt.trim())].filter(Boolean)
  return new Blob([[...head,markdownBody(a.blocks,'site')].join('\n\n')],{type:'text/markdown;charset=utf-8'})
}
