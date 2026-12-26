import {useState,useEffect,useRef,type ReactNode} from 'react'
import {ArrowRight,Bell,Bookmark,CalendarDays,ChevronRight,ChevronsUpDown,CircleHelp,Ellipsis,FolderClosed,House,Images,LayoutTemplate,Menu,PanelLeft,Plus,Search,Settings2,SwatchBook,Trash2,Upload} from 'lucide-react'
import {type Project,type Summary,type Format,type Locale,blankPage,createProject} from '../model'
import type {KitData} from '../Kits'
import {request} from '../project'
import {stock,gallery} from './Art'
import {Mark,Dialog} from './UI'
import {Preview} from '../Preview'
import {Agenda} from './Agenda'
import {Home,Templates} from './Home'
import {Guided} from './Guided'
import {BrandView} from './BrandView'
import {Create} from './Create'
import {Media} from './Media'
import type {View,Nav} from './types'
import './workspace.css'
export type WorkProps={view:View,go:Nav,p:Project,kits:KitData,workspace:string,open:(p:Project)=>void,start:(id:string,f?:Format,l?:Locale)=>void,windows:ReactNode,pro:boolean,account:()=>void,schedule:()=>void,notify:(s:string)=>void,advanced:(s?:string)=>void,media:(cb?:(url:string)=>void)=>void,importFile:(file:File)=>void,stockSearch:()=>void}
const navs=[['home','Home',House],['projects','Projects',FolderClosed],['templates','Templates',LayoutTemplate],['brand','Brand kits',SwatchBook],['media','Media library',Images],['planner','Planner',CalendarDays],['trash','Trash',Trash2],['settings','Settings',Settings2],['help','Help & support',CircleHelp]] as const
const names:Partial<Record<View,string>>={create:'Create new',quick:'Quick create',info:'Infographics',packs:'Industry packs'}
function useStored<T>(key:string,def:T){
 const [value,set]=useState<T>(()=>{try{return JSON.parse(localStorage.getItem(key)??'null')??def}catch{return def}})
 function write(v:T){set(v);try{localStorage.setItem(key,JSON.stringify(v))}catch{}}
 return [value,write] as const
}
export function Workspace(x:WorkProps){
 const {p,kits,view,go,workspace,open,windows,notify,start,pro}=x
 const [drawer,D]=useState(false),[collapsed,C]=useState(false),[dialog,S]=useState(''),[query,Q]=useState(''),[list,L]=useState<Summary[]>([]),[docs,Docs]=useState<Record<string,Project>>({}),[target,T]=useState('')
 const [trash,bin]=useStored<string[]>(workspace+'.trash',[]),[stars,fav]=useStored<string[]>(workspace+'.stars',[]),[username,U]=useStored(workspace+'.profile','Frankline S.'),[team,W]=useStored(workspace+'.team','North Studio')
 const [favoritesOnly,only]=useState(false)
 const file=useRef<HTMLInputElement>(null)
 const projects=list.filter(e=>!trash.includes(e.id))
 useEffect(()=>{let live=true;request<Summary[]>('').then(async rows=>{if(!live)return;L(rows);if(view==='projects')for(const r of rows.slice(0,12)){if(!live)break;const d=await request<Project>('/'+r.id);if(live)Docs(old=>({...old,[r.id]:d}))}}).catch(e=>notify(e.message));return()=>{live=false}},[view])
 useEffect(()=>{D(false);S('');Q('');only(false);document.querySelector('.ss-body')?.scrollTo(0,0)},[view])
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();S('Search studio')}if(e.key==='Escape')D(false)};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[])
 const title=navs.find(([v])=>v===view)?.[1]||names[view]
 const visit=(v:View)=>{D(false);S('');go(v)}
 function show(id:string){if(gallery.some(g=>g[0]===id))start(id);else request<Project>('/'+id).then(open).catch(e=>notify(e.message))}
 const navItem=([v,n,I]:typeof navs[number])=><button key={v} className={'snav '+(v===view?'on':'')} onClick={()=>visit(v)}><I size={18}/>{n}</button>

 const sidebar=<aside className="ss-side"><button className="slogo" onClick={()=>visit('landing')}><Mark/></button>
 <button className="steam" onClick={()=>S('Workspace')}><b>{team.slice(0,1)}</b><span><strong>{team}</strong><small>Team workspace</small></span><ChevronsUpDown size={16}/></button>
 {navs.slice(0,6).map(navItem)}
 <div className="slabel sx">Favourites<span className="spacer"/><button className="iconbtn" title="Choose favourite" onClick={()=>S('Search studio')}><Plus size={16}/></button></div>
 {stars.map(id=>{let entry=projects.find(v=>v.id===id);return entry?<button className="snav" key={id} onClick={()=>show(id)}><Bookmark size={15}/>{entry.name}</button>:null})}
 {stars.length===0&&[['Maison Ora','hero','coast'],['Atelier Forma','chair','forma'],['Field Notes','valley','field']].map(([n,pic,id])=><button key={id} className="snav s-fav" onClick={()=>show(id)}><img src={stock[pic]} alt=""/>{n}</button>)}
 <span className="spacer"/>{navs.slice(6).map(navItem)}
 <button className="sprofile" onClick={x.account}><b>{username.split(' ').map(s=>s[0]).join('').slice(0,2).toUpperCase()}</b><span><strong>{username}</strong>{pro&&<em>PRO</em>}<small>Personal account</small></span><Ellipsis size={18}/></button></aside>
 const header=<div className="ss-header"><button className="iconbtn" title="Toggle sidebar" onClick={()=>innerWidth<=950?D(!drawer):C(!collapsed)}>{innerWidth<=950?<Menu size={18}/>:<PanelLeft size={18}/>}</button><i/><button onClick={()=>visit('home')}>Workspace</button><ChevronRight size={14}/><b>{title}</b>{view==='brand'&&<><ChevronRight size={14}/><b>{kits.data.brand?.name||'Maison Ora'}</b></>}<span className="spacer"/><button className="ssearch" onClick={()=>S('Search studio')}><Search size={16}/><span>Search studio</span><small>Ctrl K</small></button><button className="iconbtn" aria-label="Notifications" onClick={()=>visit('planner')}><Bell size={19}/></button>{windows}</div>
 const toggle=(id:string)=>fav(stars.includes(id)?stars.filter(v=>v!==id):[...stars,id])
 const actions=<div className="sx"><h1>{title}</h1><div className="spacer"/><button className="sb" onClick={()=>file.current?.click()}><Upload size={17}/> Import</button><button className="sb dark" onClick={()=>go('create')}><Plus size={17}/>New design</button></div>
 const filtered=projects.filter(v=>(!favoritesOnly||stars.includes(v.id))&&v.name.toLowerCase().includes(query.toLowerCase()))
 const search=<input autoFocus type="search" placeholder="Search projects and templates" style={{width:'100%',margin:'18px 0'}} value={query} onChange={e=>Q(e.target.value)}/>
 const cards=<div className="s-cards">{filtered.map(v=><div key={v.id}><button onClick={()=>show(v.id)}><div>{docs[v.id]?<Preview p={docs[v.id].pages[0]} format={docs[v.id].format} lang={docs[v.id].locale}/>:<FolderClosed/>}</div><b>{v.name}</b></button><div className="sx" style={{padding:'8px 12px'}}><small>{new Date(v.updated).toLocaleDateString()}</small><i className="spacer"/><button aria-label="Favourite" onClick={()=>toggle(v.id)}><Bookmark size={18} fill={stars.includes(v.id)?'currentColor':'none'}/></button><button aria-label="Move to trash" onClick={()=>bin([...trash,v.id])}><Trash2 size={17}/></button></div></div>)}</div>
 const common={...x,projects,username,importFile:()=>file.current?.click()}
 return <div className={'ss s-shell '+(drawer?'s-drawer ':'')+(collapsed?'s-collapse':'')}>
 {drawer&&<button className="s-backdrop" aria-label="Close sidebar" onClick={()=>D(false)}/>}
 {sidebar}<div style={{minWidth:0}}>{header}<div className={'ss-body ss-'+view}>
 <input type="file" hidden ref={file} accept=".json,.jpg,.jpeg,.png,.webp" onChange={e=>{if(e.target.files?.[0])x.importFile(e.target.files[0]);e.target.value=''}}/>
 {view==='home'&&<Home {...common}/>}
 {view==='templates'&&<Templates {...common}/>}
 {view==='create'&&<Create go={go} open={open}/>}
 {view==='planner'&&<Agenda schedule={x.schedule} open={show} projects={projects} workspace={workspace}/>}
 {view==='brand'&&<BrandView {...x} advanced={()=>x.advanced('Brand')}/>}
 {view==='media'&&<Media {...x}/>}
 {['quick','info','packs'].includes(view)&&<Guided mode={view as 'quick'|'info'|'packs'} onMode={go} open={open} pro={pro} plan={x.account} media={x.media} templates={()=>go('templates')} workspace={workspace} brand={kits.data.brand}/>}
 {view==='projects'&&<>{actions}<div className="s-tabs">{['All projects','Favourites'].map((a,i)=><button key={a} className={!!i===favoritesOnly?'sel':''} onClick={()=>only(!!i)}>{a}</button>)}</div>{search}{cards}{!filtered.length&&<p>Nothing here yet. Open a template or import an editable project.</p>}</>}

{view==='trash'&&<><h1>Trash</h1><p style={{margin:'24px 0'}}>Projects hidden from your library stay on this device until you restore them.</p>{list.filter(v=>trash.includes(v.id)).map(v=><div className="srow" key={v.id}><b>{v.name}</b><span className="spacer"/><button className="sb" onClick={()=>bin(trash.filter(id=>id!==v.id))}>Restore</button></div>)}{!trash.length&&<small>Trash is empty</small>}</>}
{view==='settings'&&<><h1>Settings</h1><div className="srow"><h2>Account</h2><span className="spacer"/><button className="sb" onClick={x.account}>Manage account</button></div><div className="srow">Display name <div className="spacer"/><input aria-label="Display name" value={username} onChange={e=>U(e.target.value)} maxLength={28}/></div><div className="srow">Workspace name <div className="spacer"/><input value={team} onChange={e=>W(e.target.value)} maxLength={26} aria-label="Workspace name"/></div><div className="srow">Brand identity <div className="spacer"/><button className="sb" onClick={()=>go('brand')}>Brand kits</button></div>
<h2 style={{marginTop:34}}>Plans & access</h2><div className="s-cards">{['Free','Starter','Pro'].map((name,i)=><div key={name} style={{padding:20}}><h2>{name}</h2><p style={{margin:'18px 0',lineHeight:1.6}}>{['Core templates, local images and single-page exports.','Industry collections and additional layouts. Included in Pro during testing.','Full library, longer carousels, motion and automatic publishing tools.'][i]}</p><button className="sb small" onClick={i===2?x.account:()=>go(i?'packs':'templates')}>{i===2?'Manage access':'Browse designs'}<ArrowRight size={16}/></button></div>)}</div></>}
{view==='help'&&<><h1>Help & support</h1><h2 style={{margin:'32px 0 12px'}}>Start with your content</h2><p>Paste a headline and one idea per line. Choose a style, check your pages and then open the editor.</p><button className="sb dark" style={{margin:'20px 0'}} onClick={()=>go('quick')}>Quick create</button>{['Search studio · Ctrl K','Save project · Ctrl S','Undo · Ctrl Z','Redo · Ctrl Shift Z','Edit text · Double-click the text on the canvas','Export · Open a design and choose Export','Online images · Review the source and credit before publishing','Scheduling · Keep the app open for automatic posting'].map(t=><div className="srow" key={t}>{t}</div>)}</>}
</div></div>
{dialog&&<Dialog title={dialog} close={()=>S('')}>{dialog==='Workspace'?<><p>Rename this workspace on your device.</p><input aria-label="Workspace name" value={team} onChange={e=>W(e.target.value)} maxLength={26}/><button className="sb dark" onClick={()=>S('')}>Done</button></>:<>{search}{filtered.map(v=><div className="srow" key={v.id}><button onClick={()=>show(v.id)}>{v.name}</button><span className="spacer"/><button aria-label="Favourite" onClick={()=>toggle(v.id)}><Bookmark size={17} fill={stars.includes(v.id)?'currentColor':'none'}/></button></div>)}{gallery.filter(g=>g[1].toLowerCase().includes(query.toLowerCase())).map(g=><div className="srow" key={g[0]}><button onClick={()=>show(g[0])}>{g[1]}</button><span className="spacer"/><small>Template</small></div>)}</>}</Dialog>}
</div>
}
