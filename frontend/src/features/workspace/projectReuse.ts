import { getSceneAccess } from '../animation/motionAccess'
import { isVideoProject } from '../plans/plans'
import type { usePolicy } from '../../app/Policy'
import type { Project } from '../projects/model'
import { canReuseLayers, layerAccessKeys } from '../creative/access'
import { ownerScope } from '../../adapters/ownerScope'
import { copyDoc } from '../catalog/personalTemplate'

export async function prepareProject(
  source: Project,
  workspace: string,
  rights: ReturnType<typeof usePolicy>,
  intent: 'rename' | 'copy' | 'starter' | 'restore',
) {
  const { privateDesign, rekey } = await import('../projects/verso')
  const restricted = privateDesign(source)
  if (restricted && !ownerScope(workspace))
    throw Error(rights.fr ? 'Espace privé requis.' : 'Private workspace required.')
  if (!rights.can('projects.write')) throw Error(rights.fr ? 'Accès refusé.' : 'Access denied.')
  let doc = source
  if (intent !== 'rename') {
    const layers = source.pages.flatMap((page) => page.layers ?? [])
    if (
      !rights.can('assets.read') ||
      source.pages.length > rights.projectLimit(source) ||
      (isVideoProject(source) && !rights.enabled('video')) ||
      source.pages.some(page => getSceneAccess(page.timing).some(key => !rights.enabled(key))) ||
      !canReuseLayers(layers, rights) ||
      !layerAccessKeys(layers).every((key) => rights.enabled(key)) ||
      (intent === 'starter' && !rights.enabled('tool.templates'))
    )
      throw Error(
        rights.fr
          ? 'Vérifiez les droits du projet et des médias.'
          : 'Check project and asset permissions.',
      )
    if (intent !== 'restore') doc = rekey(copyDoc(source))
    if (intent === 'starter') delete doc.reviewComments
  }
  return restricted ? { ...doc, ownerRestricted: true } : doc
}
