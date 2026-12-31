import type { ReactNode } from 'react'
import { CodeXml, PanelsTopLeft, Workflow } from 'lucide-react'
import { StageDock } from '../editor/StageDock'

export type PrototypeMode='links'|'preview'|'export'
export function PrototypeDock({fr,open,end}:{fr:boolean;open:(mode:PrototypeMode)=>void;end:ReactNode}){
  return <StageDock fr={fr}>
    <nav className="sv-modes" aria-label={fr?'Maquette':'Mockup'}>
      <button data-stage="design" aria-current="step" aria-pressed="true" type="button"
        onClick={()=>document.querySelector<HTMLElement>('.pe-root canvas[tabindex]')?.focus()}>
        <PanelsTopLeft aria-hidden/>{fr?'Création':'Design'}
      </button>
      <button data-stage="links" type="button" data-access="create.mockup" onClick={()=>open('links')}>
        <Workflow aria-hidden/>Prototype
      </button>
      <button data-stage="code" type="button" onClick={()=>open('export')}>
        <CodeXml aria-hidden/>{fr?'Publier':'Publish'}
      </button>
    </nav>
    {end}
  </StageDock>
}
