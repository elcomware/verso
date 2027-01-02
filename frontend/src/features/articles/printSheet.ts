import { bookCoverSVG, coverSize, type CoverPaper } from './bookCover.ts'
import { type Article } from './articlePlan.ts'
import { articleBook } from './articleBook.ts'
import { defaultLayout, printMargins } from './bookDesign.ts'

export type PrintSettings = {
  paper: CoverPaper
  cover: boolean
  bleed: boolean
  marks: boolean
  toc: boolean
  first: number
  last: number
  count: number
  fitJacket?: boolean
}

// The artwork extends through the bleed. Leave a separate outer strip for the
// cut marks, so neither marks nor overscan reduce the interior text column.
export function sheetSize(paper: CoverPaper, bleed: boolean, marks: boolean) {
  const {trim,height}=coverSize(paper,0)
  const allowance=bleed?3:0
  const border=allowance+(marks?5:0)
  return {trim,height,allowance,border,widthMM:trim+2*border,heightMM:height+2*border}
}

function cropMarks(allowance:number) {
  const border=allowance+5
  const gradients=[]
  const margins=[]
  for (const side of ['left','right']) for (const end of ['top','bottom']) {
    const ink='linear-gradient(#000,#000) '
    const x=ink+side+' 0 '+end+' '+border+'mm/4mm .2mm no-repeat'
    const y=ink+side+' '+border+'mm '+end+' 0/.2mm 4mm no-repeat'
    gradients.push(x,y)
    margins.push('@'+end+'-'+side+'-corner {content:"";background:'+x+','+y+'}')
  }
  return {jacket:gradients.join(','), margins:margins.join('\n')}
}

export function printSheet(a:Article,fr:boolean,settings:PrintSettings) {
  const {paper,first,last,count}=settings
  const layout={...(a.layout||defaultLayout),paper,toc:settings.toc&&first===1&&last===count}
  const whole=first===1&&last===count
  const source=articleBook({...a,layout},fr,'book',whole?undefined:{first,last},'',{cover:false,embedRecordings:false,includeTranscripts:true})
  const {trim,height,allowance,border,widthMM,heightMM}=sheetSize(paper,settings.bleed,settings.marks)
  const margins=printMargins(layout,border)
  const cover=layout.cover&&settings.cover&&first===1?
    encodeURIComponent(bookCoverSVG(layout.cover,a.title,layout.author,paper,'front')):''
  const page=border?widthMM+'mm '+heightMM+'mm':paper
  const marks=cropMarks(allowance)
  const styles=`
    @page {size:${page}; margin:${margins.normal};
      ${settings.marks?marks.margins:''}
    }
    ${margins.mirror}
    @page jacket {size:${page};margin:0}
    @page photo {size:${page};margin:0}
    @media print {
      .print-jacket {page:jacket;position:relative;height:${heightMM-0.5}mm;break-after:page;overflow:hidden}
      .print-jacket img {position:absolute;left:${border-allowance}mm;top:${border-allowance}mm;
        width:${trim+allowance*2}mm;height:${height+allowance*2}mm;max-width:none;max-height:none;object-fit:cover}
      .book-photo-page {height:${heightMM-.5}mm;width:${widthMM}mm}
      .book-photo-page figure {position:absolute;left:${border-allowance}mm;top:${border-allowance}mm;right:auto;bottom:auto;
        width:${trim+allowance*2}mm!important;height:${height+allowance*2}mm!important}
      ${settings.marks?'.book-photo-page::after {content:"";position:absolute;inset:0;background:'+marks.jacket+'}':''}
      .print-marks {position:absolute;inset:0;background:${marks.jacket}}
      ${settings.fitJacket?`
        .print-jacket {page:auto;height:auto}
        .print-jacket img {position:static;display:block;margin:auto;max-width:100%;
          height:auto;max-height:${height-32}mm;object-fit:contain}`:''}
    }
  `
  const overlay=settings.marks?'<div class="print-marks" aria-hidden="true"></div>':''
  const prefix=cover?'<div class="print-jacket"><img alt="" src="data:image/svg+xml;charset=utf-8,'+cover+'">'+overlay+'</div>':''
  return source.replace('</style>',()=>styles+'</style>').replace('<body>',()=>'<body>'+prefix)
}
