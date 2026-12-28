// Only the current format is exported. R6 and earlier files, including
// resources saved for offline use, still pass through the full validators.
export const articleFormat = 'verso.article.v1'
export const brandFormat = 'verso-brand-v1'
export const backgroundFormat = 'verso-backgrounds-v2'

export function isArticleFormat(value: unknown) {
  return value === articleFormat || value === 'social-studio.article.v1'
}

export function isBrandFormat(value: unknown) {
  return value === brandFormat || value === 'studio-brand-v1'
}

export function backgroundVersion(value: unknown) {
  if (value === backgroundFormat || value === 'studio-backgrounds-v2') return 2
  if (value === 'studio-backgrounds-v1') return 1
  return 0
}

// Keep the same UID on re-export of an existing calendar event. Changing a
// previously issued UID would cause duplicate reminders after an upgrade.
export function reminderUID(documentID: string) {
  return documentID + (documentID.startsWith('v-') ? '@verso.local' : '@social-studio.local')
}
