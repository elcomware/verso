import type { ReactNode } from 'react'
import { StageIcon } from '../../ui/StageIcon'
import { StageDock } from '../editor/StageDock'

export type PrototypeMode='links'|'preview'|'export'
export function PrototypeDock({fr,open,end}:{fr:boolean;open:(mode:PrototypeMode)=>void;end:ReactNode}){
  return <StageDock fr={fr}>
    <nav className="sv-modes" aria-label={fr?'Maquette':'Mockup'}>
      <button data-stage="design" aria-current="step" aria-pressed="true" type="button"
        onClick={()=>document.querySelector<HTMLElement>('.pe-root canvas[tabindex]')?.focus()}>
        <StageIcon kind="design" realistic/>{fr?'Création':'Design'}
      </button>
      <button data-stage="links" type="button" data-access="create.mockup" onClick={()=>open('links')}>
        <StageIcon kind="links"/>Prototype
      </button>
      <button data-stage="code" type="button" onClick={()=>open('export')}>
        <StageIcon kind="source"/>{fr?'Publier':'Publish'}
      </button>
    </nav>
    {end}
  </StageDock>
}
