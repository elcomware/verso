import {createElement,type ComponentPropsWithRef} from 'react'

type Side='outline'|'inspector'
type Props=ComponentPropsWithRef<'div'>&{side:Side;as?:'div'|'section'|'aside';inlineDock?:boolean}

// All editor stages use the same pane contract and docking chrome. The
// stage supplies only the contents, commands, and semantic label. A pane
// without a suitable header (for example a floating media dialog) opts out
// of inline docking, not out of the shared positioning/resize behavior.
export function EditorSidePanel({side,as='div',inlineDock=true,...props}:Props){
  return createElement(as,{...props,'data-editor-panel':side,'data-inline-dock':inlineDock?'true':undefined})
}
