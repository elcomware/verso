// Parse bounded SVG path data without a DOM. Every supplied control
// point and endpoint must fit the 1000 × 1000 local square.
const number=/[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/y
const arity:Record<string,number>={M:2,L:2,H:1,V:1,C:6,S:4,Q:4,T:2,A:7,Z:0}
const inside=(v:number)=>v>=0&&v<=1000
export function validMotionPath(path:string):boolean {
  if(typeof path!=='string'||!path.length||path.length>8192)return false
  let i=0,x=0,y=0,startX=0,startY=0,command='',count=0
  function space(){while(i<path.length&&/[ \t\n\r]/.test(path[i]))i++}
  space()
  if(path[i]!=='M'&&path[i]!=='m')return false
  while(i<path.length){
    if(++count>512)return false
    const fresh=/[a-zA-Z]/.test(path[i])
    if(fresh)command=path[i++]
    const op=command.toUpperCase(),n=arity[op]
    if(n===undefined)return false
    const rel=op!==command
    const a:number[]=[]
    for(let j=0;j<n;j++){
      space()
      if((j||!fresh)&&path[i]===','){i++;space()}
      if(op==='A'&&(j===3||j===4)){
        if(path[i]!=='0'&&path[i]!=='1')return false
        a.push(+path[i++])
      }else{
        number.lastIndex=i
        const token=number.exec(path)?.[0]
        if(!token||token.length>32||!Number.isFinite(+token))return false
        a.push(+token)
        i+=token.length
      }
    }
    if(op==='Z'){x=startX;y=startY;command=''}
    else if(op==='H')x=a[0]+(rel?x:0)
    else if(op==='V')y=a[0]+(rel?y:0)
    else{
      if(op==='A'&&(!inside(a[0])||!inside(a[1])||Math.abs(a[2])>360))return false
      const dx=rel?x:0,dy=rel?y:0
      for(let j=op==='A'?5:0;j<n;j+=2){
        x=dx+a[j];y=dy+a[j+1]
        if(!inside(x)||!inside(y))return false
      }
      if(op==='M'){startX=x;startY=y;command=rel?'l':'L'}
    }
    if(!inside(x)||!inside(y))return false
    space()
  }
  return true
}
