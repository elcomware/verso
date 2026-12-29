import {
  Baseline, CaseLower, CaseSensitive, CaseUpper, Highlighter, PaintBucket,
  RemoveFormatting, Strikethrough, Subscript, Superscript,
} from 'lucide-react'
import { PaintField } from '../../ui/PaintField'
import { contrast } from '../brand/brand'
import type { RichStyle, LetterCase } from './richStyle'
import './letterTools.css'

type Props = {
  style: RichStyle
  ink: string
  selection: boolean
  apply: (patch: RichStyle) => void
  convert: (mode: LetterCase) => void
  fr: boolean
}

// Canvas and Video both style a range in the current translation. A collapsed
// selection targets the whole current text, leaving the other language intact.
export function LetterTools({ style, ink, selection, apply, convert, fr }: Props) {
  const t = (en: string, french: string) => fr ? french : en
  const value = style.ink || ink
  const highlight = style.highlight ?? (contrast(value, '#ffe495') >= 4.5 ? '#ffe495' : '#174f43')
  const textLabel = t('Word colour', 'Couleur des caractères')
  const bgLabel = t('Highlight colour', 'Couleur de surlignage')
  const sizeLabel = t('Relative type size', 'Taille relative')
  const button = (access: string, label: string, Icon: typeof Baseline, run: () => void, active?: boolean) =>
    <button type="button" data-access={access} title={label} aria-label={label} aria-pressed={active} onClick={run}><Icon size={17} aria-hidden /></button>
  const colour = (access: string, label: string, Icon: typeof Baseline, hex: string, change: (value: string) => void) =>
    <label data-access={access} title={label}>
      <Icon size={16} aria-hidden /><i style={{ background: hex }} />
      <input type="color" aria-label={label} value={hex} onChange={e => change(e.target.value)} />
    </label>
  return (
    <div className="letter-tools" role="group" aria-label={t('Character styles', 'Styles de caractères')}
      onMouseDown={e => { if ((e.target as Element).closest('button')) e.preventDefault() }}>
      <div className="letter-tools-scope">
        <span>{selection ? t('Selected text', 'Sélection') : t('Whole text', 'Texte entier')}</span>
        <select data-access="layer.scale" title={sizeLabel} aria-label={sizeLabel} value={style.scale ?? 100}
          onChange={e => apply({ scale: Number(e.target.value) === 100 ? undefined : Number(e.target.value) })}>
          {[...new Set([50, 65, 75, 85, 100, 110, 125, 150, 175, 200, 250, 300, style.scale ?? 100])]
            .sort((a,b) => a-b).map(n => <option key={n} value={n}>{n}%</option>)}
        </select>
      </div>
      <div className="letter-tools-grid">
        {colour('layer.ink', textLabel, Baseline, value, ink => apply({ ink }))}
        {colour('layer.highlight', bgLabel, PaintBucket, highlight, highlight => apply({ highlight }))}
        {button('layer.highlight', t('Highlight', 'Surligner'), Highlighter, () => apply({ highlight: style.highlight ? undefined : highlight }), !!style.highlight)}
        {button('layer.strike', t('Strikethrough', 'Barrer'), Strikethrough, () => apply({ strike: !style.strike }), !!style.strike)}
        {button('layer.clearStyles', t('Clear character styles', 'Effacer les styles'), RemoveFormatting, () => apply({
          bold: undefined, italic: undefined, underline: undefined, highlight: undefined,
          typeface: undefined, ink: undefined, strike: undefined, script: undefined, scale: undefined,
        }))}
        {button('layer.uppercase', t('Uppercase', 'Majuscules'), CaseUpper, () => convert('upper'))}
        {button('layer.lowercase', t('Lowercase', 'Minuscules'), CaseLower, () => convert('lower'))}
        {button('layer.titleCase', t('Title case', 'Initiales en majuscules'), CaseSensitive, () => convert('title'))}
        {button('layer.superscript', t('Superscript', 'Exposant'), Superscript, () => apply({ script: style.script === 'super' ? undefined : 'super' }), style.script === 'super')}
        {button('layer.subscript', t('Subscript', 'Indice'), Subscript, () => apply({ script: style.script === 'sub' ? undefined : 'sub' }), style.script === 'sub')}
      </div>
      <details className="letter-paint">
        <summary>{t('Custom text and highlight colours', 'Couleurs du texte et du surlignage')}</summary>
        <div data-access="layer.ink"><PaintField name={t('Character colour', 'Encre du texte')} value={value}
          change={ink => apply({ ink })} clear={() => apply({ ink: undefined })} /></div>
        <div data-access="layer.highlight"><PaintField name={t('Word highlight', 'Surlignage du texte')} value={style.highlight}
          change={highlight => apply({ highlight })} clear={() => apply({ highlight: undefined })} /></div>
      </details>
    </div>
  )
}
