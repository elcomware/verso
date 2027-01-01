import {
  AudioLines, Blend, Bookmark, BookOpen, Box, Boxes, CalendarClock, CalendarDays, Camera,
  ChartNoAxesCombined, Clapperboard, ClipboardPaste, ClipboardType, Columns2, Copy, CopyPlus,
  Crop, Download, FileArchive, FileClock, FileDown, FileImage, FilePenLine, FilePlus2, FileText, Files, Film,
  Folder, FolderClosed, FolderInput, FolderOpen, FolderPlus, FolderSearch, Frame, GalleryHorizontalEnd, Globe2,
  Grid3x3, Group, HardDrive, Highlighter, House, Image, ImagePlus, Images, Layers3, LayoutGrid,
  LayoutList, LayoutPanelTop, LayoutTemplate, LetterText, LibraryBig, Link2, ListOrdered, ListTree,
  MessageSquare, MessageSquareText, Mic, MonitorSmartphone, Music, Network, Newspaper, Package,
  PanelsTopLeft, PenLine, Pencil, Rows2, Rows3, Ruler, Scan, ScanLine, Send, Settings2, Shapes,
  ShoppingBag, Sparkles, SwatchBook, Table2, Type, UserRound, Video,
  type LucideIcon, type LucideProps,
} from 'lucide-react'
import type { CSSProperties } from 'react'
import {destinationArtwork,type Destination} from './DestinationArtwork'
import './actionIcon.css'

export type ActionTone='post'|'carousel'|'infographic'|'diagram'|'video'|'article'|'book'|'slate'
type Style={tone:ActionTone; object:boolean}

// Opt-in by actual imported icon identity, not display text or SVG class.
// Structural actions share a semantic family with equivalent destinations and
// formats. The fallback is intentional: status, arrows, close, lock, delete,
// playback toggles, authored paint and provider marks keep native appearance.
const families:readonly (readonly [ActionTone,boolean,readonly LucideIcon[]])[]=[
  ['post',true,[FileImage,House,PanelsTopLeft,FilePlus2]],
  ['carousel',true,[GalleryHorizontalEnd,LayoutTemplate,LayoutGrid,Columns2,Rows2,Rows3,LayoutPanelTop,LayoutList,CalendarDays,CalendarClock]],
  ['infographic',true,[ChartNoAxesCombined,Table2,Folder,FolderClosed,FolderOpen,FolderPlus,FolderSearch,HardDrive,FileArchive,FileClock,Files,Copy,CopyPlus,ClipboardPaste,FolderInput,Bookmark]],
  ['diagram',true,[Image,Images,ImagePlus,Camera,Network,Send,Link2,Globe2,Boxes,Shapes,Group,Layers3]],
  ['video',true,[Film,Clapperboard,Video,AudioLines,Music,Mic]],
  ['article',true,[Newspaper,FileText,FilePenLine,PenLine,Pencil,Highlighter,ClipboardType,MessageSquare,MessageSquareText,SwatchBook]],
  ['book',true,[BookOpen,LibraryBig,Package,ShoppingBag,FileDown,Download]],
  ['article',false,[Type,LetterText,ListOrdered,ListTree]],
  ['slate',false,[Frame,Crop,Scan,ScanLine,Ruler,Grid3x3,Settings2,MonitorSmartphone,Blend,Box,Sparkles,UserRound]],
]
const styles=new Map<LucideIcon,Style>()
for(const [tone,object,icons] of families)for(const icon of icons)styles.set(icon,{tone,object})
// Reuse the more natural object artwork exactly where the silhouette/meaning
// matches the canonical destination; don't turn e.g. FolderOpen into closed.
const objects=new Map<LucideIcon,Destination>([
  [House,'home'],[FolderClosed,'projects'],[CalendarDays,'planner'],[Images,'media'],
  [SwatchBook,'brand'],[ShoppingBag,'packs'],[Link2,'channels'],[Settings2,'settings'],
])

type Props=Pick<LucideProps,'size'|'strokeWidth'|'className'> & {icon:LucideIcon;tone?:ActionTone}
export function ActionIcon({icon:Icon,tone,size,strokeWidth,className}:Props){
  const known=styles.get(Icon)
  if(!tone&&!known)return <Icon aria-hidden="true" focusable="false" size={size} strokeWidth={strokeWidth} className={className}/>
  const color=tone??known!.tone
  const properties={'--sv-action-color':'var(--sv-category-'+color+')'} as CSSProperties
  const object=objects.get(Icon)
  if(object)return <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
    width={size??24} height={size??24} strokeWidth={strokeWidth??1.65} strokeLinecap="round" strokeLinejoin="round"
    aria-hidden="true" focusable="false" className={className} data-action-icon={color} data-action-object="true"
    data-destination-art="true" style={properties}>{destinationArtwork[object]}</svg>
  return <Icon aria-hidden="true" focusable="false" size={size} strokeWidth={strokeWidth} className={className}
    data-action-icon={color} data-action-object={known?.object??false} style={properties}/>
}
