import { studioFetch } from '../../adapters/platform'
import type { Organisation } from '../accounts/workspaceAccess'

export type Member = { email: string; role: string; pending?: boolean;inviteExpiresAt?:string;invitationExpired?:boolean }
type Directory = { organisations: Organisation[]; members?: Member[]; created?: string }

export function memberRoles(fr:boolean):Record<string,string> {
  const t = (en: string, french: string) => (fr ? french : en)
  return {
    owner: t('Owner', 'Propriétaire'),
    editor: t('Editor', 'Éditeur'),
    reviewer: t('Reviewer', 'Relecteur'),
    'brand-manager': t('Brand manager', 'Responsable de marque'),
  }
}

export function organisationDirectory(local:boolean,fr:boolean){
  const t = (en: string, french: string) => (fr ? french : en)
  const endpoint = local ? '/api/account/local-spaces' : '/api/account/organisations'
  return async function call(path = '', body?: Record<string, string>): Promise<Directory> {
    const res = await studioFetch(
      endpoint + path,
      body
        ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }
        : { cache: 'no-store' },
    )
    if (!res.ok) {
      if (res.status === 409)
        throw Error(
          path === '/invite'
            ? t(
                'Use an existing Verso account that has not already been invited.',
                'Utilisez un compte Verso existant qui n’est pas déjà invité.',
              )
            : t('Choose a different organisation name.', 'Choisissez un autre nom.'),
        )
      if (local)
        throw Error(res.status === 400
          ? t('Check the name, language and time zone.', 'Vérifiez le nom, la langue et le fuseau horaire.')
          : t('Could not open this local workspace. Try again.', 'Impossible d’ouvrir cet espace local. Réessayez.'))
      if (res.status === 403)
        throw Error(
          t('Check your membership and refresh the list.', 'Vérifiez votre accès et actualisez la liste.'),
        )
      throw Error(
        t(
          'Connect to the account service to change workspaces.',
          'Connectez-vous au service de comptes pour changer d’espace.',
        ),
      )
    }
    return res.json()
  }
}

// Expiry is decided by the account service. Time formatting is presentation
// only and must not confer access or override the service decision.
export function invitationLabel(person:{inviteExpiresAt?:string;invitationExpired?:boolean},fr:boolean){
 const until=person.inviteExpiresAt?new Date(person.inviteExpiresAt):undefined
 if(person.invitationExpired)return fr?'Invitation expirée':'Invitation expired'
 if(until&&Number.isFinite(until.getTime()))return (fr?'Expire le ':'Expires ')+new Intl.DateTimeFormat(fr?'fr-FR':'en-GB',{dateStyle:'medium',timeStyle:'short'}).format(until)
 return fr?'Invitation antérieure sans échéance':'Legacy invitation without expiry'
}
