import { useEffect, useMemo, useRef, useState } from 'react'
import { BookOpen, CircleGauge, Microscope, Pause, Pizza, Play, Store } from 'lucide-react'
import { usePolicy } from '../../../app/Policy'
import { formatInfo, type Page, type Project } from '../../projects/model'
import { compose } from '../../rendering/scene'
import { paint } from '../../rendering/render'
import { example, lessonPage, phases, phaseNames, topics, words, type Topic, type Words } from './lessonPlan'
import type { Lesson } from './lesson'
import './lessonMaker.css'

type Props={p:Project;current:Page;room:number;seconds:number;originals:Page[];apply:(pages:Page[])=>boolean}
const icons={fractions:Pizza,pendulum:CircleGauge,market:Store,tissue:Microscope}
const range={fractions:[1,10],pendulum:[20,180],market:[1,9],tissue:[3,8]}

// Measure in the project's real typefaces, including the alternative
// language. Commit actual editable font sizes, never a flattened text image.
function fitText(page:Page,format:Project['format']){
  const room={label:.049,title:.145,body:.171,footer:.03}
  for(let pass=0;pass<12;pass++){
    let resized=false
    for(const lang of ['en','fr'] as const){
      const scene=compose(page,format,lang)
      for(const item of scene.items){
        const layer=page.layers?.find(l=>l.id===item.l.id)
        if(!layer?.field||!layer.size)continue
        const height=room[layer.field]*scene.h
        if(item.h<=height||layer.size<=17)continue
        layer.size=Math.max(17,Math.floor(layer.size*Math.max(.85,height/item.h)))
        resized=true
      }
    }
    if(!resized)break
  }
  return page
}

export function LessonMaker({p,current,room,seconds,originals,apply}:Props){
  const rights=usePolicy()
  const lang=p.locale,fr=lang==='fr'
  const t=(en:string,f:string)=>fr?f:en
  const editing=!!originals.length
  const [lesson,set]=useState<Lesson>(()=>editing?current.timing!.lesson!:example('fractions'))
  const {topic,step,total,value}=lesson
  const [overrides,write]=useState<Record<string,Partial<Words>>>({})
  const [single,one]=useState(editing?originals.length===1:room<3||seconds<18||!rights.enabled('video.join'))
  const [playing,play]=useState(()=>!matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [problem,error]=useState(false)
  const ref=useRef<HTMLCanvasElement>(null)
  const available=editing||room>=(single?1:3)&&seconds>=(single?6:18)
  const get=(part:Lesson['step'])=>{
    const src=originals.find(g=>g.timing?.lesson?.step===part)
    const input={...lesson,step:part}
    const base=words(input,lang), patch=overrides[topic+part]
    if(src){
      const before=words(src.timing!.lesson!,lang)
      for(const key of ['title','body'] as const)if(src[lang][key]!==before[key])base[key]=src[lang][key]
    }
    const next=lessonPage(input,lang,{...base,...patch},current.brand,6,src)
    // A revisited lesson can contain hand-positioned text or other artwork.
    if(!src)return fitText(next,p.format)
    return next
  }
  const page=useMemo(()=>get(step),[lesson,overrides,lang,current,p.format])
  const copy=page[lang]
  function change(update:Partial<Words>){
    if(rights.requireAccess('video.text'))write({...overrides,[topic+step]:{...overrides[topic+step],...update}})
  }
  const from=current[lang]
  const reuse=!editing&&(from.title||from.body)
  const clock=useRef(0)
  useEffect(()=>{clock.current=playing?0:page.duration*.82},[topic,step])
  useEffect(()=>{
    const [w,h]=formatInfo(p.format)
    let live=true,timer=0,frame=0
    const canvas=document.createElement('canvas')
    const start=performance.now()-clock.current*1000
    async function redraw(){
      if(!live||!ref.current)return
      const time=playing?((performance.now()-start)/1000)%page.duration:clock.current
      clock.current=time
      try{
        await paint(canvas,page,p.format,lang,Math.min(1,890/w,750/h),0,'',false,undefined,undefined,undefined,0,time)
        if(!live||!ref.current)return
        const out=ref.current
        if(out.width!==canvas.width||out.height!==canvas.height){out.width=canvas.width;out.height=canvas.height}
        out.getContext('2d')!.drawImage(canvas,0,0)
        error(false)
        if(playing)timer=window.setTimeout(()=>{frame=requestAnimationFrame(redraw)},48)
      }catch{if(live)error(true)}
    }
    void redraw()
    return ()=>{live=false;clearTimeout(timer);cancelAnimationFrame(frame)}
  },[page,playing,p.format,lang])
  const label={fractions:t('Marked slices','Parts choisies'),pendulum:t('String length (cm)','Longueur du fil (cm)'),
    market:t('Price','Prix'),tissue:t('Cells','Cellules')}[topic]
  const slider=(name:string,n:number,min:number,max:number,update:(x:number)=>void)=>
    <label className="lm-slider"><span>{name}<b>{n}</b></span>
      <input aria-label={name} type="range" min={min} max={max} value={n} onChange={e=>update(+e.target.value)}/></label>
  return <div className="lm-maker">
    {!editing&&<div className="lm-topics">{(Object.keys(topics) as Topic[]).map(k=>{
      const Icon=icons[k]
      const key='video.lesson.'+k
      return <button key={k} data-access={key} aria-pressed={topic===k}
        onClick={()=>{if(k!==topic&&rights.requireAccess(key))set(example(k,step))}}><Icon/>{topics[k][lang]}</button>
    })}</div>}
    <div className="lm-body">
      <div className="lm-preview">
        <canvas ref={ref} aria-label={topics[topic][lang]}/>
        <button type="button" onClick={()=>play(!playing)}>{playing?<Pause/>:<Play/>}
          {playing?t('Pause preview','Mettre en pause'):t('Play preview','Lire l’aperçu')}</button>
        {problem&&<small role="alert">{t('Cannot draw this preview.','Aperçu indisponible.')}</small>}
      </div>
      <div className="lm-inputs">
        {topic==='fractions'&&slider(t('Equal slices','Parts égales'),total,2,10,n=>set({...lesson,total:n,value:Math.min(value,n)}))}
        {slider(label,value,range[topic][0],topic==='fractions'?total:range[topic][1],n=>set({...lesson,value:n}))}
        {(!editing||!single)&&<div className="lm-steps">{phases.map(k=>
          <button key={k} aria-pressed={step===k} onClick={()=>set({...lesson,step:k})}>{phaseNames[k][+fr]}</button>)}</div>}
        <label>{t('Heading','Titre')}<input type="text" value={copy.title} onChange={e=>change({title:e.target.value})}/></label>
        <label>{t('Lesson text','Texte de la leçon')}<textarea rows={3} value={copy.body} onChange={e=>change({body:e.target.value})}/></label>
        {reuse&&<button onClick={()=>change({title:from.title,body:from.body})}><BookOpen/>{t('Use current text','Reprendre le texte actuel')}</button>}
        {!editing&&<label className="lm-choice"><input type="checkbox" checked={single} onChange={e=>one(e.target.checked)}/>
          {t('This scene only','Cette scène uniquement')}</label>}
      </div>
    </div>
    <div className="lm-bottom">
      <span>{!available?t('Make space on the timeline first.','Libérez de la place sur la piste.'):
       editing?(single?t('Editing one scene','Modification d’une scène'):t('Editing three scenes','Modification de trois scènes')):
       single?t('1 scene · 6 seconds','1 scène · 6 secondes'):t('3 editable scenes · 18 seconds','3 scènes modifiables · 18 secondes')}</span>
      <button className="lm-apply" disabled={!available||problem} data-access={'video.lesson.'+topic}
        onClick={()=>apply(single?[page]:phases.map(get))}>{editing?t('Apply changes','Appliquer'):t('Add lesson','Ajouter la leçon')}</button>
    </div>
  </div>
}
