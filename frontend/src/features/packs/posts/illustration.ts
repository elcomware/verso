import type { Layer } from '../../layers/layers'
import { mix } from '../../brand/brand'

// One square coordinate system keeps circular drawings circular across sizes.
// Every silhouette is a native layer, including its negative space.
export function illustration(layers: Layer[], subject: string,
  frame: [number,number,number,number], colours: [string,string,string,string], fr:boolean) {
  const [x,y,w,h]=frame
  const [ink,paper,spot,gold]=colours
  const tint=mix(ink,paper,.77)
  const shape=(kind: Layer['kind'],left:number,top:number,width:number,height:number,
    colour:string,extra:Partial<Layer>={})=>{
    const name=kind==='ellipse'?'Ellipse':kind==='element'?'Motif':'Rectangle'
    const index=layers.length+1
    layers.push({id:'figure-'+index, name:name+' '+index, folderId:'art',folderName:fr?'Formes':'Shapes',
      kind,x:x+left*w,y:y+top*h,w:w*width,h:h*height,ink:colour,...extra})
  }
  const box=(a:number,b:number,c:number,d:number,colour:string)=>shape('box',a,b,c,d,colour)
  const disc=(a:number,b:number,d:number,colour:string)=>shape('ellipse',a,b,d,d,colour)
  const symbol=(id:number,a:number,b:number,c:number,d:number,colour:string,angle=0)=>
    shape('element',a,b,c,d,colour,{elementId:id,angle})
  switch(subject){
    case 'hotel':
      disc(.16,.04,.68,gold)
      for(let i=0;i<6;i++)box(.05+i*.027,.55+i*.076,.9-i*.054,.049,i%2===0?ink:spot)
      break
    case 'commerce':
      disc(.56,.14,.41,ink)
      disc(.62,.20,.29,paper)
      disc(.05,.18,.7,ink)
      box(.05,.16,.7,.37,ink)
      shape('ellipse',.05,.08,.7,.16,gold)
      shape('ellipse',.095,.112,.61,.095,spot)
      box(.02,.89,.91,.037,spot)
      break
    case 'school':
      for (let i=0;i<4;i++){
        symbol(46,.18*i,.29-.085*i,.46,.68+.085*i,i%2?ink:spot)
        symbol(46,.18*i+.077,.39-.085*i,.306,.58+.085*i,paper)
      }
      disc(.08,.05,.165,gold)
      break
    case 'restaurant':
      disc(.04,.04,.92,spot)
      disc(.105,.105,.79,paper)
      disc(.137,.137,.726,gold)
      disc(.163,.163,.674,paper)
      symbol(99,.25,.25,.5,.5,ink)
      break
    case 'skincare':
      disc(.05,.05,.9,tint)
      symbol(71,.31,.09,.38,.56,spot)
      for(let i=0;i<3;i++)shape('ellipse',.16+.06*i,.60+.08*i,.68-.12*i,.12,i===1?ink:spot)
      break
    case 'craft':
      for(let i=0;i<7;i++){
        const radius=[.23,.32,.37,.31,.21,.155,.205][i]
        shape('ellipse',.5-radius,.785-.125*i,2*radius,.18,i%2===0?spot:gold)
      }
      shape('ellipse',.335,.06,.33,.065,ink)
      break
    case 'ngo':
      for(let i=0;i<4;i++){
        symbol(52,.05,.77-.215*i,.46,.22,i%2?ink:spot,0)
        symbol(52,.48,.76-.215*i,.46,.22,i%2?spot:ink,180)
      }
      break
    case 'education':
      // Four blades of a paper windmill.
      for(let i=0;i<4;i++){
        const [a,b]=[[.11,.11],[.5,.11],[.50,.50],[.11,.50]][i]
        symbol(58,a,b,.39,.39,[ink,spot,gold,spot][i],90*i-180)
      }
      disc(.44,.44,.12,paper)
      disc(.467,.467,.066,ink)
      break
    case 'property':
      disc(.075,.075,.85,gold)
      for(let i=0;i<5;i++)box(.04,.47+.103*i,.48+i*.107,.065,ink)
      box(.325,.11,.046,.77,ink)
      box(.694,.11,.046,.77,ink)
      break
    case 'summit':
      for(let i=0;i<15;i++){
        const height=[1,2,4,6,4,2,6,9,8,5,3,1,3,2,1][i]*.099
        box(.03+.064*i,(1-height)/2,.046,height,i%4===1?spot:i%3?ink:gold)
      }
      break
    case 'travel':
      disc(.33,.03,.45,gold)
      symbol(49,.02,.18,.66,.62,ink)
      symbol(49,.37,.35,.61,.45,spot)
      for(let i=0;i<3;i++)box(.08+i*.064,.815+.066*i,.84-i*.128,.034,ink)
      break
    case 'architecture':
      for(let i=0;i<6;i++)symbol(46,.01+i*.05,.018+i*.09,.98-.1*i,.98-.09*i,i%2===0?ink:paper)
      disc(.392,.68,.216,spot)
      break
    case 'software':
      for(let i=0;i<7;i++){
        const height=[.15,.27,.37,.31,.94,.43,.36][i]
        box(.026+i*.137,.963-height,.118,height,i===4?spot:mix(ink,paper,.61-i*.095))
      }
      break
    case 'faith':
      disc(.05,.05,.9,gold)
      box(.45,.125,.10,.84,paper)
      box(.25,.31,.5,.10,paper)
      for(let i=0;i<5;i++)box(.03+i*.047,.68+.062*i,.94-.094*i,.028,ink)
      break
    case 'enterprise':
      disc(.04,.04,.92,tint)
      symbol(73,.1,.1,.8,.8,ink)
      break
  }
}
