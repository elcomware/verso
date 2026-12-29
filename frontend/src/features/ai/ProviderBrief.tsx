import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Copy, ExternalLink, FileUp, Plus } from 'lucide-react'
import { StudioHelp } from '../workspace/StudioHelp'
import { desktop, openDesktopURL, localNamespace, native } from '../../adapters/platform'
import { id } from '../projects/model'
import type { Creation, Kind } from './generation'
import { output, verifyImport, webId, type Provider } from './providerChoices'
import { shapes } from './localMaterials'

function Site({ url, children, fr }: {url: string; children: ReactNode; fr: boolean}) {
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

type Props = {
  fr: boolean
  kind: Kind
  provider: Provider
  busy: string
  text: string
  edit: (value: string) => void
  source?: string
  save: (item: Creation) => Promise<boolean>
}

export function ProviderBrief({fr, kind, provider, busy, text, edit, source, save}: Props) {
  const t = (en: string, french: string) => fr ? french : en
  const [copied, mark] = useState(false)
  const [file, setFile] = useState<File>()
  const [approved, approve] = useState(false)
  const [checked, check] = useState<{file: File; url?: string}>()
  const [credit, assign] = useState('')
  const area = useRef<HTMLTextAreaElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const scope = useRef(localNamespace())
  const destination = output(kind)
  const spoken = kind === 'voice'
  const visual = kind === 'image' || kind === 'video'
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      mark(true)
    } catch {
      area.current?.focus()
      area.current?.select()
      window.prompt(t('Copy this text', 'Copiez ce texte'), text)
    }
  }
  useEffect(() => { mark(false); approve(false) }, [text, credit, file])
  const invalid = t('Choose a readable file in a listed format, up to 16 MiB.', 'Choisissez un fichier lisible de 16 Mio maximum dans un format indiqué.')
  const append = (part: string) => {
    if (!part) return
    const value = (text.trim() ? text.trim() + '\n' : '') + part
    if (value.length <= 1500) edit(value)
  }
  useEffect(() => {
    check(undefined)
    if (!file) return
    let active = true
    let url = ''
    verifyImport(file, kind, fr).then(() => {
      if (!active) return
      url = URL.createObjectURL(file)
      check({ file, url })
    }).catch(() => { if (active) check({ file }) })
    return () => {
      active = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [file, kind, fr])
  const preview = checked?.file === file ? checked?.url : undefined
  async function importFile() {
    if (!approved || !file || !preview || busy || scope.current !== localNamespace()) return
    const saved = await save({
      id: id(), created: Date.now(), file, prompt: text, parent: source || undefined,
      credit: ['AI', provider.name, credit.trim()].filter(Boolean).join(' · '),
      engine: {
        kind, id: webId(provider, kind), provider: provider.name, model: provider.name,
        licence: provider.guidance, format: destination.label,
      },
    })
    if (saved) {
      setFile(undefined)
      if (picker.current) picker.current.value = ''
      approve(false)
    }
  }
  const styles = kind === 'audio'
    ? [t('Close, dry recording', 'Prise de son proche et sèche'), t('Outdoor ambience', 'Ambiance extérieure'), t('Seamless loop', 'Boucle sans coupure')]
    : [t('Editorial photograph', 'Photo éditoriale'), t('Watercolour', 'Aquarelle'), t('Graphic illustration', 'Illustration graphique')]
  const cues = visual ? shapes.map(s => t('Aspect ratio ', 'Proportions ') + s) : []
  if (kind === 'video') cues.push(t('Slow push in', 'Travelling avant lent'), t('Fixed camera', 'Caméra fixe'))
  if (kind === 'video' || kind === 'audio') cues.push('5 s', '10 s')
  return <div className="gen-brief">
    <div className="gen-offer">
      <div className="gen-title">
        <strong>{provider.allowance}</strong>
        <StudioHelp fr={fr} title={t('Using your own account', 'Utiliser votre compte')} tone="amber"
          footer={t('Check the price before generating.', 'Vérifiez le prix avant la génération.')}>
          {t('Copy the text, open the provider website and sign in there. Use your own free credits or subscription. Download the result and import it below. Verso does not see your balance or make purchases.',
            'Copiez le texte, accédez au site du fournisseur et connectez-vous. Utilisez vos crédits gratuits ou votre abonnement. Téléchargez le résultat et importez-le ici. Verso ne voit pas votre solde et ne fait aucun achat.')}
        </StudioHelp>
        <Site url={provider.pricing} fr={fr}>{t('Plans', 'Offres')}</Site>
      </div>
      <small>{provider.guidance}</small>
    </div>
    <label>
      {spoken ? t('Voice-over script', 'Texte de la voix off') : t('Prompt to copy', 'Consigne à copier')}
      <textarea rows={4} maxLength={1500} ref={area} value={text} disabled={!!busy}
        placeholder={spoken ? t('Enter only the words to read aloud.', 'Saisissez uniquement les mots à prononcer.')
          : t('Describe the result you want.', 'Décrivez le résultat souhaité.')}
        onChange={event => edit(event.target.value)}/>
    </label>
    {spoken ? <small>{t('Choose a licensed voice and language on the provider’s site.', 'Choisissez une langue et une voix autorisée chez le fournisseur.')}</small> :
      <div className="gen-row">
        {[styles, cues].map((group, index) => {
          const label = index === 0 ? t('Add style', 'Ajouter un style') : t('Add format', 'Ajouter un format')
          return <select aria-label={label} value="" key={label} disabled={!!busy} onChange={e => append(e.target.value)}>
            <option value="">{label}</option>
            {group.map(item => <option key={item} disabled={item.length + text.trim().length + 1 > 1500}>{item}</option>)}
          </select>
        })}
      </div>}
    <div className="gen-row">
      <button disabled={!!busy || !text.trim()} onClick={copy}>
        {copied ? <Check/> : <Copy/>}{copied ? t('Copied', 'Copié') : t('Copy text', 'Copier le texte')}
      </button>
      <Site url={provider.site} fr={fr}>{t('Open ', 'Ouvrir ') + provider.name}</Site>
    </div>
    <small>{t('Check the price on the site. Keep private data and keys out of prompts.',
      'Vérifiez le prix sur le site. Évitez les données privées et les clés.')}</small>
    <div className="gen-line">
      <strong>{t('Import your download', 'Importer le résultat')}</strong>
      <small>{destination.label} · {fr ? '16 Mio max.' : '16 MiB max'}</small>
    </div>
    <label className="gen-file">
      <FileUp/>{file ? file.name : t('Choose result file', 'Choisir le fichier')}
      <input type="file" ref={picker} disabled={!!busy} accept={destination.types.join(',')}
        aria-label={t('Choose result file', 'Choisir le fichier')} onChange={e => setFile(e.target.files?.[0])}/>
    </label>
    {file && checked?.file !== file && <small role="status">{t('Checking file…', 'Vérification du fichier…')}</small>}
    {file && checked?.file === file && !preview && <div className="gen-error" role="alert">{invalid}</div>}
    {file && preview && <>
      <div className="gen-preview gen-import-preview">
        {kind === 'image' ? <img src={preview} alt={file.name}/> :
          kind === 'video' ? <video src={preview} controls playsInline/> : <audio src={preview} controls/>}
      </div>
      <label>{t('Model or credit to include', 'Modèle ou crédit à inclure')}
        <input data-access="action.ai.model_or_credit_to_include" type="text" value={credit} maxLength={180} placeholder={t('Optional', 'Facultatif')}
          disabled={!!busy} onChange={e => assign(e.target.value)}/>
      </label>
      <label className="gen-check">
        <input type="checkbox" checked={approved} disabled={!!busy} onChange={e => approve(e.target.checked)}/>
        {t('I have the rights to use this file. Save it and the prompt in this workspace’s local history.',
          'Je dispose des droits nécessaires. Enregistrer le fichier et la consigne dans l’historique local de cet espace.')}
      </label>
      <button className="gen-main" disabled={!approved || !!busy} onClick={importFile}><Plus/>{busy || t('Import result', 'Importer le résultat')}</button>
    </>}
  </div>
}
