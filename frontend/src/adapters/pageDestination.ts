import { native, saveBlob } from './platform'

// The browser picker is optional. Desktop saves always use the host's native
// dialog, and browsers without a file picker still have the normal download.
type Picker = (options: {
  suggestedName: string
  types: {description: string; accept: Record<string,string[]>}[]
}) => Promise<FileSystemFileHandle>

function picker() {
  if (native || typeof window === 'undefined') return
  return (window as Window & {showSaveFilePicker?: Picker}).showSaveFilePicker
}

export const canPickDestination = () => !!picker()

export async function pageDestination(filename:string, kind:'pdf'|'zip'):Promise<typeof saveBlob> {
  const pick=picker()
  if(!pick) throw Error('File picker unavailable.')
  const handle=await pick.call(window,{
    suggestedName:filename,
    types:[{description:kind.toUpperCase(),accept:{['application/'+kind]:['.'+kind]}}],
  })
  return async blob=>{
    const stream=await handle.createWritable()
    try{
      await stream.write(blob)
      await stream.close()
      return 'saved'
    }catch(e){
      await stream.abort().catch(()=>undefined)
      throw e
    }
  }
}
