import {useState} from 'react'
import {Plus,Network,Workflow,UsersRound,Waypoints,Lightbulb,Columns3,ChartGantt,CalendarDays,Grid2X2,ListOrdered,GalleryHorizontalEnd} from 'lucide-react'
import {blankPage,createProject,type Project} from '../model'
import type {Layer} from '../layers'
import type {Nav} from './types'
import {Dialog} from './UI'
const cats=['Popular','Operations & Process','People & Org','IT & Cloud','Risk & Compliance','Clinical & Care','Strategy & Planning','Projects & Ideation']
const kinds=['Blank','Genogram','Flowchart','Org Chart','Mind Map','Brainstorming','Kanban','Gantt Chart','Monthly Timeline','SWOT Analysis','Infographic','Carousel']
const descriptions=['Start from scratch','Family · clinical','Decisions & paths','People & teams','Branching ideas','Idea capture','Boards & swimlanes','Timeline & dependencies','Month-by-month plan','Four-quadrant strategy','Explain a process','One idea per slide']
const groups=['1234567','25','1345','1235','367','67','1347','167','167','46','1234567','1234567']
const icons=[Plus,Network,Workflow,UsersRound,Waypoints,Lightbulb,Columns3,ChartGantt,CalendarDays,Grid2X2,ListOrdered,GalleryHorizontalEnd]
const prompts=['','Parent A|Parent B|Child A|Child B|Child C','Request|Approved?|Return for changes|Publish','Director|Operations|Programmes|Finance','Campaign|Audience|Message|Budget|Channels','Interview a customer|Show the process|Explain the benefit|Share an example|Ask a question|Review the results','Research|Draft the post|Proofread|Publish to channels|Prepare the report|Archive','Discovery|Drafting|Review|Publication','Research|Design|Launch|Review','Strong local network|Limited staff time|New partnerships|Seasonal demand']
const colours=['#214842','#BB462A','#C58D38','#536177']
export function diagram(mode:number,name:string,rows:string[],month=0):Project{
 const p=blankPage(),layers:Layer[]=[]
 const shape=(x:number,y:number,w:number,h:number,ink:string,kind:Layer['kind']='box',angle=0)=>layers.push({id:'shape-'+layers.length,kind,x,y,w,h,ink,angle,name:kind==='line'?'Connector':'Panel'})
 const label=(s:string,x:number,y:number,w:number,size=31,ink='#1D3334',align:Layer['align']='center')=>layers.push({id:'copy-'+layers.length,kind:'text',x,y,w,h:.08,face:'DM',bold:true,align,size:Math.min(size,Math.max(15,Math.floor(1080*w/(.59*Math.max(s.length,1))))),ink,en:s,fr:s,name:s.slice(0,50)})
 const card=(v:string,x:number,y:number,w:number,i:number)=>{shape(x,y,w,.105,colours[i%4]);label(v,x+.01,y+.039,w-.02,32,'#FFFFFF')}
 const line=(x:number,y:number,w:number,h:number)=>shape(x,y,Math.max(w,.01),h,'#A8ABA3','line')
 if(mode){
 shape(.058,.065,.09,.009,'#C94A26');label(kinds[mode].toUpperCase(),.18,.056,.75,24,'#9D3E26','left')
 label(name,.055,.122,.89,67,'#1B3032','left')
 if(mode===1||mode===3||mode===2){
 if(mode===1){line(.29,.345,.42,.004);card(rows[0],.135,.295,.31,0);card(rows[1],.555,.295,.31,1)}
 else card(rows[0],.31,.295,.38,0)
 line(.498,.346,.004,.235)
 const start=mode===1?2:mode===2?2:1,n=rows.length-start
 if(mode===2){shape(.432,.461,.136,.109,'#E9D9B7','box',45);label(rows[1],.39,.504,.22,25)}
 line(.5-.45*(n-1)/n,.58,.9*(n-1)/n,.004)
 rows.slice(start).forEach((v,i)=>{const x=.05+.9*(i+.5)/n;line(x,.58,.004,.12);card(v,x-.41/n,.7,.82/n,i+1);if(mode===2)label(i?'YES':'NO',x+.01,.628,.12,20)})
 }else if(mode===4){
 ;[[.5,.3],[.5,.8],[.2,.55],[.8,.55]].forEach(([x,y],i)=>{line(Math.min(x,.5),Math.min(y,.55),Math.max(.01,Math.abs(x-.5)),Math.max(.004,Math.abs(y-.55)));card(rows[i+1],x-.133,y-.052,.266,i)})
 card(rows[0],.37,.5,.26,0)
 }else if(mode===5||mode===9){
 rows.forEach((v,i)=>{const x=.055+i%2*.455,y=.26+Math.floor(i/2)*(mode===5?.202:.292);shape(x,y,.428,mode===5?.172:.267,['#E7EEE7','#F5E6DA','#F4ECCE','#E4EAF0'][i%4]);label(mode===9?['Strengths','Weaknesses','Opportunities','Threats'][i]:'0'+(i+1),x+.03,y+.033,.36,32,colours[i%4],'left');label(v,x+.03,y+.1,.36,28,'#1F3233','left')})
 }else if(mode===6){
 ;['To do','In progress','Done'].forEach((v,i)=>{const x=.055+i*.301;shape(x,.26,.285,.56,'#EAEDE9');card(v,x,.26,.285,i);for(let j=0;j<2;j++){shape(x+.014,.39+j*.2,.257,.17,'#FFFFFF');label(rows[i*2+j],x+.026,.45+j*.2,.23,26)}})
 }else if(mode===7){
 for(let i=0;i<4;i++){label('Week '+(i+1),.35+i*.15,.273,.14,22);line(.35+i*.15,.32,.002,.53)}
 rows.forEach((v,i)=>{label(v,.055,.375+i*.126,.28,29,'#1F3233','left');shape(.361+i*.15,.362+i*.126,i<3?.21:.129,.053,colours[i]);if(i<3)line(.515+i*.15,.415+i*.126,.003,.075)})
 }else if(mode===8){line(.277,.328,.005,.46);rows.forEach((v,i)=>{let y=.3+i*.145;label(new Date(2026,month+i).toLocaleString('en',{month:'long'}),.041,y+.029,.204,28);shape(.26,y+.03,.04,.032,colours[i],'ellipse');card(v,.335,y,.58,i)})}
 p.layers=layers;p.en.caption=p.fr.caption=[name,...rows].join('\n')
 }
 return {...createProject(),name, pages:[p]}
}
export function Create({go,open}:{go:Nav,open:(p:Project)=>void}){
 const [cat,C]=useState(0),[q,Q]=useState(''),[mode,M]=useState(0),[name,N]=useState(''),[rows,R]=useState<string[]>([]),[month,monthSet]=useState(new Date().getMonth())
 function pick(i:number){if(i===0)return open(diagram(0,'Untitled post',[]));if(i>=10)return go(i===10?'info':'quick');N(kinds[i]);M(i);R(prompts[i].split('|'))}
 return <><div className="sx"><h1>Create new</h1><div className="spacer"/><input value={q} onChange={e=>Q(e.target.value)} placeholder="Search diagram types"/></div>
 <div className="s-tabs">{cats.map((s,i)=><button className={cat===i?'sel':''} key={s} onClick={()=>C(i)}>{s}</button>)}</div>
 <div className="s-cards">{kinds.map((s,i)=>{const Icon=icons[i];return (!cat||groups[i].includes(String(cat)))&&(s+descriptions[i]).toLowerCase().includes(q.toLowerCase())?<button key={s} onClick={()=>pick(i)}><div style={{display:'grid',placeItems:'center',height:134,background:['#f5f5f3','#f4ece5','#ebf0f7','#edeada','#e1efeb'][i%5]}}><Icon size={72} style={{strokeWidth:1,color:colours[i%4]}}/></div><b>{s}</b><small>{descriptions[i]}</small></button>:null})}</div>
 {mode>0&&<Dialog title={kinds[mode]} close={()=>M(0)}><p>Edit the entries below, then adjust individual objects on the canvas.</p><input style={{width:'100%'}} aria-label="Title" maxLength={48} value={name} onChange={e=>N(e.target.value)}/>{mode===8&&<select aria-label="Starting month" value={month} onChange={e=>monthSet(+e.target.value)}>{Array.from({length:12},(_,i)=><option key={i} value={i}>{new Date(2026,i).toLocaleString('en',{month:'long'})}</option>)}</select>}{rows.map((v,i)=><label className="srow" key={i}>{mode===9?['Strengths','Weaknesses','Opportunities','Threats'][i]:mode===6?['To do','In progress','Done'][Math.floor(i/2)]:i+1}<input style={{flex:1}} value={v} maxLength={42} onChange={e=>R(rows.map((u,j)=>j===i?e.target.value:u))}/></label>)}<button className="sb dark" style={{marginTop:16}} disabled={!name.trim()||rows.some(r=>!r.trim())} onClick={()=>open(diagram(mode,name,rows,month))}>Open in editor</button></Dialog>}</>
}
