export function blobDataURL(slice: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(reader.error)
    reader.onload = () => resolve(String(reader.result))
    reader.readAsDataURL(slice)
  })
}

export async function base64(slice: Blob): Promise<string> {
  const data = await blobDataURL(slice)
  return data.slice(data.indexOf(',') + 1)
}
