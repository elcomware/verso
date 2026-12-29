import { isCarousel } from '../creative/collections'

// A bundled gallery selection is the only information carried across sign-in.
// Never accept a redirect URL or an entitlement from a public link.
export function welcomeTemplate() {
  const key = location.hash.match(/^#welcome\/([a-z]+)$/)?.[1]
  return key && isCarousel(key) ? key : undefined
}
export function afterWelcome() {
  const key = welcomeTemplate()
  return key ? {hash:'#quick', state:{versoTemplate:key}} : {hash:'#home', state:null}
}
