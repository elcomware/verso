import type { Article } from './articlePlan'
// Use the same authorised authored image for document-derived previews.
// Never fetch a remote URL or fabricate visual evidence for a missing image.
export function featuredLocalArticleImage(a:Article) {
  const local=a.blocks.filter(b=>b.kind==='image'&&b.src&&/^data:image\/(png|jpeg|webp);base64,/.test(b.src))
  return local.find(b=>b.featured)??local[0]
}
