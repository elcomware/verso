import { profileKeys } from '../../adapters/profileKeys.ts'

export function deviceProfileName(namespace: string) {
  try {
    const value = JSON.parse(localStorage.getItem(namespace + '.profile') ?? 'null')
    return typeof value === 'string' ? value.trim() : ''
  } catch {
    return ''
  }
}

export const profileSpace = (id: string) => profileKeys.device + '.organisation.' + id

// Device aliases only affect display and storage of preferences. The bridge
// remains responsible for workspace access, switching and project isolation.
export function isProfileSpace(namespace: string) {
  if (!namespace.startsWith(profileKeys.device + '.organisation.')) return false
  try {
    return localStorage.getItem(namespace + '.profile-space') === '1'
  } catch {
    return false
  }
}
