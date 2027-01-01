import { unpack, seal, InvalidVersoFile } from './archiveCodec.ts'
self.onmessage = async ({ data }) => {
  try {
    if (data.method === 'seal') {
      self.postMessage({ value: await seal(...(data.args as Parameters<typeof seal>)) })
    } else {
      const value = await unpack(...(data.args as Parameters<typeof unpack>))
      const transfer = [...new Set(Object.values(value.files).map((f) => f.buffer as ArrayBuffer))]
      self.postMessage({ value }, { transfer })
    }
  } catch (e) {
    self.postMessage({ error: (e as Error).message || 'Invalid archive', invalidFile:e instanceof InvalidVersoFile })
  }
}
