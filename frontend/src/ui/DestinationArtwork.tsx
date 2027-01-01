import type { ReactNode } from 'react'

// Shared miniature object illustrations: a solid primary facet and a
// quieter face/rear plane. The outline remains the accessible semantic hue.
// At 18px, these simple silhouettes stay clearer than photographic icons.
export const destinationArtwork = {
  home: <>
    <path data-facet="face" d="M5 10.5V21h14V10.5L12 5Z"/>
    <path data-facet="depth" d="M15.5 8.5 19 11v10h-3.5Z" stroke="none"/>
    <path data-facet="strong" d="M2.5 10.5 12 3l9.5 7.5-2 2L12 6.8l-7.5 5.7Z"/>
    <path data-facet="strong" d="M10 21v-6h4v6" strokeLinejoin="round"/>
  </>,
  'new-content': <>
    <path data-facet="face" d="M5 3h9l5 5v13H5Z"/>
    <path data-facet="strong" d="M14 3v5h5Z"/>
    <path fill="none" strokeWidth="1.9" d="M12 11v7m-3.5-3.5h7"/>
    <path data-facet="depth" d="M5 19h14v2H5Z" stroke="none"/>
  </>,
  trash: <>
    <path data-facet="face" d="m5 8 1.5 13h11L19 8Z"/>
    <path data-facet="strong" d="M3 5.5h18V9H3Z"/>
    <path fill="none" d="M9 5.5V3h6v2.5M9 12v6m6-6v6"/>
    <path data-facet="depth" d="m16 9 3 0-1.5 12H15Z" stroke="none"/>
  </>,
  projects: <>
    <path data-facet="strong" d="M3 5h6l2 2h9a1 1 0 0 1 1 1v11H3Z"/>
    <path data-facet="face" d="M3 10h18l-2 10H3a1 1 0 0 1-1-1l1-9Z"/>
    <path data-facet="depth" d="M4 17h15.5l-.5 3H3Z" stroke="none"/>
    <path fill="none" d="M6 13h6"/>
  </>,
  planner: <>
    <rect data-facet="face" x="3" y="5" width="18" height="16" rx="2"/>
    <path data-facet="strong" d="M3 10V7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3Z"/>
    <path fill="none" d="M7 3v4m10-4v4"/>
    <path data-facet="depth" d="M4 18h16v2H4Z" stroke="none"/>
    <path fill="none" strokeWidth="2.1" d="M7 14h.1m4.9 0h.1m4.9 0h.1M7 17h.1m4.9 0h.1"/>
  </>,
  media: <>
    <rect data-facet="depth" x="6" y="3" width="15" height="14" rx="2"/>
    <rect data-facet="face" x="3" y="7" width="16" height="14" rx="2"/>
    <circle data-facet="strong" cx="7.5" cy="11.5" r="1.3"/>
    <path data-facet="strong" d="m4 19 5-5 3 3 3-4 3 3v3a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1Z"/>
  </>,
  brand: <>
    <path data-facet="depth" d="m7 3 5 1-3 15-5-2Z"/>
    <path data-facet="strong" d="m12 4 5 2-7 13-5-3Z"/>
    <path data-facet="face" d="M6 9h13a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 20H6a1.5 1.5 0 0 1-1.5-1.5v-8A1.5 1.5 0 0 1 6 9Z"/>
    <path fill="none" d="M10 10v9m5-9v9"/>
    <path data-facet="strong" d="M15 10h4.2v9H15Z" stroke="none"/>
  </>,
  packs: <>
    <path data-facet="face" d="M4 8h14l1 13H3Z"/>
    <path data-facet="depth" d="m18 8 2-1 2 13-3 1Z"/>
    <path fill="none" d="M8 10V6a3 3 0 0 1 6 0v4"/>
    <path data-facet="strong" d="m8 15 3-2 3 2-3 2Z"/>
  </>,
  channels: <>
    <path data-facet="strong" fillRule="evenodd" d="M9.1 4.1a5 5 0 0 1 7.1 7.1l-2.1 2.1-2.3-2.2 2.1-2.1a1.8 1.8 0 0 0-2.5-2.5L8 9.9l-2.3-2.3Z"/>
    <path data-facet="face" fillRule="evenodd" d="M14.9 19.9a5 5 0 0 1-7.1-7.1l2.1-2.1 2.3 2.2-2.1 2.1a1.8 1.8 0 0 0 2.5 2.5l3.4-3.4 2.3 2.3Z"/>
    <path fill="none" strokeWidth="1.8" d="m9 15 6-6"/>
  </>,
  settings: <>
    <path data-facet="strong" fillRule="evenodd" d="m9 3-.6 2.5-1.9 1.1-2.5-.7-2 3.5L4 11v2l-2 1.6 2 3.5 2.5-.7 1.9 1.1L9 21h4l.6-2.5 1.9-1.1 2.5.7 2-3.5-2-1.6v-2l2-1.6-2-3.5-2.5.7-1.9-1.1L13 3Zm2 5a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z"/>
    <path data-facet="face" d="M11 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z"/>
  </>,
  help: <>
    <circle data-facet="face" cx="12" cy="12" r="9"/>
    <path data-facet="depth" d="M12 3a9 9 0 0 1 0 18c3-2 5-5 5-9s-2-7-5-9Z" stroke="none"/>
    <path fill="none" strokeWidth="1.9" d="M9 9a3 3 0 0 1 6 0c0 2-3 2.2-3 4"/>
    <circle data-facet="strong" cx="12" cy="16.8" r=".8"/>
  </>,
} satisfies Record<string,ReactNode>
export type Destination = keyof typeof destinationArtwork
export function isDestination(value:string):value is Destination{
  return Object.hasOwn(destinationArtwork,value)
}
