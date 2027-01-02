import {useId,type CSSProperties} from 'react'

export type StageMaterialKind='write'|'design'|'video'|'publish'
export const isStageMaterial=(kind:string):kind is StageMaterialKind=>
  kind==='write'||kind==='design'||kind==='video'||kind==='publish'

// Four primary workspace objects. Drawn as physical material planes at
// the original 24-unit grid, with a soft directional highlight across
// each solid surface, an edge bevel and a clear semantic-colour outline.
// No bitmap, filter blur, external asset or duplicate accessibility glyph.
export function StageMaterial({kind}:{kind:StageMaterialKind}){
  // Replicated rails (editor, preview, narrow view) must never share defs.
  const id='stage-material-'+useId().replace(/[^a-zA-Z0-9_-]/g,'')
  const paint=(name:'paper'|'pigment'|'edge'|'metal'):CSSProperties=>
    ({'--stage-material-paint':'url(#'+id+'-'+name+')'} as CSSProperties)
  const mix=(n:number,tint:string)=>'color-mix(in srgb,currentColor '+n+'%,'+tint+')'
  return <>
    <defs>
      <linearGradient data-stage-gradient="paper" id={id+'-paper'} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor={mix(8,'#fffefa')}/>
        <stop offset=".66" stopColor={mix(15,'#f5f2e9')}/>
        <stop offset="1" stopColor={mix(32,'#c7c6bb')}/>
      </linearGradient>
      <linearGradient data-stage-gradient="pigment" id={id+'-pigment'} x1="0" y1="0" x2=".85" y2="1">
        <stop offset="0" stopColor={mix(47,'#ffffff')}/>
        <stop offset=".42" stopColor="currentColor"/>
        <stop offset="1" stopColor={mix(69,'#202526')}/>
      </linearGradient>
      <linearGradient data-stage-gradient="edge" id={id+'-edge'} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor={mix(86,'#22292b')}/>
        <stop offset="1" stopColor={mix(43,'#202526')}/>
      </linearGradient>
      <linearGradient data-stage-gradient="metal" id={id+'-metal'} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor={mix(30,'#f8f6eb')}/>
        <stop offset=".44" stopColor={mix(18,'#fffefa')}/>
        <stop offset=".65" stopColor={mix(45,'#b7b5aa')}/>
        <stop offset="1" stopColor={mix(69,'#454b49')}/>
      </linearGradient>
    </defs>
    {kind==='write'&&<>
      {/* Folded stationery, ruled lightly. The nib visibly sits on the paper. */}
      <path data-material="edge" style={paint('edge')} d="M4 3.5h10l4.8 4.7V22H4Z" strokeWidth=".65"/>
      <path data-material="paper" style={paint('paper')} d="M2.8 2.3h10.4l4.4 4.4v14.1H2.8Z" strokeWidth="1.05"/>
      <path data-facet="face" d="M3.3 2.8h9.6l4.2 4.3v13.1H3.3Z" stroke="none"/>
      <path data-material="metal" style={paint('metal')} d="M13.2 2.4v4.3h4.3Z" strokeWidth=".7"/>
      <path data-stage-detail="true" fill="none" d="M5.8 7.8h4.7m-4.7 3.1h6.5m-6.5 3.1h4.9" strokeWidth=".8"/>
      <path data-facet="strong" data-material="pigment" style={paint('pigment')}
        d="m11.5 14.1 7.7-9.6a1.4 1.4 0 0 1 2-.2l.7.6a1.4 1.4 0 0 1 .2 2l-7.7 9.6Z" strokeWidth=".85"/>
      <path data-material="metal" style={paint('metal')} d="m11.5 14.1 2.9 2.4-4.4 3.1.5-3.9Z" strokeWidth=".75"/>
      <path data-stage-detail="true" data-stage-detail-surface="metal" fill="none" d="m11.7 17.2-1.4 1.8m7.5-12.8 2.8 2.2" strokeWidth=".7"/>
    </>}
    {kind==='design'&&<>
      {/* A physical sample board, backed by a second colour card. */}
      <path data-material="edge" style={paint('edge')} d="m6.5 2.8 14.8 2.1-2.2 15.6-14.9-2.1Z" strokeWidth=".8"/>
      <path data-material="paper" style={paint('paper')} d="M2.8 5.2h16.4v16H2.8Z" strokeWidth="1.05"/>
      <path data-facet="face" stroke="none" d="M3.4 5.8h15.2v14.8H3.4Z"/>
      <path data-facet="strong" data-material="pigment" style={paint('pigment')} d="M5 7.4h12v8.2H5Z" strokeWidth=".7"/>
      <path data-material="metal" style={paint('metal')} d="m5 15 3.9-4.4 2.7 2.9 2.4-2.1 3 3.6v.6H5Z" strokeWidth=".6"/>
      <circle data-material="paper" style={paint('paper')} cx="14.7" cy="9.6" r="1.1" strokeWidth=".5"/>
      <path data-stage-detail="true" fill="none" d="M5.2 17.7h6.2" strokeWidth=".9"/>
      <rect data-material="edge" style={paint('edge')} x="13.4" y="17.1" width="3.6" height="2.25" rx=".4" strokeWidth=".55"/>
    </>}
    {kind==='video'&&<>
      {/* Raised hinged clapper with inlaid slate stripes and a recessed face. */}
      <path data-material="edge" style={paint('edge')} d="M3.2 10h18.1v10.9l-1.3 1H4.3Z" strokeWidth=".75"/>
      <rect data-facet="strong" data-material="pigment" style={paint('pigment')} x="2.7" y="10.2" width="17.8" height="10.7" rx="1" strokeWidth="1.1"/>
      <path data-facet="face" d="M4.1 13.25h15v6.2h-15Z" strokeWidth=".55"/>
      <path data-material="paper" style={paint('paper')} d="M2.7 9.6h17.8v2.9H2.7Z" strokeWidth=".75"/>
      <path data-material="edge" style={paint('edge')} d="m5 9.6 2.6 0 2.1 2.9H7.1Zm6.9 0h2.6l2.1 2.9H14Z" stroke="none"/>
      <path data-material="pigment" style={paint('pigment')} d="m2.8 6.1 17.1-3.8.8 3.5L3.6 9.6Z" strokeWidth=".9"/>
      <path data-material="paper" style={paint('paper')} d="m6.1 5.4 2.5-.6 2.8 3.1-2.6.6Zm6.6-1.5 2.5-.6 2.8 3.1-2.5.6Z" stroke="none"/>
      <path data-material="paper" style={paint('paper')} d="m9.7 14.2 5.1 2.7-5.1 2.7Z" strokeWidth=".55"/>
    </>}
    {kind==='publish'&&<>
      {/* Folded coloured paper plane. Three physically separate planes,
          not a generic send arrow; the lower fold gives it actual depth. */}
      <path data-material="edge" style={paint('edge')} d="m9.6 14.7 11.9-10.8-6.2 16.7-3.2-3.3-1.8 2.4Z" strokeWidth=".8"/>
      <path data-material="paper" style={paint('paper')} d="m2.2 10 19.5-7.4-12.1 11Z" strokeWidth="1"/>
      <path data-facet="face" stroke="none" d="m3 10 17.5-6.6-11.1 9.6Z"/>
      <path data-facet="strong" data-material="pigment" style={paint('pigment')} d="M21.7 2.6 12 15.1l3 5.6Z" strokeWidth="1"/>
      <path data-material="metal" style={paint('metal')} d="M21.7 2.6 9.6 13.6l.7 6 1.7-4.5Z" strokeWidth=".75"/>
      <path data-stage-detail="true" fill="none" d="m4.1 10 12.2-4.8" strokeWidth=".65"/>
    </>}
  </>
}
