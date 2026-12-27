import type { CSSProperties, ReactNode } from 'react'
import { photos } from '../editions'
export const stock: Record<string, string> = {
  ...Object.fromEntries(
    ['hero', 'arch', 'veil', 'audio', 'petal', 'jazz', 'run'].map((n) => [n, '/studio/' + n + '.jpg']),
  ),
  ...Object.fromEntries(
    ['clay', 'haven', 'catch', 'essence', 'speaker', 'chair', 'valley', 'facade'].map((n, i) => [
      n,
      photos[i][1],
    ]),
  ),
}
// Generated previews are strictly for display. Keep stock unchanged as the
// authoritative full-size source for all editable and exported artwork.
declare const __STUDIO_CARDS__: Record<string, { url: string; width: number; height: number }>
const previews = typeof __STUDIO_CARDS__ === 'undefined' ? {} : __STUDIO_CARDS__
export const cardPreview = (key: string) => previews[key]?.url ?? stock[key]
// Chromium may prefer a large data URL over a smaller srcset candidate
// because it considers inline images cached. Choose by the actual card box.
function sizePhoto(image: HTMLImageElement | null) {
  if (!image || typeof ResizeObserver === 'undefined') return
  const key = image.dataset.sample!
  const card = previews[key]
  if (!card) return
  const observer = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect
    const density = window.devicePixelRatio || 1
    const url = width * density > card.width || height * density > card.height ? stock[key] : card.url
    if (image.getAttribute('src') !== url) image.src = url
  })
  observer.observe(image)
  return () => observer.disconnect()
}

export const covers = ['coast', 'casa', 'detail', 'offer', 'final']
export const gallery = [
  ['coast', 'Coastal Forms', 'Fashion', 5, 'hero'],
  ['jazz', 'After Hours', 'Event', 1, 'jazz'],
  ['bloom', 'In Bloom', 'Collection', 4, 'petal'],
  ['forma', 'Object Study', 'Product', 2, 'chair'],
  ['sound', 'Frequency', 'Product', 1, 'audio'],
  ['running', 'Run Local', 'Video', 3, 'run'],
  ['villa', 'Slow Weekends', 'Travel', 4, 'haven'],
  ['brick', 'Structure', 'Editorial', 3, 'facade'],
  ['field', 'Field Notes', 'Travel', 3, 'valley'],
  ['neroli', 'Botanical care', 'Beauty', 1, 'essence'],
  ['clay', 'A maker’s hands', 'Craft', 1, 'clay'],
  ['menu', 'At the table', 'Dining', 2, 'catch'],
  ['forum', 'New voices', 'Business', 2, 'speaker'],
  ['film', 'Resort film', 'Video', 3, 'veil'],
] as const
export const headlines: Record<string, string> = {
  coast: 'Coastal|Forms',
  casa: 'A slower|rhythm.',
  detail: 'The art|of light.',
  offer: 'Sunlit silk',
  film: 'Coastal|Forms',
  final: 'ORA',
  jazz: 'JAZZ|AFTER|DARK',
  forma: 'Forma',
  field: 'Field|Notes',
  bloom: 'In Bloom',
  sound: 'Sound|in focus.',
  running: 'RUN|LOCAL.',
  villa: 'Stay a|little longer.',
  neroli: 'Néroli',
  brick: 'Structure',
  clay: 'Made|by hand',
  menu: 'At the|table',
  forum: 'New voices|in design.',
}
export function Art({
  id,
  children,
  style,
}: {
  id: string
  children?: ReactNode
  style?: CSSProperties
}) {
  const img =
    ({ casa: 'arch', detail: 'veil', offer: 'veil' } as Record<string, string>)[id] ||
    gallery.find((x) => x[0] === id)?.[4]
  const t = headlines[id] || id,
    ora = covers.includes(id) || id === 'film'
  return (
    <div className={'ssart art-' + id} style={style} aria-hidden="true">
      {img && <img key={img} ref={sizePhoto} data-sample={img} loading="lazy"
        decoding="async" src={cardPreview(img)} alt="" />}
      <div className="veil" />
      {ora && id !== 'final' && <div className="by">ORA</div>}
      <div className="covertext">
        {t.split('|').map((v, i) => (
          <div
            key={i}
            style={{
              fontStyle:
                i && ['coast', 'casa', 'detail', 'field', 'film', 'menu', 'villa', 'clay'].includes(id)
                  ? 'italic'
                  : undefined,
            }}
          >
            {v}
          </div>
        ))}
      </div>
      <div className="foot">
        {
          (
            {
              coast: 'THE NEW COLLECTION',
              casa: 'STORIES FROM THE COAST',
              detail: 'ORGANIC SILK / LOOK 03',
              offer: 'AVAILABLE NOW',
              final: 'EXPLORE THE COLLECTION',
              jazz: 'LIVE / 20 JAN',
              forma: 'THE SLING CHAIR',
              sound: 'ACTIVE NOISE CONTROL',
              field: 'VOL. 03 / BEGINNINGS',
              bloom: 'FLOWER STUDIES',
              running: '05 KM / SUNDAYS',
              villa: 'A WEEKEND BY THE SEA',
              neroli: 'BOTANICAL SKIN CARE',
              brick: 'ARCHITECTURE / N° 24',
            } as Record<string, string>
          )[id]
        }
      </div>
      {id === 'coast' && (
        <>
          <div className="series">RESORT 27</div>
          <div className="artarrow">⟶</div>
        </>
      )}
      {id === 'casa' && <div className="series">02 / 05</div>}
      {id === 'bloom' && (
        <>
          <div className="series">VOL. 04</div>
          <div className="floret">✳</div>
        </>
      )}
      {id === 'forma' && <div className="series">OBJECTS / 04</div>}
      {children}
    </div>
  )
}
