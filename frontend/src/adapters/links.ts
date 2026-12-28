import { desktop, invoke, native, openDesktopURL } from './wails.ts'

export function validCheckout(url: string) {
  return /^https:\/\/checkout\.freemius\.com\/product\/\d+\/plan\/\d+\/$/.test(url)
}
export function validSandboxCheckout(url: string) {
  return /^https:\/\/checkout\.freemius\.com\/product\/[1-9]\d*\/plan\/[1-9]\d*\/(?:licenses\/(?:[1-9]\d{0,2}|1000)\/)?currency\/(usd|eur|gbp)\/\?billing_cycle=12&sandbox=[a-f0-9]{32}&s_ctx_ts=[1-9]\d{0,18}$/.test(url)
}
export async function openCheckout(url: string) {
  if (!validCheckout(url) && !validSandboxCheckout(url)) throw Error('Invalid checkout address.')
  if (!native) window.open(url, '_blank', 'noopener,noreferrer')
  else if (desktop) await openDesktopURL(url)
}

export function googleAuthAddress(address: string) {
  const u = new URL(address)
  if (u.origin!=='https://accounts.google.com' || u.pathname!=='/o/oauth2/v2/auth' || u.username || u.password || !u.searchParams.get('state') || u.hash)
    throw Error('Invalid Google sign-in address.')
  return u.href
}
export async function openGoogle(address:string) {
  const url=googleAuthAddress(address)
  if (desktop) await openDesktopURL(url)
  else if(native) await invoke('OpenGoogle',url)
  else window.open(url,'_blank','noopener,noreferrer')
}
