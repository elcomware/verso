// Shared by account setup, profile settings and purchase recovery.
// Keeping each translation pair together lets TypeScript reject missing locales.
const messages = {
  disabledLocal: [
    'Google sign-in is unavailable in this installation.',
    'La connexion Google est indisponible sur cet appareil.',
  ],
  disabledHosted: [
    'Google sign-in is unavailable on this server.',
    'La connexion Google est indisponible sur ce serveur.',
  ],
  connectionFailed: ['Check your connection and try again.', 'Vérifiez la connexion et réessayez.'],
  driveConsent: [
    'Choose the same Google account and allow access to Studio files.',
    'Choisissez le même compte Google et autorisez l’accès aux fichiers Studio.',
  ],
  expired: [
    'Google sign-in was cancelled or expired. Try again.',
    'Connexion Google annulée ou expirée. Réessayez.',
  ],
  saveFailed: [
    'Save your current project before switching profiles.',
    'Enregistrez le projet avant de changer de profil.',
  ],
  noSlots: [
    'All device slots are in use. Sign out on another device first.',
    'Limite d’appareils atteinte. Déconnectez un autre appareil pour libérer une place.',
  ],
  reconnectDrive: [
    'Connect Drive again. Choose the Google account linked to this Studio profile and allow file access.',
    'Reconnectez Drive. Choisissez le compte Google associé à ce profil Studio et autorisez l’accès aux fichiers.',
  ],
  wrongLink: [
    'Choose the Google account with the same verified email as your Studio profile.',
    'Choisissez le compte Google dont l’adresse vérifiée correspond à celle de votre profil Studio.',
  ],
  originalAccount: [
    'Restart sign-in and choose your original Google account.',
    'Reconnectez-vous avec votre compte Google d’origine.',
  ],
  needsSupport: [
    'Use the Google account linked to your Studio profile. If it was never linked, contact support.',
    'Utilisez le compte Google associé à votre profil Studio. Si aucun compte n’a été associé, contactez le support.',
  ],
  rejected: [
    'Check the code and account, or restart Google sign-in.',
    'Vérifiez le code et le compte, ou recommencez la connexion.',
  ],
  profile: ['Google profile', 'Profil Google'],
  temporary: ['Temporary test workspace', 'Espace de test temporaire'],
  signOut: ['Sign out', 'Se déconnecter'],
  browserStep: [
    'Continue in your browser, then return here. Studio will finish automatically.',
    'Confirmez dans votre navigateur et revenez ici. Studio terminera automatiquement.',
  ],
  nativeStep: [
    'Select your account in the Google window. You will return here automatically.',
    'Choisissez votre compte dans la fenêtre Google. Le retour sera automatique.',
  ],
  openGoogle: ['Open Google', 'Ouvrir Google'],
  cancel: ['Cancel', 'Annuler'],
  confirmationStep: [
    'Keep Studio open. Confirm in your browser, then return with the eight-digit code.',
    'Gardez Studio ouvert. Confirmez dans votre navigateur, puis revenez avec le code à huit chiffres.',
  ],
  confirmationCode: ['Google confirmation code', 'Code de confirmation Google'],
  finishLogin: ['Finish sign-in', 'Terminer la connexion'],
  confirm: ['Confirm', 'Confirmer'],
  requireOwner: [
    'Only the owner can save this workspace to their Drive.',
    'Seul le propriétaire peut enregistrer cet espace dans son Drive.',
  ],
  linkBeforeDrive: [
    'Link the same verified Google address. Drive access is a separate choice.',
    'Associez la même adresse Google vérifiée. L’accès à Drive est facultatif.',
  ],
  driveConnected: [
    'Connected on this device. Each workspace has its own folder in your Drive. Files use your storage and follow that folder’s sharing settings.',
    'Connexion active sur cet appareil. Chaque espace a son dossier Drive. Vos copies utilisent votre stockage et suivent les règles de partage du dossier.',
  ],
  driveRequest: [
    'Allow Studio to manage its own files in your Drive. Your storage is used only when you choose to save a copy.',
    'Autorisez Studio à gérer ses fichiers dans votre Drive. Seuls les fichiers choisis y seront enregistrés.',
  ],
  openDrive: ['Open Google Drive', 'Ouvrir Google Drive'],
  confirmDisconnect: ['Confirm disconnect', 'Confirmer la déconnexion'],
  disconnectDrive: ['Disconnect Drive', 'Déconnecter Drive'],
  connectDrive: ['Connect Google Drive', 'Connecter Google Drive'],
  signInGoogle: ['Sign in with Google', 'Se connecter avec Google'],
  linkGoogle: ['Link Google account', 'Associer le compte Google'],
  disconnectHelp: [
    'Disconnecting stops all Drive transfers on this device. Existing copies stay in Drive.',
    'Les transferts s’arrêtent sur cet appareil. Vos copies restent dans Drive.',
  ],
  personal: ['Personal', 'Personnel'],
  welcome: ['Welcome', 'Bienvenue'],
  hostedWelcome: [
    'Sign in with Google to create or reopen your Studio account. Guest projects stay separate.',
    'Connectez-vous avec Google pour créer ou retrouver votre compte Studio. Vos projets invités restent séparés.',
  ],
  guestWelcome: [
    'You can work on this device as a guest.',
    'Vous pouvez travailler sur cet appareil en tant qu’invité.',
  ],
  temporaryWelcome: [
    'This test workspace is temporary. Sign in with Google or continue as a guest. Your guest projects stay separate.',
    'Cet espace de test est temporaire. Connectez-vous avec Google ou continuez en tant qu’invité. Vos projets invités restent séparés.',
  ],
  localWelcome: [
    'Sign in to open your own projects on this device. Guest projects stay separate.',
    'Connectez-vous pour ouvrir vos projets sur cet appareil. Les projets invités restent séparés.',
  ],
  driveLater: ['You can connect Google Drive later.', 'Vous pourrez connecter Google Drive plus tard.'],
  driveOptional: ['Connecting Drive is optional.', 'La connexion à Drive est facultative.'],
  guest: ['Continue on this device as a guest', 'Continuer en tant qu’invité'],
  signIn: ['Sign in', 'Se connecter'],
  signInTitle: ['Sign-in', 'Connexion'],
  manage: ['Manage account', 'Gérer le compte'],
  configure: ['Connect account server', 'Configurer le serveur de comptes'],
  serverHelp: [
    'Use a trusted Studio server for Google sign-in and account access.',
    'Utilisez un serveur Studio de confiance pour vous connecter avec Google et accéder à votre compte.',
  ],
  separateProjects: [
    'Guest projects stay separate from your account.',
    'Les projets invités restent séparés de votre compte.',
  ],
  syncAcrossDevices: [
    'Your plan follows this account. To continue a design on another device, open the project title and choose Sync project.',
    'Votre abonnement est lié à ce compte. Pour travailler sur un autre appareil, ouvrez le titre du projet et activez sa synchronisation.',
  ],
  restorePlan: [
    'Sign in with the same Google account to restore your plan on another device. Transfer projects separately.',
    'Sur un autre appareil, connectez-vous avec le même compte Google pour retrouver votre abonnement. Transférez vos projets séparément.',
  ],
  guestPlan: [
    'Sign in with Google to use your plan. Guest projects stay separate and reappear when you sign out.',
    'Connectez-vous avec Google pour utiliser votre abonnement. Vos projets invités réapparaissent à la déconnexion.',
  ],
  localOnly: [
    'This installation uses a local profile. You can work without signing in.',
    'Ce profil est local. Vous pouvez travailler sans vous connecter.',
  ],
  refreshPurchases: [
    'Refresh purchases with the Google account used for the purchase. If access is still missing, contact support with your receipt before buying again.',
    'Actualisez vos achats avec le compte Google utilisé pour l’achat. Si le problème persiste, contactez le support avec votre reçu avant tout nouvel achat.',
  ],
  purchaseKey: [
    'Use the email address of your linked Google account. Enter the licence key sent by email in Studio. Access starts after licence verification.',
    'Utilisez l’adresse du compte Google associé. Saisissez dans Studio la clé de licence reçue par e-mail. Seule la vérification de la licence active vos droits.',
  ],
  signInAgain: ['Sign in again with Google.', 'Reconnectez-vous avec Google.'],
} as const satisfies Record<string, readonly [string, string]>

export type AccountMessage = keyof typeof messages

export function accountText(fr: boolean) {
  return (key: AccountMessage) => messages[key][fr ? 1 : 0]
}
