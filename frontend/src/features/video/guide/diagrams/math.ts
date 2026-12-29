// Pure functions of scene time keep seeking independent of previous frames.
export const wedge=(index:number,total:number)=>({
  start:-Math.PI/2+index*2*Math.PI/total,
  end:-Math.PI/2+(index+1)*2*Math.PI/total,
})
export const quantity=(price:number,intercept:number)=>Math.max(0,intercept-price)

// Small-angle pendulum, SI units. The drawing always fits its own frame.
export const period=(centimetres:number)=>2*Math.PI*Math.sqrt(centimetres/100/9.81)
export const angle=(centimetres:number,t:number)=>Math.PI/18*Math.cos(2*Math.PI*t/period(centimetres))
