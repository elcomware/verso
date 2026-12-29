export const clips = [
  { en: 'Crossing', fr: 'Traversée', load: () => import('./samples/crossing') },
  { en: 'Orbit', fr: 'Orbite', load: () => import('./samples/orbit') },
  { en: 'Relay', fr: 'Relais', load: () => import('./samples/relay') },
]

// Decode one bundled source at a time, without allocating an array of
// boxed numbers for each byte. Neither the library nor Home needs a decoder.
export async function sampleFile(sample:typeof clips[number]) {
  const data=atob((await sample.load()).default)
  const bytes=new Uint8Array(data.length)
  for(let i=0;i<data.length;i++)bytes[i]=data.charCodeAt(i)
  return new File([bytes],sample.en+'.mp4',{type:'video/mp4'})
}
