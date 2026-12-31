import { useEffect, useState } from 'react'
import { FileText } from 'lucide-react'
import { readProject } from '../projects/verso'
import { Preview } from '../rendering/Preview'

export function StarterCover({file, fr}: {file?:Blob; fr:boolean}) {
  const [project, set] = useState<Awaited<ReturnType<typeof readProject>>>()
  const [failed, fail] = useState(false)
  useEffect(() => {
    let current = true
    fail(false)
    set(undefined)
    if (file) void readProject(file, 'starter')
      .then(doc => { if (current) set(doc) })
      .catch(() => { if (current) fail(true) })
    return () => { current = false }
  }, [file])
  if (!file || failed)
    return <small role="status">{fr ? 'Aperçu indisponible' : 'Preview unavailable'}</small>
  if (!project) return <progress/>
  if (project.kind === 'visual') {
    const {pages, format, locale} = project.project
    return <Preview p={pages[0]} format={format} lang={locale} still/>
  }
  return <span className="pack-paper">
    <FileText size={16}/>
    <span>{project.article.title}</span>
    <small>{project.article.excerpt}</small>
  </span>
}
