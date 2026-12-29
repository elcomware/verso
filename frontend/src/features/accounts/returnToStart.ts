import { browserDrafts, desktop, native } from '../../adapters/platform'
import { profileKeys } from '../../adapters/profileKeys'
import { closeOtherReviews } from '../review/reviewPreviews'

// Reload into the new workspace generation. Never keep an editor link,
// an account-specific query or a plan preview when leaving the workspace.
export function returnToStart(local = false) {
  try { sessionStorage.removeItem(profileKeys.previewPlan) } catch {}
  closeOtherReviews()
  const target = native || browserDrafts || local ? '#welcome' : '#landing'
  history.replaceState(null, '', location.pathname + (desktop ? '?host=desktop' : '') + target)
  location.reload()
}
