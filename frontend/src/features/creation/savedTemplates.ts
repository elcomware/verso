import { useState } from 'react'

import { usePolicy } from '../../app/Policy'

export function useSaved(workspace: string, notify: (message:string)=>void) {
  const {fr}=usePolicy()
  const key = 'studio:starred-templates:' + workspace
  const [saved, S] = useState<string[]>(() => {
    try {
      const data = JSON.parse(localStorage.getItem(key) || '[]')
      return Array.isArray(data) ? data : []
    } catch {
      return []
    }
  })
  const toggle = (id: string) => {
    const next = saved.includes(id) ? saved.filter((s) => s !== id) : [...saved, id]
    try {
      localStorage.setItem(key, JSON.stringify(next))
      S(next)
    } catch {
      notify(fr?'Impossible d’enregistrer ce modèle. Vérifiez l’espace de stockage.':'Could not save this bookmark. Check your device storage.')
    }
  }
  return { saved, toggle }
}
