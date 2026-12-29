import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { ArrowLeft, ArrowRight, Check, Images, Move, Pause, Play, Plus, Trash2 } from 'lucide-react'
import { usePolicy } from '../../../app/Policy'
import { getSceneAccess } from '../../animation/motionAccess'
import { formatInfo, id, type Page, type Project } from '../../projects/model'
import { photo } from '../../rendering/render'
import { compose } from '../../rendering/scene'
import { renderer } from '../motion'
import { photoSamples, reorder, reposition, storyPage, type Options, type PhotoShot } from './photoStory.ts'
import './photoStory.css'

type Props={
  p:Project
  brand?:Page['brand']
  room:number
  seconds:number
  insert:(pages:Page[])=>boolean
  notify:(message:string)=>void
}
const limit=16<<20
const bytes=(value:unknown)=>new Blob([JSON.stringify(value)]).size
const access='video.photo_story'

async function prepare(file:Blob,name:string,max:number,sample?:typeof photoSamples[number],fr=false):Promise<PhotoShot>{
  const src=await photo(file,'layer',max)
  const image=new Image()
  const thumb=document.createElement('canvas')
  try{
    image.src=src
    await image.decode()
    const ratio=image.width/image.height
    thumb.width=Math.max(1,Math.round(144*Math.min(1,ratio)))
    thumb.height=Math.max(1,Math.round(144*Math.min(1,1/ratio)))
    thumb.getContext('2d')!.drawImage(image,0,0,thumb.width,thumb.height)
    return {
      id:id(),src,thumb:thumb.toDataURL('image/jpeg',.82),ratio,name,
      x:sample?.[0]==='hero'?.76:.5,y:sample?.[0]==='hero'?.07:.5,fit:false,
      caption:sample?sample[fr?2:1]:'',sample:sample?.[0],
    }
  }finally{
    thumb.width=0
    image.removeAttribute('src')
  }
}

function framed(shot:PhotoShot,index:number,options:Options,p:Project,brand:Page['brand']){
  const page=storyPage(shot,index,options,p.locale,brand)
  const title=page.layers?.find(l=>l.field==='title')
  if(title){
    // Keep the title in the visible area, including the closest zoom.
    const scale=Math.max(1,...page.timing!.keys.map(k=>k.scale/100))
    const safety=.5-.44/scale
    const locales=page.en.title===page.fr.title?[p.locale]:['fr','en'] as const
    for(;;){
      const sizes=locales.map(lang=>{
        const scene=compose(page,p.format,lang)
        const line=scene.items.find(item=>item.l.field==='title')!
        return {w:line.w/scene.w,h:line.h/scene.h}
      })
      if(!title.w&&sizes.some(s=>s.w>1-2*safety)){
        title.w=1-2*safety
        title.x=safety
        continue
      }
      const height=Math.max(...sizes.map(s=>s.h))
      if(height<=.205||title.size!<=12){
        title.y=1-safety-height
        break
      }
      title.size=Math.max(12,title.size!-5)
    }
  }
  return page
}

export function PhotoStory({p,room,seconds,brand,insert,notify}:Props){
  const fr=p.locale==='fr'
  const t=(a:string,b:string)=>fr?b:a
  const rights=usePolicy()
  const [shots,setShots]=useState<PhotoShot[]>([])
  const [selected,select]=useState(0)
  const [options,configure]=useState<Options>(()=>({
    duration:seconds<4?2:4,camera:rights.enabled('motion.keyframe')&&rights.enabled('motion.scene.zoom')?'gentle':'still',
    blend:rights.enabled('video.dissolve'),
  }))
  const [playing,play]=useState(false)
  const [busy,progress]=useState('')
  const [problem,warn]=useState('')
  const input=useRef<HTMLInputElement>(null)
  const frame=useRef<HTMLCanvasElement>(null)
  const drag=useRef<{x:number;y:number;shot:PhotoShot}|undefined>(undefined)
  const selectedThumb=useRef<HTMLButtonElement>(null)
  const life=useRef(true)
  const queue=useRef(Promise.resolve())
  const engine=useMemo(()=>renderer(),[])
  const [w,h]=formatInfo(p.format)
  const duration=options.duration*shots.length
  const overflow=duration>seconds+.0001
  const shot=shots[selected]
  // A drag updates one photo. Avoid measuring every other caption on
  // each pointer move, and let removed shots be garbage collected.
  const build=useMemo(()=>{
    const cache=new WeakMap<PhotoShot,{index:number;page:Page}>()
    return (item:PhotoShot,index:number)=>{
      const saved=cache.get(item)
      if(saved?.index===index)return saved.page
      const page=framed(item,index,options,p,brand)
      cache.set(item,{index,page})
      return page
    }
  },[p,brand,options])
  const pages=useMemo(()=>shots.map(build),[shots,build])
  const preview=useMemo(()=>({...p,pages,captions:undefined,captionsFr:undefined}),[p,pages])
  const count=shots.length
  const allowed=Math.min(room,Math.floor((seconds+.0001)/2))
  const canEdit=rights.can('projects.write')&&rights.can('assets.read')
  const maxFile=Math.min(2400,Math.max(1280,Math.ceil(Math.max(w,h)*1.16)))
  const budgetMessage=t('These photos would exceed the 16 MiB project limit. Choose fewer or smaller images.',
    'Ces photos dépassent la limite de 16 Mio du projet. Choisissez moins de photos ou des fichiers plus petits.')
  const noRoom=t('There is no room for another photo in this film. Shorten it or remove a scene.',
    'Il n’y a plus de place pour une photo. Raccourcissez le film ou retirez une scène.')
  const unavailable=t('Unable to preview this photo.','Aperçu de cette photo indisponible.')
  useEffect(()=>{
    life.current=true
    return ()=>{life.current=false;engine.dispose()}
  },[engine])
  useEffect(()=>{
    selectedThumb.current?.scrollIntoView({block:'nearest',inline:'nearest'})
  },[selected,count])
  // Only this small monitor is animated. Every frame uses the editor's own
  // renderer, including the real dissolve, caption layers and photo crop.
  useEffect(()=>{
    if(!frame.current||!shot)return
    let active=true,timeout=0
    const start=performance.now()
    function paint(){
      if(!active||!frame.current)return
      const at=(performance.now()-start)/1000
      if(playing&&at>=duration){play(false);return}
      const index=playing?Math.floor(at/options.duration):selected
      const page=pages[index]
      const time=playing?at-index*options.duration:page.timing?.dissolve??0
      queue.current=queue.current.then(async()=>{
        if(!active||!frame.current)return
        await engine.draw(frame.current,preview,page,time,page.timing!,Math.min(1,670/Math.max(w,h)))
        if(active&&playing)timeout=window.setTimeout(paint,Math.max(0,65-(performance.now()-start-at*1000)))
      }).catch(()=>{
        if(active){play(false);warn(unavailable)}
      })
    }
    paint()
    return ()=>{active=false;clearTimeout(timeout)}
  },[preview,pages,playing,selected,duration,options.duration,shot,engine,w,h,unavailable])

  function edit(patch:Partial<PhotoShot>){
    play(false)
    setShots(old=>old.map((s,i)=>i===selected?{...s,...patch}:s))
  }
  function set(change:Partial<Options>){
    play(false)
    configure(old=>({...old,...change}))
  }
  async function add(files?:File[]){
    if(!canEdit||busy||!rights.requireAccess(access)||!rights.requireAccess(files?'video.import':'video.samples'))return
    const size=files?files.length:Math.min(photoSamples.length,allowed-count)
    if(size<1||size+count>allowed){
      warn(allowed<=count?noRoom:t('You can add up to '+(allowed-count)+' more photos.','Vous pouvez ajouter encore '+(allowed-count)+' photos.'))
      return
    }
    if(size+count>1&&!rights.requireAccess('video.join'))return
    if(!files&&photoSamples.slice(0,size).some(([key])=>!rights.requireAccess('photo.studio-'+key)))return
    const captions=rights.enabled('video.text')&&rights.enabled('layer.textBackground')&&rights.enabled('layer.padding')
    play(false)
    warn('')
    let remaining=limit-bytes(p)-bytes(pages)
    let filename=''
    const ready:PhotoShot[]=[]
    try{
      for(let i=0;i<size;i++){
        if(!life.current)return
        progress(t('Preparing photo ','Préparation de la photo ')+(i+1)+' / '+size)
        const sample=files?undefined:photoSamples[i]
        filename=files?files[i].name:sample![fr?2:1]
        const source=files?files[i]:await (async()=>{
          const response=await fetch('/studio/'+sample![0]+'.jpg')
          if(!response.ok)throw Error()
          return response.blob()
        })()
        const item=await prepare(source,filename,maxFile,sample,fr)
        if(!life.current)return
        if(!captions)item.caption=''
        remaining-=bytes(storyPage(item,count+i,options,p.locale,brand))
        if(remaining<0){warn(budgetMessage);return}
        ready.push(item)
      }
      if(!life.current)return
      const n=size+count
      if(n*options.duration>seconds+.0001)set({duration:n*4<=seconds?4:2})
      setShots(old=>[...old,...ready])
      select(count)
    }catch{
      if(life.current)warn(filename+' · '+t('Choose a valid JPEG, PNG or WebP up to 20 MB.','Choisissez un fichier JPEG, PNG ou WebP valide de 20 Mo maximum.'))
    }finally{if(life.current)progress('')}
  }
  function move(delta:number){
    if(!rights.requireAccess('video.reorder'))return
    play(false)
    setShots(reorder(shots,selected,delta))
    select(selected+delta)
  }
  function remove(){
    play(false)
    warn('')
    setShots(old=>old.filter((_,i)=>i!==selected))
    select(Math.max(0,Math.min(selected,count-2)))
  }
  function save(){
    play(false)
    if(!canEdit||!count||busy||overflow||count>room)return
    const keys=new Set([access,'video.new'])
    if(count>1)keys.add('video.join')
    for(const [index,page] of pages.entries()){
      for(const key of getSceneAccess(page.timing))keys.add(key)
      const s=shots[index]
      keys.add(s.sample?'photo.studio-'+s.sample:'video.import')
      if(s.sample)keys.add('video.samples')
      if(s.fit)keys.add('layer.photoFit')
      if(s.x!==.5&&!s.fit)keys.add('layer.cropX')
      if(s.y!==.5&&!s.fit)keys.add('layer.cropY')
      if(s.caption.trim())for(const key of ['video.text','layer.padding','layer.textBackground'])keys.add(key)
    }
    if(!Array.from(keys).every(k=>rights.requireAccess(k)))return
    if(bytes({...p,pages:[...p.pages,...pages]})>limit){warn(budgetMessage);return}
    if(insert(pages))notify(t('Photos added as editable scenes.','Photos ajoutées comme scènes modifiables.'))
  }

  function startDrag(event:PointerEvent<HTMLCanvasElement>){
    if(!shot||shot.fit||playing||busy||event.button!==0)return
    if(!rights.requireAccess(shot.ratio>w/h?'layer.cropX':'layer.cropY'))return
    drag.current={x:event.clientX,y:event.clientY,shot}
    event.currentTarget.setPointerCapture(event.pointerId)
  }
  const choose=t('Choose photos','Choisir des photos')
  const canAdd=allowed>count
  const pick=<button type="button" className={'pe-btn '+(count?'outline':'black')} data-access="video.import"
    disabled={!!busy||!canAdd||!canEdit} onClick={()=>{if(rights.requireAccess('video.import'))input.current?.click()}}>
    {count?<Plus/>:<Images/>}{count?t('Add photos','Ajouter des photos'):choose}</button>
  return <div className="ps-story" aria-busy={!!busy}>
    <input type="file" ref={input} hidden multiple aria-label={choose} accept="image/jpeg,image/png,image/webp"
      onChange={event=>{
        const files=Array.from(event.currentTarget.files??[])
        event.currentTarget.value=''
        if(files.length)void add(files)
      }}/>
    {!count?<div className="ps-get-started">
      <div className="ps-examples" aria-hidden>{photoSamples.map(([key])=><img key={key} src={'/studio/'+key+'.jpg'} alt=""/>)}</div>
      <h3>{t('Turn photos into a film','Créez un film à partir de photos')}</h3>
      <p>{t('Choose one or more photos. Adjust the framing, add captions and set the pace.',
        'Choisissez vos photos, ajustez le cadrage, ajoutez des légendes et donnez le rythme.')}</p>
      <div className="ps-buttons">{pick}
        <button className="pe-btn outline" type="button" data-access="video.samples" disabled={!!busy||!canAdd||!canEdit} onClick={()=>void add()}>
          {t('Try sample photos','Essayer les photos proposées')}</button>
      </div>
      <small>{t('JPEG, PNG or WebP · Up to 20 MB each','JPEG, PNG ou WebP · 20 Mo par photo')}</small>
    </div>:<>
      <div className="ps-main">
        <div className="ps-screen">
          <canvas ref={frame} width={Math.round(w*670/Math.max(w,h))} height={Math.round(h*670/Math.max(w,h))}
            data-drag={!playing&&!shot.fit} aria-label={t('Photo preview','Aperçu photo')}
            tabIndex={shot.fit||playing?-1:0}
            onPointerDown={startDrag}
            onLostPointerCapture={()=>{drag.current=undefined}}
            onPointerMove={event=>{
              const d=drag.current
              if(!d||!event.currentTarget.hasPointerCapture(event.pointerId))return
              const box=event.currentTarget.getBoundingClientRect()
              edit(reposition(d.shot,w/h,(event.clientX-d.x)/box.width,(event.clientY-d.y)/box.height))
            }}
            onKeyDown={e=>{
              const dx=e.key==='ArrowLeft'?-.04:e.key==='ArrowRight'?.04:0
              const dy=e.key==='ArrowUp'?-.04:e.key==='ArrowDown'?.04:0
              if(shot.fit||playing||(!dx&&!dy))return
              e.preventDefault()
              e.stopPropagation()
              if(rights.requireAccess(dx?'layer.cropX':'layer.cropY'))edit(reposition(shot,w/h,dx,dy))
            }}/>
        </div>
        <div className="ps-fields">
          <div className="ps-line">
            <strong>{'Photo '+(selected+1)+' / '+count}</strong>
            <div className="ps-controls">
              {([-1,1] as const).map(d=>{
                const label=d<0?t('Move photo earlier','Avancer la photo'):t('Move photo later','Reculer la photo')
                return <button key={d} type="button" title={label} aria-label={label} data-access="video.reorder"
                  disabled={!!busy||!shots[selected+d]} onClick={()=>move(d)}>
                  {d===-1?<ArrowLeft/>:<ArrowRight/>}</button>
              })}
              <button type="button" disabled={!!busy} aria-label={t('Remove photo','Retirer la photo')} title={t('Remove photo','Retirer la photo')} onClick={remove}><Trash2/></button>
            </div>
          </div>
          <label>{t('Caption','Légende')}
            <input type="text" value={shot.caption} data-access="video.text" disabled={!!busy}
              maxLength={64} placeholder={t('Optional','Facultative')}
              onChange={e=>{if(rights.requireAccess('video.text'))edit({caption:e.currentTarget.value})}}/>
          </label>
          <label className="ps-toggle">
            <input type="checkbox" checked={shot.fit} disabled={!!busy} data-access="layer.photoFit"
              onChange={e=>{if(rights.requireAccess('layer.photoFit'))edit({fit:e.currentTarget.checked})}}/>
            {t('Keep the whole photo in view','Afficher la photo entière')}
          </label>
          <small><Move/>{shot.fit?t('The camera stays still for this photo.','Le cadrage restera fixe pour cette photo.'):
            t('Drag the photo to adjust the crop.','Faites glisser la photo pour recadrer.')}</small>
          <div className="ps-settings">
            <label>{t('Photo duration','Durée par photo')}
              <select aria-label={t('Photo duration','Durée par photo')} value={options.duration}
                data-access="video.length" disabled={!!busy}
                onChange={e=>{if(rights.requireAccess('video.length'))set({duration:+e.currentTarget.value})}}>
                {[2,4,6].map(n=><option key={n} value={n} disabled={n*count>seconds+.0001}>{n} s</option>)}
              </select>
            </label>
            <label>{t('Camera movement','Mouvement')}
              <select aria-label={t('Camera movement','Mouvement')} value={options.camera} disabled={!!busy}
                onChange={e=>{
                  const camera=e.currentTarget.value as Options['camera']
                  if(camera==='still'||rights.requireAccess('motion.scene.zoom')&&rights.requireAccess('motion.keyframe'))set({camera})
                }}>
                <option value="gentle" data-access="motion.scene.zoom">{t('Slow zoom','Zoom lent')}</option>
                <option value="punch" data-access="motion.scene.zoom">{t('Bold zoom','Zoom marqué')}</option>
                <option value="still">{t('Still','Fixe')}</option>
              </select>
            </label>
          </div>
          {count>1&&<label className="ps-toggle">
            <input type="checkbox" checked={options.blend} data-access="video.dissolve" disabled={!!busy}
              onChange={e=>{if(!e.currentTarget.checked||rights.requireAccess('video.dissolve'))set({blend:e.currentTarget.checked})}}/>
            {t('Fade between photos','Fondu entre les photos')}
          </label>}
        </div>
      </div>
      <div className="ps-line">
        <div className="ps-strip" role="group" aria-label={t('Photo order','Ordre des photos')}>
          {shots.map((s,i)=><button type="button" key={s.id} ref={i===selected?selectedThumb:undefined}
            aria-label={'Photo '+(i+1)+' · '+s.name} title={s.name} disabled={!!busy}
            aria-pressed={i===selected} onClick={()=>{play(false);select(i)}}>
            <img src={s.thumb} alt=""/><span>{i+1}</span>
          </button>)}
        </div>
        {canAdd&&pick}
      </div>
    </>}
    {busy&&<small role="status">{busy}</small>}
    {(problem||allowed<1||overflow)&&<p role="alert">{problem||noRoom}</p>}
    {!!count&&<div className="ps-footer">
      <button type="button" className="pe-btn outline" disabled={!!busy} onClick={()=>play(!playing)}>
        {playing?<Pause/>:<Play/>}{playing?t('Stop preview','Arrêter'):t('Preview','Aperçu')} · {duration} s</button>
      <button type="button" className="pe-btn black" disabled={!!busy||overflow||count>room||!canEdit} data-access={access} onClick={save}>
        <Check/>{t('Create movie','Créer le film')}</button>
    </div>}
  </div>
}
