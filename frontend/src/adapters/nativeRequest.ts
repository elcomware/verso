import type { HostCall, RequestPort } from '../ports/host.ts'
import { base64 } from './blob.ts'

// Keep the web request contract intact when a webview must use the Go bridge.
export function nativeRequest(invoke: HostCall): RequestPort {
  const request: RequestPort = async (path, init = {}) => {
    if (init.signal?.aborted) throw init.signal.reason
    if (path.startsWith('/api/drive/upload?') || path.startsWith('/api/drive/download?'))
      return nativeDrive(request, path, init)
    if (init.body != null && typeof init.body !== 'string') throw new Error('Expected a JSON request.')
    const { status, headers, body } = await invoke<{
      status: number
      headers: Record<string, string>
      body: string
    }>(
      'Request',
      init.method ?? 'GET',
      path,
      init.body ?? '',
      Object.fromEntries(new Headers(init.headers).entries()),
    )
    return new Response([204, 205, 304].includes(status) ? null : body, { status, headers })
  }
  return request
}

// Only native webviews need the bounded binary-to-JSON transport. Every part
// carries the workspace generation established at bootstrap.
async function nativeDrive(request: RequestPort, path: string, init: RequestInit): Promise<Response> {
  const headers = new Headers(init.headers)
  headers.set('Content-Type','application/json')
  const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), n=>n.toString(16).padStart(2,'0')).join('')
  const q = new URLSearchParams(path.split('?')[1])
  const part = (op:string,fields:object={}) => request('/api/drive/part',{
    method:'POST', headers, body: JSON.stringify({op,key,...fields}),
    signal:op==='cancel'?undefined:init.signal
  })
  const step=320*1024
  let done=false
  try {
    if (path.startsWith('/api/drive/upload?')) {
      const data=init.body
      if (!(data instanceof Blob) || !data.size || data.size>48*1024*1024) throw Error('Invalid Drive upload.')
      for(let offset=0;offset<data.size;offset+=step) {
        const response=await part('upload',{offset,total:data.size,media:data.type,
          parent:q.get('parent')??'',name:q.get('name'),data:await base64(data.slice(offset,offset+step))})
        if(!response.ok)return response
        if(offset+step>=data.size){done=true;return response}
        if((await response.json()).offset!==offset+step)throw Error('Drive upload interrupted.')
      }
    }else{
      const parts:BlobPart[]=[]
      let offset=0,total=0,media=''
      do{
        const r=await part(offset?'read':'download',{offset,id:q.get('id')})
        if(!r.ok)return r
        const item=await r.json()
        if(!offset){total=item.total;media=item.media}
        if(!Number.isSafeInteger(total)||total<=0||total>48*1024*1024||item.total!==total||item.media!==media||!media)throw Error('Invalid transfer.')
        const bytes=Uint8Array.from(atob(item.data),s=>s.charCodeAt(0))
        if(bytes.length!==Math.min(step,total-offset))throw Error('Invalid Drive part.')
        parts.push(bytes)
        offset+=bytes.length
      }while(offset<total)
      done=true
      return new Response(new Blob(parts,{type:media}),{headers:{'Content-Type':media}})
    }
    throw Error('Empty Drive file.')
  }finally{
    if(!done)await part('cancel').catch(()=>{})
  }
}
