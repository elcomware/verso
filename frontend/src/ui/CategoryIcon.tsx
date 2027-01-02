import {
  BookOpen, Box, CalendarDays, ChartNoAxesCombined, CircleHelp, FileImage, FilePlus2, Film,
  FolderClosed, GalleryHorizontalEnd, House, Images, LayoutTemplate, Link2, Network, Newspaper, PanelsTopLeft,
  PenLine, PencilLine, Send, Settings2, Shapes, ShoppingBag, SwatchBook, Trash2,
} from 'lucide-react'
import type { CSSProperties } from 'react'
import './categoryIcon.css'
import {destinationArtwork,isDestination} from './DestinationArtwork'

// A category describes a tool or output—not a status, selection, or brand.
// Shared routes and aliases deliberately resolve to the same color family.
const categories = {
  post: [FileImage, 'post'], carousel: [GalleryHorizontalEnd, 'carousel'],
  infographic: [ChartNoAxesCombined, 'infographic'], diagram: [Network, 'diagram'],
  video: [Film, 'video'], article: [Newspaper, 'article'], book: [BookOpen, 'book'],
  whiteboard: [PencilLine, 'infographic'], 'animation-2d': [Shapes, 'diagram'],
  'animation-3d': [Box, 'carousel'], templates: [LayoutTemplate, 'carousel'],
  home: [House, 'post'], projects: [FolderClosed, 'infographic'],
  'new-content': [FilePlus2, 'post'], trash: [Trash2, 'slate'],
  planner: [CalendarDays, 'carousel'], media: [Images, 'diagram'],
  brand: [SwatchBook, 'article'], packs: [ShoppingBag, 'book'],
  channels: [Link2, 'diagram'], settings: [Settings2, 'slate'], help: [CircleHelp, 'slate'],
  write: [PenLine, 'article'], design: [PanelsTopLeft, 'post'], publish: [Send, 'diagram'],
} as const
export type Category = keyof typeof categories
const aliases = {
  posters:'post', quick:'carousel', info:'infographic', diagrams:'diagram',
  videos:'video', articles:'article', books:'book', create:'templates', mockup:'design',
} as const satisfies Record<string,Category>
export function formatCategory(key: keyof typeof aliases | 'video' | 'whiteboard' | 'animation-2d' | 'animation-3d'):Category{
  return key in aliases ? aliases[key as keyof typeof aliases] : key as Category
}
export function categoryColor(kind:Category){
  return {'--sv-category-color':'var(--sv-category-'+categories[kind][1]+')'} as CSSProperties
}
export function CategoryIcon({kind,size=18}:{kind:Category;size?:number}){
  if(isDestination(kind))return <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
    width={size} height={size} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"
    aria-hidden="true" focusable="false" data-category-icon={kind} data-destination-art="true" style={categoryColor(kind)}>
    {destinationArtwork[kind]}
  </svg>
  const [Icon]=categories[kind]
  return <Icon aria-hidden="true" focusable="false" size={size} data-category-icon={kind} style={categoryColor(kind)}/>
}
