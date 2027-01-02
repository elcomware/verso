import { browserDrafts, native } from '../adapters/platform'
import { features } from './release'
import type { View } from './types'

const routes: View[] = [
  'landing',
  'home',
  'projects',
  'templates',
  'posters',
  'mockup',
  'brand',
  'media',
  'planner',
  'channels',
  'settings',
  'trash',
  'help',
  'quick',
  'info',
  'packs',
  'canvas',
  'write',
  'publish',
  'motion',
  'create',
  'diagrams',
  'videos',
  'articles',
  'books',
]
// Installed apps open in the workspace, even when an old bookmark or
// the WebView's history points to the public website.
export function hostView(view: View): View {
  if (!features.articles && (view === 'articles' || view === 'books')) return 'create'
  if (!features.video && (view === 'motion' || view === 'videos')) return 'canvas'
  if ((!features.packs && view === 'packs') || (!features.planner && (view === 'planner'||view === 'channels'))) return 'home'
  if (browserDrafts && view === 'landing') return 'canvas'
  return native && view === 'landing' ? 'home' : view
}
export function readView(): View {
  const key = location.hash.slice(1)
  // Earlier bookmarks and native quick-start now land in the same canvas.
  if (key === 'advanced') return 'canvas'
  if (routes.includes(key as View)) return hostView(key as View)
  return new URLSearchParams(location.search).get('start') === 'post' ? 'canvas' : hostView('landing')
}
