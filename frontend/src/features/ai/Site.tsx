import type { ReactNode } from 'react'
import { ExternalLink } from 'lucide-react'
import { desktop, openDesktopURL, native } from '../../adapters/platform'

export function Site({ url, children, fr }: {url: string; children: ReactNode; fr: boolean}) {
  const fallback = () => window.prompt(fr ? 'Copiez cette adresse dans votre navigateur' : 'Copy this address into your browser', url)
  // The mobile bridge only supports the registered Google sign-in route.
  // Keep users in control of their external browser instead of replacing Verso.
  if (native && !desktop) return <button onClick={fallback}>{children}<ExternalLink/></button>
  return <a href={url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"
    onClick={event => {
      if (!desktop) return
      event.preventDefault()
      void openDesktopURL(url).catch(fallback)
    }}>
    {children}<ExternalLink/>
  </a>
}
