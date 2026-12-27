import type { Locale } from '../../model'

// Only the UI and demonstration posts are translated. Saved titles, captions,
// handles, account IDs and provider receipts always represent the original work.
const messages = {
  awaiting: ['Needs approval', 'À approuver'],
  held: ['On hold', 'En attente'],
  queued: ['Scheduled', 'Planifiée'],
  sending: ['Sending', 'En cours d’envoi'],
  manual: ['Ready to post', 'Prête à publier'],
  confirmed: ['Posted manually', 'Publiée manuellement'],
  cancelled: ['Cancelled', 'Annulée'],
  published: ['Published', 'Publiée'],
  unknown: ['Unconfirmed', 'Non confirmée'],
  failed: ['Failed', 'Échec'],
  draft: ['Draft', 'Brouillon'],
  filterScheduled: ['Scheduled', 'Planifiées'],
  filterReady: ['Ready to post', 'Prêtes à publier'],
  filterAttention: ['Needs review', 'À vérifier'],
  filterCompleted: ['Completed', 'Terminées'],
  filterCancelled: ['Cancelled', 'Annulées'],
  rescheduled: ['Rescheduled', 'Replanifiée'],
  auto: ['Auto-publish', 'Envoi automatique'],
  reminder: ['Reminder', 'Rappel'],
  coastProject: ['Coastal Forms', 'Formes du littoral'],
  coastFormat: ['Carousel  ·  5 pages', 'Carrousel  ·  5 pages'],
  coastCaption: [
    'Coastal Forms, Resort 27. Silk, sea air and a slower kind of morning. Explore the collection at the link in bio.',
    'Formes du littoral, Resort 27. La soie, l’air marin et la douceur du matin. Découvrez la collection via le lien en bio.',
  ],
  soundProject: ['Sound in focus', 'Le son en détail'],
  image: ['Image', 'Image'],
  soundCaption: [
    'A closer listen. Discover the new Aural 02 headphones with active noise control.',
    'Écoutez chaque détail. Découvrez le nouveau casque Aural 02 à réduction active du bruit.',
  ],
  filmProject: ['Resort film', 'Film Resort'],
  filmFormat: ['Video  ·  0:15', 'Vidéo  ·  0:15'],
  filmCaption: [
    'Fifteen seconds by the sea. Discover the Resort 27 film.',
    'Quinze secondes au bord de la mer. Découvrez le film Resort 27.',
  ],
  chairProject: ['The sling chair', 'Le fauteuil en toile'],
  chairCaption: [
    'A tubular steel frame, a single piece of canvas. The sling chair, now in vermilion.',
    'Une structure en tube d’acier et une seule pièce de toile. Le fauteuil se décline désormais en vermillon.',
  ],
  missingImage: ['Image unavailable', 'Image indisponible'],
  unavailable: ['Unavailable', 'Indisponible'],
  previousPage: ['Previous page', 'Page précédente'],
  nextPage: ['Next page', 'Page suivante'],
  previewPage: ['Preview page', 'Aperçu de la page'],
  allChannels: ['All channels', 'Tous les réseaux'],
  changed: [
    'This delivery changed. Check its current status before continuing.',
    'Cet envoi a changé. Vérifiez son statut avant de poursuivre.',
  ],
  today: ['Today', 'Aujourd’hui'],
  tomorrow: ['Tomorrow', 'Demain'],
  originalUnavailable: ['The original is unavailable.', 'L’original est indisponible.'],
  cancelledDownload: ['Download cancelled.', 'Téléchargement annulé.'],
  shared: ['Shared with your device.', 'Fichier partagé avec votre appareil.'],
  download: ['File sent for download.', 'Téléchargement lancé.'],
  invalidTime: [
    'Choose a valid future time and approve automatic posting when required.',
    'Choisissez une date et une heure à venir et autorisez la publication automatique si nécessaire.',
  ],
  manualRecorded: ['Manual publication recorded.', 'Publication manuelle enregistrée.'],
  cancelledDelivery: ['Delivery cancelled.', 'Envoi annulé.'],
  newTime: ['New delivery time saved.', 'Nouvel horaire enregistré.'],
  post: ['post', 'publication'],
  posts: ['posts', 'publications'],
  empty: ['No posts for this date', 'Aucune publication à cette date'],
  on: ['on', 'sur'],
  actions: ['Actions for', 'Actions pour'],
  detailsFor: ['Details for', 'Détails de'],
  at: ['at', 'à'],
  editPost: ['Edit post', 'Modifier'],
  manage: ['Manage', 'Gérer'],
  details: ['Details', 'Détails'],
  planner: ['Planner', 'Planning'],
  hideSample: ['Hide example posts', 'Masquer les exemples'],
  samples: ['Example queue', 'Exemples'],
  channel: ['Channel', 'Réseau'],
  accounts: ['Accounts', 'Comptes'],
  allStatuses: ['All statuses', 'Tous les statuts'],
  deliveryStatus: ['Delivery status', 'Statut de l’envoi'],
  schedule: ['Schedule post', 'Planifier'],
  retry: ['Retry', 'Réessayer'],
  dismiss: ['Dismiss', 'Masquer'],
  goToDate: ['Go to date', 'Aller à la date'],
  previousMonth: ['Previous month', 'Mois précédent'],
  previousWeek: ['Previous week', 'Semaine précédente'],
  nextMonth: ['Next month', 'Mois suivant'],
  nextWeek: ['Next week', 'Semaine suivante'],
  agenda: ['Agenda', 'Agenda'],
  calendar: ['Calendar', 'Calendrier'],
  loading: ['Loading posts…', 'Chargement des publications…'],
  noMatches: ['No posts match these filters.', 'Aucune publication ne correspond à ces filtres.'],
  clear: ['Clear filters', 'Effacer les filtres'],
  earlier: ['Earlier posts', 'Précédentes'],
  later: ['Later posts', 'Suivantes'],
  zone: ['Display time zone', 'Fuseau horaire affiché'],
  settings: ['Publishing settings', 'Paramètres de publication'],
  postPreview: ['Post preview', 'Aperçu de la publication'],
  expand: ['Expand preview', 'Agrandir l’aperçu'],
  closePreview: ['Close preview', 'Fermer l’aperçu'],
  connectedAccounts: ['Connected accounts', 'Comptes associés'],
  helpTitle: ['Reminders and automatic posting', 'Rappels et publication automatique'],
  help: [
    'A reminder tells you when to post in the social app. Afterwards, mark the post as published in the planner. Only authorised connected accounts can post automatically with your approval.',
    'Un rappel vous indique quand publier dans l’application du réseau. Confirmez ensuite la publication dans le planning. Seuls les comptes associés et autorisés peuvent publier automatiquement avec votre accord.',
  ],
  keepRunning: [
    'Keep Social Studio or its server running for automatic posts.',
    'Pour les envois automatiques, laissez Social Studio ou son serveur en marche.',
  ],
  remindersOnly: [
    'Reminders only. You publish in the social app.',
    'Rappels uniquement. Vous publiez dans l’application du réseau.',
  ],
  connected: ['Connected', 'Associé'],
  manualHandoff: ['Manual handoff', 'Envoi manuel'],
  noDetails: ['Channel details are unavailable.', 'Détails des réseaux indisponibles.'],
  hideExamples: ['Hide examples when empty', 'Masquer les exemples si la file est vide'],
  showExamples: ['Show examples when empty', 'Afficher les exemples si la file est vide'],
  close: ['Close', 'Fermer'],
  local: ['On this device', 'Sur cet appareil'],
  example: [
    'This example has no scheduled delivery. Open the design to make your own version.',
    'Cet exemple ne sera pas publié. Ouvrez la création pour en faire votre propre version.',
  ],
  copyFormatted: ['Copy formatted caption', 'Copier le texte enrichi'],
  noCaption: ['No caption', 'Sans légende'],
  receipt: ['Receipt', 'Reçu'],
  verified: ['Verified by provider', 'Vérification par le réseau'],
  confirmedByYou: ['Confirmed by you', 'Confirmation de votre part'],
  moved: ['This post was moved to a new delivery.', 'Cette publication a été replanifiée.'],
  reconnect: [
    'Reconnect the same account to reschedule this automatic post.',
    'Reconnectez le même compte pour replanifier cette publication automatique.',
  ],
  upgrade: ['Automatic rescheduling requires Ultimate.', 'La replanification automatique nécessite l’offre Ultimate.'],
  unchanged: [
    'Editing the original leaves this scheduled copy unchanged.',
    'Modifier l’original ne change pas la copie planifiée.',
  ],
  preview: ['Preview', 'Aperçu'],
  openProject: ['Open project', 'Ouvrir le projet'],
  caption: ['Caption', 'Légende'],
  markPosted: ['Mark as posted', 'Marquer comme publiée'],
  reschedule: ['Reschedule', 'Replanifier'],
  cancelDelivery: ['Cancel delivery', 'Annuler l’envoi'],
  newDate: ['New date and time in', 'Nouvelle date et heure pour'],
  cancelQuestion: [
    'Cancel this delivery? The project stays in your workspace.',
    'Annuler cet envoi ? Le projet restera dans votre espace de travail.',
  ],
  confirmQuestion: [
    'Confirm that you posted this yourself. This records the handoff without publishing again.',
    'Confirmez que vous avez publié ce contenu vous-même. Cette action enregistre la remise sans republier le contenu.',
  ],
  back: ['Back', 'Retour'],
  saveTime: ['Save time', 'Enregistrer l’horaire'],
  confirmCancel: ['Confirm cancellation', 'Confirmer l’annulation'],
  posted: ['I posted this', 'J’ai publié ce contenu'],
  deliveryError: [
    'Check the account, media and destination requirements before retrying.',
    'Vérifiez le compte, les médias et les exigences du réseau avant de réessayer.',
  ],
  checkRequired: [
    'Delivery is unconfirmed. Do not repost or hand off this design.',
    'Envoi non confirmé. Ne republiez pas cette création et ne la transmettez pas.',
  ],
  linkedin: ['LinkedIn post URN', 'URN de la publication LinkedIn'],
  bluesky: ['Bluesky record URI', 'URI de la publication Bluesky'],
  mastodon: ['Mastodon status ID', 'Identifiant du statut Mastodon'],
  facebook: ['Facebook Page post ID', 'Identifiant de la publication de la Page Facebook'],
  mediaError: [
    'The approved image could not be loaded. Close this check and try again.',
    'Impossible de charger l’image approuvée. Fermez la vérification et réessayez.',
  ],
  unconfirmed: [
    'Could not confirm the receipt. Check the queue before continuing.',
    'Reçu non confirmé. Vérifiez la file avant de poursuivre.',
  ],
  refreshing: ['Refreshing the saved receipt…', 'Actualisation du reçu enregistré…'],
  notFound: [
    'The provider could not confirm this post. It remains on hold.',
    'Le réseau n’a pas pu confirmer cette publication. Elle reste en attente.',
  ],
  findPost: ['Find the post on', 'Retrouvez la publication sur'],
  compare: [
    'and compare it with the approved image. This check will never publish a post.',
    'et comparez-la à l’image approuvée. Cette vérification ne publiera aucun contenu.',
  ],
  comparison: ['Approved image for comparison', 'Image approuvée à comparer'],
  loadingImage: ['Loading the approved image…', 'Chargement de l’image approuvée…'],
  useFormat: ['Use this format', 'Format attendu'],
  match: ['I matched the image with this post on', 'J’ai vérifié que l’image correspond à cette publication sur'],
  checking: ['Checking…', 'Vérification…'],
  verify: ['Verify receipt', 'Vérifier le reçu'],
  manualCopy: [
    'Keep the same image and text in a manual queue item. You decide when to post it yourself.',
    'Créez une copie manuelle avec la même image et les mêmes textes. Vous la publierez vous-même.',
  ],
  prepare: ['Prepare manual handoff', 'Préparer la publication manuelle'],
  failedHandoff: [
    'Handoff unconfirmed. Refresh the queue before trying again.',
    'Préparation non confirmée. Actualisez la file avant de réessayer.',
  ],
  lastCheck: ['Last checked', 'Dernière vérification'],
  facebookCaption: [
    'Facebook needs an original caption to verify this photo.',
    'Facebook exige une légende d’origine pour vérifier cette photo.',
  ],
  noReceiptCheck: [
    'Receipt checks are unavailable for this destination.',
    'Vérification des reçus indisponible pour ce réseau.',
  ],
  closeCheck: ['Close check', 'Fermer la vérification'],
  checkProvider: ['Check provider receipt', 'Vérifier le reçu du réseau'],
} as const satisfies Record<string, readonly [string, string]>

export type AgendaKey = keyof typeof messages
export type AgendaText = (key: AgendaKey) => string

export function agendaMessages(lang: Locale) {
  const fr = lang === 'fr'
  const locale = fr ? 'fr-FR' : 'en-GB'
  const t: AgendaText = (key) => messages[key][fr ? 1 : 0]
  const number = new Intl.NumberFormat(locale)
  const plural = new Intl.PluralRules(locale)
  const when = (date: Date, options: Intl.DateTimeFormatOptions) => date.toLocaleDateString(locale, options)
  const longDay = (date: Date) => when(date, { weekday: 'long', month: 'long', day: 'numeric' })
  const dateTime = (instant: string) => new Date(instant).toLocaleString(locale)
  return {
    t, locale, when, longDay, dateTime,
    posts: (count: number) => number.format(count) + ' ' + t(plural.select(count) === 'one' ? 'post' : 'posts'),
    approve: (account: string) => fr
      ? 'J’autorise la publication automatique sur ' + account + ' à cette heure.'
      : 'I approve automatic posting to ' + account + ' at this time.',
    cooldown: (instant: string) => fr
      ? 'Limite du réseau jusqu’au ' + dateTime(instant) + ' sur cet appareil.'
      : 'Provider limit until ' + dateTime(instant) + ' on this device.',
    reconnectReceipt: (account: string) => fr
      ? 'Reconnectez ' + account + ' pour vérifier ce reçu.'
      : 'Reconnect ' + account + ' to check this receipt.',
  }
}
