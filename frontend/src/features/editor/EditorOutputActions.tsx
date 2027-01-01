import { Download, Play } from 'lucide-react'
import { glyph } from '../../ui/glyph'
import './editorOutputActions.css'

// Every editing shell uses the same output controls. The owner supplies
// its actual preview/export routes; the controls themselves never infer
// whether a project is a film, artwork, book or article.
export function EditorOutputActions({fr,preview,exportDesign,disabled=false,busy=false}:{
  fr:boolean; preview:()=>void; exportDesign:()=>void; disabled?:boolean; busy?:boolean
}) {
  const previewTitle=fr?'Aperçu':'Preview'
  const exportTitle=fr?'Exporter':'Export'
  return <>
    <span className="sv-output-divider" aria-hidden="true"/>
    <button type="button" className="pe-btn outline pe-preview-play sv-output-action"
      data-access="tool.preview" title={previewTitle} aria-label={previewTitle}
      disabled={disabled||busy} onClick={preview}>{glyph(Play)}</button>
    <button type="button" className="pe-btn black pe-export-action sv-output-action"
      title={exportTitle} aria-label={exportTitle} aria-busy={busy||undefined}
      data-hint={busy?(fr?'Chargement…':'Loading…'):undefined}
      disabled={disabled||busy} onClick={exportDesign}>{glyph(Download)}</button>
  </>
}
