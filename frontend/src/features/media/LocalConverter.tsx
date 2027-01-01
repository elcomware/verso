import { useEffect, useState } from 'react'
import { desktop, invoke } from '../../adapters/wails'
import { ArrowLeftRight } from 'lucide-react'
import "./localConverter.css"

const formats = ['wav','mp3','mp4','webm'] as const
type Format = typeof formats[number]
const valid = (value: unknown): value is Format => formats.includes(value as Format)

export default function LocalConverter({fr}: {fr:boolean}) {
  const t = (en:string,french:string) => fr ? french : en
  const [targets,setTargets]=useState<Format[]>()
  const [target,select]=useState<Format>()
  const [quality,setQuality]=useState('balanced')
  const [busy,wait]=useState(false)
  const [receipt,setReceipt]=useState<{name:string;size:number}>()
  const [failed,fail]=useState(false)
  useEffect(()=>{
    if(!desktop)return
    let live=true
    invoke<unknown>('LocalConversionTargets').then(rows=>{
      if(!live)return
      const available=Array.isArray(rows)?rows.filter(valid):[]
      setTargets(available);select(available[0])
    }).catch(()=>{if(live)setTargets([])})
    return ()=>{live=false}
  },[])
  if(!desktop||!targets)return null
  if(!targets.length)return <small>{t('Local conversion needs FFmpeg and FFprobe with supported codecs.','La conversion locale nécessite FFmpeg et FFprobe avec les codecs compatibles.')}</small>
  return <details className="ml-local-converter">
    <summary><ArrowLeftRight size={16} aria-hidden="true"/> {t('Convert local file','Convertir un fichier local')}</summary>
    <p>{t('Convert audio or video files on this device. Audio output extracts sound from video; video output needs a video source.','Convertissez les fichiers audio ou vidéo sur cet appareil. La sortie audio extrait le son d’une vidéo ; la sortie vidéo requiert une vidéo source.')}</p>
    <label>{t('Output format','Format de sortie')}
      <select value={target} disabled={busy} onChange={e=>{select(e.target.value as Format);setReceipt(undefined);fail(false)}}>
        {targets.map(format=><option value={format} key={format}>{format.toUpperCase()} · {format==='wav'?t('PCM audio','Audio PCM'):format==='mp3'?t('compressed audio','Audio compressé'):t('video','Vidéo')}</option>)}
      </select>
    </label>
    {target!=='wav'&&<label>{t('Quality','Qualité')}
      <select value={quality} disabled={busy} onChange={e=>{setQuality(e.target.value);setReceipt(undefined);fail(false)}}>
        <option value="balanced">{t('Balanced','Équilibrée')}</option>
        <option value="high">{t('High quality','Haute qualité')}</option>
        <option value="small">{t('Smaller file','Fichier plus léger')}</option>
      </select>
    </label>}
    <small>{t('Inputs: MP4, MOV, WebM, MKV, WAV, MP3, M4A, FLAC, OGG or Opus. First streams only; audio extraction uses the first audio track. Up to 256 MiB, 30 minutes; outputs under 512 MiB. Original unchanged. MP3 and video audio use stereo; video is compressed.','Entrées : MP4, MOV, WebM, MKV, WAV, MP3, M4A, FLAC, OGG ou Opus. Premiers flux uniquement ; extraction du premier flux audio. Jusqu’à 256 Mio, 30 minutes ; sorties sous 512 Mio. Original inchangé. MP3 et son vidéo en stéréo ; vidéo compressée.')}</small>
    <button className="sb" disabled={busy||!target} onClick={async()=>{
      if(!target||busy)return
      wait(true);fail(false);setReceipt(undefined)
      try{
        const r=await invoke<{name:string;size:number}>('ConvertLocalMedia',target,target==='wav'?'pcm':quality)
        if(r?.name && Number.isSafeInteger(r.size) && r.size>0)setReceipt(r)
      }catch{fail(true)}finally{wait(false)}
    }}>{busy?t('Converting…','Conversion…'):t('Choose file and save copy','Choisir le fichier et enregistrer une copie')}</button>
    {busy&&<progress aria-label={t('Converting local file','Conversion du fichier local')}/>}
    {receipt&&<p role="status">{t('Saved new file','Nouveau fichier enregistré')}: {receipt.name}</p>}
    {failed&&<p role="alert">{t('Could not convert. Check source format, duration, size and choose a new filename in a local writable folder.','Conversion impossible. Vérifiez le format, la durée, la taille et choisissez un nouveau nom dans un dossier local accessible.')}</p>}
  </details>
}
