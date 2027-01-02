import type {CSSProperties,ReactNode} from 'react'
import {destinationArtwork} from './DestinationArtwork'
import './categoryIcon.css'
import './stageIcon.css'

const rasterAssets=import.meta.glob<string>('./stage-raster/*.webp',{eager:true,import:'default',query:'?inline'})

// Actual workspace objects, not tinted generic line icons. The 24-unit
// artwork retains legible silhouettes at the dock's native 19–20px size.
// Each object uses the shared semantic colour, an opaque primary facet,
// a quiet paper/rear face and at most a few precise outline details.
const art={
  write: <>
    <path data-facet="face" d="M4 3h11l3 3v15H4Z"/>
    <path data-facet="depth" d="M15 3v4h3Z"/>
    <path fill="none" d="M7 7h5M7 10h5M7 14h3"/>
    <path data-facet="strong" d="m11 18 1-4 6.5-6.5 3 3L15 17Z"/>
    <path fill="none" d="m16.5 9.5 3 3"/>
  </>,
  design: <>
    <rect data-facet="face" x="3" y="3" width="18" height="18" rx="1.5"/>
    <path data-facet="strong" d="M3 8V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3Z"/>
    <rect data-facet="depth" x="6" y="11" width="5" height="7" rx=".5"/>
    <path data-facet="strong" d="m13 18 2.5-5 3.5 5Z"/>
    <circle data-facet="strong" cx="17" cy="11" r="1.2"/>
  </>,
  video: <>
    <path data-facet="face" d="M3 10h18v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z"/>
    <path data-facet="strong" d="m3 7 17-4 1 4-18 4Z"/>
    <path fill="none" d="m7 6 3 3m3-4 3 3"/>
    <path data-facet="strong" d="m10 13 5 3-5 3Z"/>
  </>,
  publish: <>
    <path data-facet="face" d="M2.5 10 21 3l-6 18-4-7Z"/>
    <path data-facet="strong" d="M21 3 11 14l-1 5-2-6Z"/>
    <path fill="none" d="M21 3 11 14"/>
  </>,
  inspector: <>
    <rect data-facet="face" x="3" y="3" width="18" height="18" rx="2"/>
    <path data-facet="depth" d="M3 7h18V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2Z"/>
    <path fill="none" d="M6 11h12M6 16h12"/>
    <rect data-facet="strong" x="8" y="9" width="4" height="4" rx=".8"/>
    <rect data-facet="strong" x="14" y="14" width="3" height="4" rx=".8"/>
  </>,
  reuse: <>
    <rect data-facet="depth" x="7" y="3" width="14" height="14" rx="1.5"/>
    <rect data-facet="face" x="3" y="7" width="14" height="14" rx="1.5"/>
    <path data-facet="strong" d="M7 10h6v3H7Z"/>
    <path fill="none" d="M7 16h6M7 18.5h4"/>
  </>,
  position: <>
    <rect data-facet="face" x="3.5" y="3.5" width="17" height="17" rx="1"/>
    <path fill="none" d="M12 6v3m0 6v3M6 12h3m6 0h3"/>
    <rect data-facet="strong" x="9" y="9" width="6" height="6" rx="1"/>
    <path fill="none" d="M3.5 8v-4.5H8m8 0h4.5V8m0 8v4.5H16m-8 0H3.5V16"/>
  </>,
  arrange: <>
    <path data-facet="depth" d="m3 15 9 5 9-5v2l-9 5-9-5Z"/>
    <path data-facet="face" d="m3 10 9 5 9-5v2l-9 5-9-5Z"/>
    <path data-facet="strong" d="m3 7 9-5 9 5-9 5Z"/>
  </>,
  colours: destinationArtwork.brand,
  animate: <>
    <rect data-facet="face" x="3" y="4" width="18" height="16" rx="1.5"/>
    <path data-facet="depth" d="M4 5h16v3H4ZM4 16h16v3H4Z" stroke="none"/>
    <path fill="none" d="M6 16 10 12l3 1 5-6"/>
    <path data-facet="strong" d="m7 12 3-3 3 3-3 3Zm8-5 3-3 3 3-3 3Z"/>
  </>,
  animate2d: <>
    <rect data-facet="face" x="3" y="3" width="18" height="18" rx="1.5"/>
    <rect data-facet="strong" x="6" y="7" width="8" height="8" rx="1"/>
    <circle data-facet="depth" cx="15.5" cy="14.5" r="4.5"/>
    <path fill="none" d="M5 19h8"/>
  </>,
  page: <>
    <path data-facet="face" d="M5 3h10l4 4v14H5Z"/>
    <path data-facet="strong" d="M15 3v5h4Z"/>
    <path fill="none" d="M8 11h8m-8 3h8m-8 3h5"/>
  </>,
  flow: <>
    <rect data-facet="depth" x="7" y="3" width="13" height="7" rx="1"/>
    <rect data-facet="face" x="4" y="8" width="16" height="13" rx="1"/>
    <path data-facet="strong" d="M7 11h10v3H7Z"/>
    <path fill="none" d="M7 17h10m-10 2h6"/>
  </>,
  source: <>
    <rect data-facet="face" x="3" y="4" width="18" height="16" rx="1.5"/>
    <path data-facet="strong" d="m8 9-3 3 3 3 1-1-2-2 2-2Zm8 0-1 1 2 2-2 2 1 1 3-3Z"/>
    <path fill="none" d="m13 8-2 8"/>
  </>,
  size: <>
    <rect data-facet="face" x="4" y="4" width="16" height="16" rx="1"/>
    <path data-facet="strong" d="M4 4h5v3H7v2H4Zm16 16h-5v-3h2v-2h3Z"/>
    <path fill="none" d="m8 16 8-8m-4 0h4v4M8 12v4h4"/>
  </>,
  caption: <>
    <path data-facet="face" d="M3 5h18v13H9l-4 3v-3H3Z"/>
    <path data-facet="strong" d="M6 9h12v3H6Z"/>
    <path fill="none" d="M6 15h8"/>
  </>,
  schedule: destinationArtwork.planner,
  mixer: <>
    <rect data-facet="face" x="3" y="3" width="18" height="18" rx="1.5"/>
    <path fill="none" d="M7 6v12m5-12v12m5-12v12"/>
    <rect data-facet="strong" x="5" y="8" width="4" height="4" rx=".7"/>
    <rect data-facet="strong" x="10" y="13" width="4" height="4" rx=".7"/>
    <rect data-facet="strong" x="15" y="7" width="4" height="4" rx=".7"/>
  </>,
  voice: <>
    <rect data-facet="strong" x="9" y="3" width="6" height="12" rx="3"/>
    <path fill="none" d="M6 11v1a6 6 0 0 0 12 0v-1m-6 7v3m-4 0h8"/>
    <path fill="none" d="M10 7h4m-4 3h4"/>
  </>,
  doodle: <>
    <path data-facet="face" d="M4 4h13v13H4Z"/>
    <path data-facet="strong" d="m8 19 1-4L19 5l3 3-10 10Z"/>
    <path fill="none" d="m17 7 3 3M7 7h6M7 10h4"/>
  </>,
  '3d': <>
    <path data-facet="face" d="m12 3 9 5v9l-9 5-9-5V8Z"/>
    <path data-facet="strong" d="m12 3 9 5-9 5-9-5Z"/>
    <path data-facet="depth" d="M12 13 21 8v9l-9 5Z"/>
    <path fill="none" d="M12 13v9"/>
  </>,
  links: <>
    <rect data-facet="strong" x="3" y="3" width="7" height="6" rx="1"/>
    <rect data-facet="face" x="14" y="15" width="7" height="6" rx="1"/>
    <path fill="none" d="M10 6h7v6m-3-3 3 3 3-3M6 9v9h5"/>
  </>,
} satisfies Record<string,ReactNode>
export type StageArt=keyof typeof art
const tones:Record<StageArt,string>={
  write:'article',design:'post',video:'video',publish:'diagram',
  inspector:'slate',reuse:'infographic',position:'carousel',arrange:'carousel',colours:'article',animate:'video',
  animate2d:'diagram',page:'article',flow:'carousel',source:'slate',size:'carousel',caption:'article',schedule:'carousel',
  mixer:'video',voice:'article',doodle:'infographic','3d':'carousel',links:'diagram'
}
export function StageIcon({kind,size=20,realistic=false}:{kind:StageArt;size?:number;realistic?:boolean}){
  const raster=realistic?rasterAssets['./stage-raster/'+kind+'.webp']:undefined
  return <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width={size} height={size}
    strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" fill="none" aria-hidden="true" focusable="false"
    data-stage-art={kind} data-category-icon={kind} data-destination-art="true" data-stage-render={raster?'raster':'vector'}
    style={{'--sv-category-color':'var(--sv-category-'+tones[kind]+')'} as CSSProperties}>
    {raster?<><image className="sv-stage-raster" href={raster} x={0} y={0} width={24} height={24}/><g className="sv-stage-vector-fallback">{art[kind]}</g></>:art[kind]}
  </svg>
}
