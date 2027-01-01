import type {Page} from '../projects/model.ts'

// The legacy fallback stack provides editable writing slots. These are not
// authored objects in an untouched blank Design. Never discard the slots:
// Write, Publish and imported or authored layouts still depend on them.
export function implicitBlankOutline(page:Page){
  return page.style===12&&page.logo==='none'&&!page.picture&&!page.background&&!page.artwork&&
    !page.layers?.length&&!page.containers?.length&&
    [page.en,page.fr].every(copy=>['label','title','body','footer'].every(key=>
      !copy[key as 'label'|'title'|'body'|'footer'].trim()))
}
