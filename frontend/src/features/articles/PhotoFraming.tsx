import { useState } from 'react'

export type Frame = { ratio: number; position: number }
export const original: Frame = { ratio: 0, position: 50 }

// Match CSS object-fit:cover / object-position, including panoramas and portrait sources.
// Only the axis with overflow is shifted. Fit keeps the existing JPEG byte for byte.
export function sourceArea(width: number, height: number, frame = original) {
  const w = frame.ratio ? Math.min(width, height * frame.ratio) : width
  const h = frame.ratio ? Math.min(height, width / frame.ratio) : height
  return { x: (width - w) * frame.position / 100, y: (height - h) * frame.position / 100, w, h }
}

type Props = {
  src: string
  alt: string
  frame: Frame
  change: (frame: Frame) => void
  fr: boolean
}

export function PhotoFraming({ src, alt, frame, change, fr }: Props) {
  const [aspect, set] = useState(0)
  const { ratio, position } = frame
  const shape = ratio || aspect || 1
  return <div className="wr-frame">
    <div className="wr-frame-view">
      <img src={src} alt={alt} onLoad={e=>set(e.currentTarget.naturalWidth/e.currentTarget.naturalHeight)}
        style={{ aspectRatio: shape, width: Math.min(shape * 25, 10000)+'dvh', objectPosition: position+'% '+position+'%' }}/>
    </div>
    <label>{fr?'Cadrage':'Framing'}
      <select value={ratio} onChange={e=>change({ratio:Number(e.target.value),position:50})}>
        <option value={0}>{fr?'Image entière':'Fit original'}</option>
        {[[16,9],[4,3],[1,1],[4,5],[2,3]].map(([w,h])=>
          <option key={w+'/'+h} value={w/h}>{fr?'Recadrer':'Crop'} · {w}:{h}</option>)}
      </select>
    </label>
    {!!ratio&&aspect>0&&Math.abs(ratio-aspect)>.001&&<label>
      {ratio<aspect?(fr?'Position horizontale':'Horizontal position'):(fr?'Position verticale':'Vertical position')}
      <input type="range" value={position} onChange={e=>change({ratio,position:e.target.valueAsNumber})}/>
    </label>}
  </div>
}
