import { features } from '../../app/release'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ArrowRight, ArrowUpRight, ArrowUp, ChevronDown, CircleCheck, Copy, Globe, Menu,
  Monitor, MousePointer2, Play, Smartphone, AlignLeft, X, Expand, Check, Layers,
  PenLine, Clapperboard, Aperture, Palette, Plus,
} from 'lucide-react'
import { Dialog, Mark, Network } from '../../ui/UI'
import { carousels, slideCover, type CarouselKey } from '../creative/collections'
import { PlanList } from '../plans/PlanList'
import type { Status } from '../plans/Billing'
import design from './showcase/design.jpg'
import write from './showcase/write.jpg'
import video from './showcase/video.jpg'
import coral from './showcase/coral-1.jpg'
import coralAlt from './showcase/coral-2.jpg'
import violet from './showcase/violet-1.jpg'
import violetAlt from './showcase/violet-2.jpg'
import './landing.css'

const links = [
  ['product','Product'], ['templates','Templates'], ['brand-kits','Brand kits'],
  ['pricing','Pricing'], ['resources','Resources'],
].filter(([key])=>(key!=='pricing'||features.plans)&&(key!=='templates'||features.packs))

const stages = [
  {name:'Design', icon:Layers, src:design, alt:'Design editor with a five-page carousel and the headline selected',
    copy:'Move a headline, swap the photo or rearrange entire pages. Every layer stays editable.'},
  {name:'Write', icon:PenLine, src:write, alt:'Write workspace showing a story in progress and its typography controls',
    copy:'Draft the story first. Organise paragraphs, headings and images before you lay out the pages.'},
  ...(features.video ? [{name:'Video', icon:Clapperboard, src:video, alt:'Video editor with a hand drawing a scene and an audio timeline',
    copy:'Turn a page into a scene. Time the animation, then mix voiceover, music and sound effects on separate tracks.'}] : []),
]

function Product(){
  const [index,select]=useState(0)
  const [large,expand]=useState(false)
  const stage=stages[index]
  return <section id="site-product" className="launch-bound site-section site-product" aria-label="Product" tabIndex={-1}>
    <div>
      <div className="slabel">Product</div>
      <h2>Inside Verso</h2>
      <div className="site-modes" role="group" aria-label="Workspace previews">
        {stages.map(({icon:Icon,name},i)=><button key={name} aria-pressed={index===i} onClick={()=>select(i)}>
          <Icon size={17}/>{name}
        </button>)}
      </div>
      <p aria-live="polite">{stage.copy}</p>
    </div>
    <button className="site-shot" aria-label={'Enlarge '+stage.name+' preview'} onClick={()=>expand(true)}>
      <img loading="lazy" src={stage.src} width="1280" height="800" alt={stage.alt}/>
      <span><Expand size={18}/></span>
    </button>
    {large&&<Dialog title={stage.name+' workspace'} close={()=>expand(false)} width={1320}>
      <img className="site-full" src={stage.src} alt={stage.alt}/>
    </Dialog>}
  </section>
}

const samples: {key:CarouselKey; images:(string|undefined)[]}[]=[
  {key:'coral',images:[coral,coralAlt]},
  {key:'violet',images:[violet,violetAlt]},
  {key:'indigo',images:[slideCover('indigo',0),slideCover('indigo',1)]},
]

const brands=[
  {name:'Juniper',primary:'#143f39',paper:'#e4edd8',accent:'#ebbc68',font:'Coral'},
  {name:'Iris',primary:'#362765',paper:'#ebe5ff',accent:'#ff917f',font:'DM'},
  {name:'Ember',primary:'#823622',paper:'#ffebce',accent:'#f69143',font:'Display'},
]
function BrandDemo(){
  const [picked,choose]=useState(0)
  const {primary,paper,accent,font,name}=brands[picked]
  return <section id="site-brand-kits" className="launch-bound site-section site-brand" aria-label="Brand kits" tabIndex={-1}>
    <div>
      <div className="slabel">Brand kits</div>
      <h2>Try a different look</h2>
      <p>Save a logo, colours and type for each brand. Pick a kit to see how one layout changes.</p>
      <div role="group" aria-label="Try a brand kit" className="site-swatches">
        {brands.map((b,i)=><button key={b.name} aria-pressed={i===picked} onClick={()=>choose(i)}>
          <span style={{background:b.primary}}>{picked===i&&<Check size={17}/>}</span>{b.name}
        </button>)}
      </div>
    </div>
    <div className="site-example" style={{backgroundColor:paper}} aria-live="polite">
      <div style={{backgroundColor:primary,color:paper}}>
        <b><Aperture/>{name} Studio</b>
        <strong style={{fontFamily:font}}>Open<br/>studios</strong>
        <span>Saturday · 10–4</span>
        <svg viewBox="0 0 240 240" fill={accent} aria-hidden="true">
          {Array.from({length:14},(_,i)=><ellipse key={i} cx="120" cy="60" rx="13" ry="58" transform={'rotate('+360*i/14+' 120 120)'}/>)}
        </svg>
      </div>
      <div className="site-chip"><Palette size={16}/> {[primary,paper,accent].map(c=><i key={c} style={{background:c}}/>)}
        <span style={{fontFamily:font}}>Aa</span>
      </div>
    </div>
  </section>
}

const guides=[
  ...(features.packs?[['How do I start with a template?', 'Choose a design above, then sign in or continue as a guest. In the gallery, select Open a copy. Edit the text and pictures in your copy and keep the original for next time.']]:[]),
  ['How do I keep my colours consistent?', 'Open Brand kits and save your colours, type and logo. Choose your kit when starting a design. You can preview the new colours before opening a copy.'],
  ...(features.drive ? [['How do I move work between devices?', 'In Settings, open Account and link Google. If your plan includes Drive, connect it separately, then transfer the project. On the other device, use the same Google account to open the copy.']] : []),
  ['How do I keep an editable backup?', 'In the editor, open Export and choose the project file. Keep it with your original media so you can reopen your work later.'],
]

type Props={section?:string; member:boolean; prices:Status['publicPrices']; preview:boolean}
export function Landing({section='',member,prices,preview}:Props){
  const [menu,toggle]=useState(false)
  const head=useRef<HTMLElement>(null)
  const trigger=useRef<HTMLButtonElement>(null)
  const page=useRef<HTMLDivElement>(null)
  function focusSection(key:string){
    const node=document.getElementById('site-'+key)
    if(node){
      node.focus({preventScroll:true})
      node.scrollIntoView({block:'start'})
    }else page.current?.scrollTo(0,0)
  }
  useLayoutEffect(()=>{toggle(false);focusSection(section)},[section])
  useEffect(()=>{
    if(!menu)return
    const outside=(e:Event)=>{if(!head.current?.contains(e.target as Node))toggle(false)}
    document.addEventListener('pointerdown',outside)
    return ()=>document.removeEventListener('pointerdown',outside)
  },[menu])
  function navigate(key:string){
    toggle(false)
    if(key===section)focusSection(key)
    else location.hash=key?'landing/'+key:'landing'
  }
  function start(key?:CarouselKey){
    if(!member)location.hash=key?'welcome/'+key:'welcome'
    else if(key){
      history.pushState({versoTemplate:key},'','#quick')
      window.dispatchEvent(new HashChangeEvent('hashchange'))
    }else location.hash='home'
  }
  const cta=member?'Open Verso':'Start for free'
  return <div className="ss launch" ref={page} lang="en" onKeyDown={e=>{
    if(e.key==='Escape'&&menu){toggle(false);trigger.current?.focus()}
  }}>
    <header className="site-sticky" ref={head}>
      <div className="launch-bound launch-head">
        <button aria-label="Verso home" onClick={()=>navigate('')}><Mark size={37}/></button>
        <nav id="site-nav" aria-label="Website" className={menu?'expanded':''}>
          {links.map(([key,n])=><button key={key} aria-current={section===key?'location':undefined}
            onClick={()=>navigate(key)}>{n}</button>)}
        </nav>
        <div className="sx">
          {!member&&<button onClick={()=>start()}><b>Sign in</b></button>}
          <button onClick={()=>start()} className="sb dark">{cta} <ArrowUpRight size={17}/></button>
          <button className="landing-menu" ref={trigger} aria-label="Menu" aria-expanded={menu} aria-controls="site-nav"
            onClick={()=>toggle(!menu)}>{menu?<X/>:<Menu/>}</button>
        </div>
      </div>
    </header>
    <main>
      <div className="launch-top">
        <div className="launch-bound launch-hero">
          <div className="launch-copy">
            <div className="slabel">Social media design studio</div>
            <h1>One campaign.<i>Every format.</i></h1>
            <p>Write, design and {features.video?'animate':'prepare'} your posts and carousels in one workspace. Keep every version on brand.</p>
            <div className="sx">
              <button className="sb dark big" onClick={()=>start()}>{cta}<ArrowUpRight size={17}/></button>
              <button className="tour" onClick={()=>navigate(features.packs?'templates':'product')}>{features.packs?'Browse templates':'Explore Verso'} <ArrowRight size={17}/></button>
            </div>
            <div className="launch-os"><Monitor size={16}/> Desktop <span>·</span>
              <Globe size={16}/> Web <span>·</span><Smartphone size={16}/> Mobile</div>
          </div>
            <div className="launch-scene" aria-label="Coral Noir design preview">
              <div className="rear">
                <img src={coralAlt} alt="" />
                {features.video&&<span><Play size={15} fill="white" /> 0:15
                </span>}
              </div>
              <div className="front">
                <img alt="" src={coral}/>
                <div className="text-select">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <span key={i} />
                  ))}
                </div>
                <div className="context-sample">
                  Montserrat <ChevronDown size={14} />
                  <span />B <i>I</i> <u>U</u>
                  <span />
                  <AlignLeft size={16} />
                  <em />
                </div>
                <div className="cursor">
                  <MousePointer2 fill="#235fda" stroke="white" size={23} />
                  <b>Ama</b>
                </div>
              </div>
              <div className="frontside">
                <img alt="" src={violet}/>
                <Copy size={13} style={{ position: 'absolute', right: 10, top: 12 }} />
              </div>
              {features.planner && <div className="scheduled">
                <CircleCheck color="#19845c" size={16} /> Scheduled <span />
                <Network id="instagram" size={19} />
                <Network id="facebook" size={19} />
                <Network id="linkedin" size={19} />
              </div>}
            </div>
          </div>
        </div>
      <Product/>
      {features.packs&&<section className="launch-bound site-section" id="site-templates" aria-label="Templates" tabIndex={-1}>
        <div className="slabel">Templates</div>
        <h2>Made in Verso</h2>
        <div className="site-samples">
          {samples.filter(({key})=>!carousels[key].preview||preview).map(({key,images})=>
            <button key={key} onClick={()=>start(key)} aria-label={'Choose '+carousels[key].name}>
              <span>{images.map(src=><img key={src} alt="" loading="lazy" src={src}/>)}</span>
              <b>{carousels[key].name}</b><small>{carousels[key].pages} pages</small><ArrowUpRight size={17}/>
            </button>)}
        </div>
      </section>}
      <BrandDemo/>
      {features.plans&&<section className="launch-bound site-section" id="site-pricing" aria-label="Pricing" tabIndex={-1}>
        <div className="slabel">Pricing</div>
        <h2>Compare plans</h2>
        {!member&&<p className="site-free">Start on Free. You can upgrade from your account later.</p>}
        <PlanList website={{start:()=>start(),prices,member}}/>
      </section>}
      <section id="site-resources" className="launch-bound site-section" aria-label="Resources" tabIndex={-1}>
        <div><div className="slabel">Resources</div><h2>Getting started</h2></div>
        <div>{guides.map(([question,answer])=><details key={question}>
          <summary>{question}<Plus size={18}/></summary><p>{answer}</p>
        </details>)}</div>
      </section>
    </main>
    <footer className="launch-bound"><Mark/><button onClick={()=>navigate('')}>Back to top <ArrowUp size={16}/></button></footer>
  </div>
}
