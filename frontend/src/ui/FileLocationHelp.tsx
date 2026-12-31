export function FileLocationHelp({ fr }: { fr: boolean }) {
  if (
    typeof navigator === 'undefined' ||
    !/Linux/.test(navigator.userAgent) ||
    /Android/.test(navigator.userAgent)
  )
    return null
  return (
    <small style={{ display: 'block', flexBasis: '100%' }}>
      {fr
        ? 'Linux : Ctrl+L pour saisir le chemin d’un dossier, Ctrl+H pour afficher les dossiers cachés. Projet : .verso · Pack : .versopack'
        : 'Linux: Ctrl+L to enter a folder path, Ctrl+H to show hidden folders. Project: .verso · Pack: .versopack'}
    </small>
  )
}
