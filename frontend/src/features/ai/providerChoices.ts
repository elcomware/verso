import type { Kind } from './generation'

export type Provider = {
  id: string
  name: string
  site: string
  pricing: string
  kinds: Kind[]
  allowance: string
  guidance: string
}

// Only fixed, public web destinations. A site never receives a project,
// prompt, account ID or attachment through a Studio URL.
export function providers(fr: boolean): Provider[] {
  const t = (en: string, french: string) => fr ? french : en
  return [
    {
      id: 'firefly',
      name: 'Adobe Firefly',
      site: 'https://firefly.adobe.com/',
      pricing: 'https://www.adobe.com/products/firefly/',
      kinds: ['image', 'video', 'audio', 'voice'],
      allowance: t('Limited free daily images and video', 'Images et vidéos gratuites en nombre limité chaque jour'),
      guidance: t('Check the selected model’s terms. Speech and effects may need paid credits.',
        'Vérifiez les conditions du modèle. Voix et effets peuvent exiger des crédits payants.'),
    },
    {
      id: 'leonardo',
      name: 'Leonardo.Ai',
      site: 'https://app.leonardo.ai/',
      pricing: 'https://leonardo.ai/pricing',
      kinds: ['image'],
      allowance: t('Free plan · 150 Fast Tokens a day', 'Formule gratuite · 150 Fast Tokens par jour'),
      guidance: t('Free creations are public. Keep private client material out of prompts and uploads.',
        'Les créations gratuites sont publiques. Évitez toute donnée confidentielle dans vos textes et fichiers.'),
    },
    {
      id: 'runway',
      name: 'Runway',
      site: 'https://app.runwayml.com/',
      pricing: 'https://runwayml.com/pricing',
      kinds: ['image','video'],
      allowance: t('Free plan · 125 credits once', 'Formule gratuite · 125 crédits à l’inscription'),
      guidance: t('These credits do not renew. Check model availability, source image requirements and watermarks.',
        'Ces crédits ne se renouvellent pas. Vérifiez les modèles, l’image de départ requise et les filigranes.'),
    },
    {
      id: 'elevenlabs',
      name: 'ElevenLabs',
      site: 'https://elevenlabs.io/',
      pricing: 'https://elevenlabs.io/pricing',
      kinds: ['voice','audio'],
      allowance: t('Free plan · 10,000 credits a month', 'Formule gratuite · 10 000 crédits par mois'),
      guidance: t('Free for personal use. Credit elevenlabs.io in the title when publishing. Client work requires commercial rights.',
        'Usage personnel gratuit. Citez elevenlabs.io dans le titre publié. Pour un client, une licence commerciale est requise.'),
    },
  ]
}

export const webId = (p: Provider, kind: Kind) => 'web.' + p.id + '.' + kind

export const formats = {
  image: { label: 'JPEG, PNG, WebP', types: ['image/jpeg','image/png','image/webp'] },
  video: { label: 'MP4, WebM', types: ['video/mp4','video/webm'] },
  audio: { label: 'WAV, MP3, FLAC, Ogg', types: ['audio/wav','audio/x-wav','audio/mpeg','audio/flac','audio/ogg'] },
}
export const output = (kind: Kind) => formats[kind === 'voice' ? 'audio' : kind]

// Use the editor's decoders before allowing a file into generation history.
// Keep the original file and reject downloads that cannot be used locally.
export async function verifyImport(file: File, kind: Kind, fr: boolean) {
  if (!output(kind).types.includes(file.type) || !file.size || file.size > 16 * 1024 * 1024)
    throw Error()
  if (kind === 'image') {
    const { prepareImage } = await import('../../pro/mediaFiles')
    const asset = await prepareImage(file)
    if (asset.original.type !== file.type) throw Error()
  } else if (kind === 'video') {
    const { localVideo, releaseVideo } = await import('../video/clipPreview')
    const video = await localVideo(file, fr ? 'fr' : 'en')
    try {
      if (video.duration < 1 || video.duration > 86400) throw Error()
    } finally {
      releaseVideo(video)
    }
  } else {
    const { decodeTrack } = await import('../video/motionAudio')
    await decodeTrack(file)
  }
}
