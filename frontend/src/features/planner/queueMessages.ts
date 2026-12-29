import type { Locale } from '../projects/model'

// Match the queue's public codes. Keep service diagnostics out of user messages.
const messages = {
  access: ['Check your plan, destination, queue capacity and permissions.', 'Vérifiez votre offre, la destination, la capacité de la file et vos autorisations.'],
  grant: ['Check the connected account or use manual handoff.', 'Vérifiez le compte associé ou publiez manuellement.'],
  missing: ['Delivery not found. Refresh the queue.', 'Envoi introuvable. Actualisez la file.'],
  cooldown: ['Check the delivery for the earliest retry time.', 'Consultez l’envoi pour connaître la prochaine tentative possible.'],
  conflict: ['This delivery changed. Refresh the queue.', 'Cet envoi a changé. Actualisez la file.'],
  pending: ['Check the previous delivery with the provider before trying again.', 'Vérifiez l’envoi précédent sur le réseau avant de réessayer.'],
  target: ['Choose an available social profile.', 'Choisissez un profil disponible.'],
  series: ['Choose 2 to 31 distinct future dates in order.', 'Choisissez de 2 à 31 dates futures distinctes dans l’ordre.'],
  approval: ['Check the saved revision, audience and approval details.', 'Vérifiez la version enregistrée, le public et la validation.'],
  media: ['Adjust the media or choose manual handoff.', 'Adaptez le média ou publiez manuellement.'],
  review: ['Check the post, account and receipt on the social network.', 'Vérifiez la publication, le compte et le reçu sur le réseau.'],
  consent: ['Confirm the account or choose manual handoff.', 'Confirmez le compte ou publiez manuellement.'],
  invalid: ['Check the project, destination and image.', 'Vérifiez le projet, la destination et l’image.'],
  time: ['Check the date, time and time zone.', 'Vérifiez la date, l’heure et le fuseau horaire.'],
  size: ['This image exceeds the channel limit.', 'Cette image dépasse la limite du réseau.'],
  storage: ['Could not reach the publishing queue.', 'Impossible d’accéder à la file de publication.'],
  receipt: ['The change was not confirmed. Refresh the queue before trying again.', 'Modification non confirmée. Actualisez la file avant de réessayer.'],
} as const

export class QueueError extends Error {
  readonly code: keyof typeof messages
  constructor(code: unknown) {
    const key = typeof code === 'string' && Object.hasOwn(messages, code) ? code as keyof typeof messages : 'storage'
    super(key)
    this.code = key
  }
}

export function queueMessage(error: unknown, locale: Locale = 'en') {
  if (error instanceof Error && !(error instanceof QueueError)) return error.message
  return messages[error instanceof QueueError ? error.code : 'storage'][locale === 'fr' ? 1 : 0]
}
