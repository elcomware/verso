import type {Plan} from './plans'

// Four small prints share a single frame. All paths scale with the plan card.
export function PlanArt({name}:{name:Plan}){
  return <svg className="vp-print" viewBox="0 0 132 92" aria-hidden="true" focusable="false">
    {name==='Free' && <>
      <circle cx="95" cy="33" r="17" fill="#ffdc8b"/>
      <path fill="#98d9bd" d="M8 92Q37 75 56 47Q76 21 97 48T140 60V96Z"/>
      <path fill="#49aa90" d="M-8 96C51 91 62 33 103 55Q124 69 139 61V94Z"/>
      <path fill="#1e7f73" d="M12 97Q64 92 93 61T145 34V94Z"/>
      <g fill="none" stroke="#a6e8c7" strokeWidth=".9">{Array.from({length:9},(_,i)=>
        <path key={i} transform={'translate('+i*6+' 0)'} d="M8 98C93 99 84 42 141 38"/>)}</g>
    </>}
    {name==='Mini' && <>
      <path fill="#3c7693" d="M10 92 87 0H118L53 92Z"/>
      <path fill="#77b9c3" d="M20 93 107 8 73 92Z"/>
      <path fill="#d0ebdc" d="M33 66 117 16 71 79Z"/>
      <path fill="#396a8b" d="M33 66 70 64 71 79Z"/>
      <path fill="#f4cd78" d="M70 64 117 16 94 92H81Z"/>
      <path fill="#79bcbf" d="M71 79 81 92 70 64Z"/>
      <path fill="none" stroke="#badede" strokeDasharray="3 3" d="M9 94C14 74 36 68 54 80Q68 92 55 99"/>
      <path fill="#ffe5ad" d="M60 18l1.8 6L68 26l-6.2 2L60 34l-2-6-6-2 6-2Z"/>
    </>}
    {name==='Max' && <>
      {['#695bb1','#8874d0','#a890ed','#ceb4fa','#f9d89f'].map((fill,i)=>
        <path key={fill} fill={fill} d="M7 8Q3 5 3 13V78Q3 85 10 82L62 50Q68 46 62 41Z" transform={'translate('+(6+14*i)+' 1)'}/>)}
      <path fill="#523f85" d="M83 31 106 46 83 60Z"/>
      <path d="M19 92 132 23M38 92 132 35M57 92 132 47" fill="none" stroke="#f1d8ee" strokeWidth=".7" opacity=".7"/>
    </>}
    {name==='Ultimate' && <g transform="translate(87 49)">
      {['#c74e37','#f18246','#f5ae58','#ffdf91','#f19c44','#ec6336','#b83e29','#e65d36','#f39145','#ffd87f','#edaa55','#e76c37'].map((fill,i)=>
        <path key={fill} fill={fill} d="M0 0Q-18 -19 -11 -48L0 -62Q19 -31 0 0" transform={'rotate('+i*30+')'}/>)}
      <circle r="20" fill="#883c31"/>
      <path fill="#ffedb7" d="M0 -18Q2 -2 17 0Q2 2 0 18Q-2 2 -17 0Q-2 -2 0 -18Z"/>
    </g>}
  </svg>
}
