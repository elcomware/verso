import {
  AlignLeft, AudioLines, Bold, Eraser, Film, Heading2, Heading3, Image, Italic, LetterText, Link2, List,
  ListOrdered, MessageSquareQuote, Minus, SeparatorHorizontal, Sigma, Strikethrough, Table2, Text, Type, Underline,
} from 'lucide-react'
import { InspectorFold } from '../editor/InspectorFold'
import type { RichRun, RichStyle } from '../typography/richStyle.ts'
import { labels, MediaEdit, TableControls } from './ArticleElements'
import { articleKinds, mediaKinds, textKinds, type Block } from './articleText.ts'

export const blockIcons={
  paragraph:Text,h2:Heading2,h3:Heading3,list:List,ordered:ListOrdered,quote:MessageSquareQuote,
  callout:MessageSquareQuote,image:Image,audio:AudioLines,video:Film,button:Link2,
  divider:Minus,table:Table2,equation:Sigma,pagebreak:SeparatorHorizontal,
}
export const blockSizes=[12,14,16,17,18,20,22,23,24,26,28,30,32,36,40,44,48,56,64,72,80,96]
export const spacing=[100,115,125,140,150,165,180,200,220,240]
export const defaultFontSize=(k?:Block['kind'])=>k==='h2'?30:k==='h3'||k==='quote'?23:17
// Imported documents can use valid values between the ribbon presets.
export const choices=(presets:number[],value?:number)=>value&&!presets.includes(value)?[...presets,value].sort((a,b)=>a-b):presets

type Props={
  replace:()=>void; b:Block; fr:boolean; n:number; patch:(values:Partial<Block>)=>void
  source:boolean; run?:RichRun; selection:boolean; mark:(change:RichStyle)=>void
}
export function BlockProperties({b,fr,n,patch,source,run,selection,mark,replace}:Props) {
  const t=(en:string,f:string)=>fr?f:en
  const kind=b.kind
  if(mediaKinds.includes(kind)||kind==='button')
    return <MediaEdit replace={replace} key={b.id} inspector b={b} fr={fr} n={n} patch={patch}/>
  if(kind==='table'&&b.cells)return <InspectorFold icon={Table2} title={t('Rows and columns','Lignes et colonnes')}
    summary={b.cells.length+' × '+b.cells[0].length}>
    <TableControls b={b} fr={fr} patch={patch} inspector/>
    <small>{t('The first row contains column headings.','La première ligne contient les titres des colonnes.')}</small>
  </InspectorFold>
  if(kind==='equation')return <InspectorFold icon={Sigma} title={t('Equation source','Source de l’équation')} summary={b.text}>
    <label>{t('Formula','Formule')}<input data-access="action.articles.formula" spellCheck={false} maxLength={2048} value={b.text}
      onChange={e=>patch({text:e.target.value})}/></label>
  </InspectorFold>
  if(!textKinds.includes(kind))return null
  const size=defaultFontSize(kind)
  const typeface=t('Font family','Famille de police')
  const align={left:t('Left','Gauche'),center:t('Centre','Centre'),right:t('Right','Droite'),justify:t('Justify','Justifié')}
  return <>
    <InspectorFold icon={AlignLeft} title={t('Block formatting','Format du bloc')} summary={align[b.align||'left']}>
      <div className="bk-pair">
        <label>{t('Block type','Type de bloc')}
          <select data-access="action.articles.block_type" value={kind} onChange={e=>patch({kind:e.target.value as Block['kind'],tone:undefined})}>
            {articleKinds.filter(k=>textKinds.includes(k)).map(k=><option key={k} value={k}>{labels[k][fr?1:0]}</option>)}
          </select>
        </label>
        <label>{t('Alignment','Alignement')}
          <select data-access="action.articles.alignment" value={b.align||'left'} onChange={e=>patch({align:e.target.value as Block['align']})}>
            {Object.entries(align).map(([value,name])=><option key={value} value={value}>{name}</option>)}
          </select>
        </label>
      </div>
      {kind==='callout'&&<label>{t('Tone','Ton')}<select data-access="action.articles.tone" value={b.tone||'info'}
        onChange={e=>patch({tone:e.target.value as Block['tone']})}>
        {['info','success','warning','note'].map((v,i)=><option key={v} value={v}>{(fr?['Info','Réussite','Attention','Note']:['Info','Success','Warning','Note'])[i]}</option>)}
      </select></label>}
      {(kind==='list'||kind==='ordered')&&<small>{t('Press Enter for the next item. Press it twice to finish the list.',
        'Entrée ajoute un élément. Deux fois Entrée termine la liste.')}</small>}
    </InspectorFold>
    <InspectorFold icon={LetterText} title={t('Typography','Typographie')} summary={(b.size||size)+' px'}>
      <label>{typeface}<select value={b.font||''} onChange={e=>patch({font:e.target.value as Block['font']||undefined})}>
        <option value="">{t('Default','Défaut')}</option><option value="serif">Serif</option><option value="sans">Sans</option><option value="mono">Mono</option>
      </select></label>
      <div className="bk-pair">
        <label>{t('Font size','Taille du texte')}
          <select data-access="action.articles.font_size" value={b.size||''} onChange={e=>patch({size:Number(e.target.value)||undefined})}>
            <option value="">Auto · {size} px</option>
            {choices(blockSizes,b.size).map(v=><option key={v} value={v}>{v} px</option>)}
          </select>
        </label>
        <label>{t('Line height','Hauteur de ligne')}
          <select data-access="action.articles.line_height" value={b.leading||''} onChange={e=>patch({leading:Number(e.target.value)||undefined})}>
            <option value="">Auto</option>
            {choices(spacing,b.leading).map(v=><option key={v} value={v}>{v/100}</option>)}
          </select>
        </label>
      </div>
    </InspectorFold>
    {!source&&<InspectorFold icon={Type} title={t('Emphasis','Mise en valeur')}
      summary={selection?t('Selected text','Sélection'):t('Whole block','Bloc entier')}>
      <div className="wr-emphasis">
        {([['bold',Bold,t('Bold text','Texte gras')],['italic',Italic,t('Italic text','Texte italique')],
          ['underline',Underline,t('Underline text','Texte souligné')],['strike',Strikethrough,t('Strike text','Texte barré')]] as const)
          .map(([key,Icon,title])=><button type="button" title={title} aria-label={title} key={key}
            disabled={!b.text} aria-pressed={!!run?.[key]} onClick={()=>mark({[key]:!run?.[key]||undefined})}><Icon/></button>)}
        <button type="button" disabled={!b.text} title={t('Clear emphasis','Effacer la mise en valeur')}
          aria-label={t('Clear emphasis','Effacer la mise en valeur')} onClick={()=>mark({
            bold:undefined,italic:undefined,underline:undefined,strike:undefined,ink:undefined,highlight:undefined,
          })}><Eraser/></button>
      </div>
      <div className="bk-pair">
        <label>{t('Ink','Encre')}<input data-access="action.articles.ink" type="color" aria-label={t('Ink','Encre')} value={run?.ink||'#154b44'} disabled={!b.text} onChange={e=>mark({ink:e.target.value})}/></label>
        <label>{t('Highlight','Surligner')}<input data-access="action.articles.highlight" type="color" aria-label={t('Highlight','Surligner')} value={run?.highlight||'#ffe299'} disabled={!b.text} onChange={e=>mark({highlight:e.target.value})}/></label>
      </div>
      {!b.text&&<small>{t('Write a few words first.','Écrivez quelques mots.')}</small>}
    </InspectorFold>}
  </>
}
