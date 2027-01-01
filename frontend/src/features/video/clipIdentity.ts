import { validSourceName, type VideoSource } from '../animation/videoSource.ts'
import type { Locale } from '../projects/model.ts'

// The existing clip limit bounds hashing allocation. Hash bytes, never
// the file name, duration, modification date or selected path.
export async function clipDigest(file:Blob) {
  if(file.size>200e6)throw Error('Video exceeds 200 MB')
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await file.arrayBuffer())),
    n=>n.toString(16).padStart(2,'0')).join('')
}
export async function describeClip(file:File,asset:string,seconds:number):Promise<VideoSource> {
  return {asset,seconds,...(validSourceName(file.name)?{name:file.name}:{}),sha256:await clipDigest(file)}
}
export async function verifyClipIdentity(file:Blob,source:Pick<VideoSource,'sha256'>,locale:Locale) {
  if(!source.sha256)return false
  if(await clipDigest(file)!==source.sha256)throw Error(locale==='fr'?
    'Ce fichier ne correspond pas à l’empreinte de la vidéo originale.':'This file does not match the saved original video checksum.')
  return true
}
