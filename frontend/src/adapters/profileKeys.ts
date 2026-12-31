// Persisted keys are part of the upgrade contract. Keep the original namespace
// so older devices, offline drafts and separate account profiles stay intact.
const original = 'social-studio'
export const profileKeys = {
  namespace: original + '.',
  device: original + '.device',
  accountPrefix: original + '.account.',
  language: original + '.account-language',
  previewPlan: original + '.preview-plan',
  appearance: original + '.display-mode',
  guidedPrefix: original + '-guided-v1-',
  guestDrafts: original + ':guest-drafts:v1',
  soundtracks: original + '-soundtracks',
  clips: original + '-local-clips',
} as const

// The embedded shell language can differ from the device preference.
export function deviceInFrench() {
  try {
    const language = localStorage.getItem(profileKeys.language)
    if (language === 'en' || language === 'fr') return language === 'fr'
  } catch { /* Recovery must also work when storage is unavailable. */ }
  return (navigator.language || document.documentElement.lang).startsWith('fr')
}
