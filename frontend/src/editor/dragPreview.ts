import { beginPreview } from './gestureSave'
import type { Layer } from '../layers'
import { stack } from '../layers'
import type { Format, Locale, Page } from '../model'
import { formatInfo } from '../model'
import { load, paint } from '../render'
import { compose, drawScene, type Scene } from '../scene'
import { grips } from '../geometry'
import { layerGroup } from '../layerGroupGeometry'

// A gesture has one display-sized back buffer. Keep the source pixels and
// document history untouched until release. Never queue up decodes on fast input.
export function dragPreview(
  surface: HTMLDivElement, canvas: HTMLCanvasElement, page: Page, format: Format,
  lang: Locale, initial: Scene, selected: string, folder: string | undefined,
  scale: number, onError: () => void,
) {
  const [w,h] = formatInfo(format)
  const ratio = Math.min(1, initial.w * scale * (window.devicePixelRatio || 1) / w, Math.sqrt(1_600_000 / (w*h)))
  const buffer = document.createElement('canvas')
  // A topmost vector has no influence on image treatment or text flow.
  // Reuse the buffer beneath it. Nested groups, text and lower layers always
  // go through the full compositor so masks and stacking remain exact.
  const top = initial.items.at(-1)?.l
  const vector = !folder && top?.id===selected && !top.field && ['box','line','ellipse'].includes(top.kind)
  let baseReady = false
  const originalBounds = new Map(initial.items.map(item=>[item.l.id,item]))
  const nodes = new Map(Array.from(surface.querySelectorAll<HTMLElement>('.hit[data-layer]'), el => [el.dataset.layer,el]))
  const handles = surface.querySelector<HTMLElement>('.grip-frame')
  const anchors = Array.from(surface.querySelectorAll<HTMLElement>('.resize-anchor'))
  const original = new Map<HTMLElement,string>()
  let latest = stack(page), scheduled = 0, drawing = false, closed = false, failed = false

  function position(node:HTMLElement, rect:{x:number;y:number;w:number;h:number}) {
    if (!original.has(node)) original.set(node, node.style.cssText)
    Object.assign(node.style, {left:rect.x+'px',top:rect.y+'px',width:rect.w+'px',height:rect.h+'px'})
  }

  function overlay(scene:Scene) {
    for (const item of scene.items) {
      const node = nodes.get(item.l.id)
      const old = originalBounds.get(item.l.id)
      if (node && (original.has(node) || old?.x!==item.x || old.y!==item.y || old.w!==item.w || old.h!==item.h))
        position(node,item)
    }
    const active = scene.items.find(it=>it.l.id===selected)
    if (!active || !handles) return
    const rect = (folder && layerGroup(scene,active.l,folder)) || active
    position(handles,rect)
    for (const node of anchors) {
      const grip = grips.find(g=>g[0]===node.dataset.grip)
      if (!grip) continue
      if (!original.has(node)) original.set(node,node.style.cssText)
      const [,sx,sy] = grip
      node.style.left = (rect.w / 2 + sx * Math.max(17/scale,rect.w/2))+'px'
      node.style.top = (rect.h / 2 + sy * Math.max(17/scale,rect.h/2))+'px'
    }
  }

  function request() {
    if (!scheduled && !drawing && !closed && !failed) scheduled = requestAnimationFrame(draw)
  }
  async function draw() {
    scheduled = 0
    drawing = true
    const layers = latest
    const sample = { ...page, layers }
    try {
      // The buffer already contains all stationary text and artwork.
      // Lay out just the independent top shape while its geometry changes.
      const scene = compose(vector ? {...sample,layers:layers.slice(-1)} : sample,format,lang)
      if (vector) {
        if (!baseReady) {
          await paint(buffer,page,format,lang,ratio,0,selected,false,undefined,initial)
          baseReady = true
        }
      } else {
        await paint(buffer,sample,format,lang,ratio,0,'',false,undefined,scene)
      }
      if (closed) return
      // Swap pixels and hit frames in the same turn. Text reflow, rotated
      // outlines, photo crops and paint order follow the real scene renderer.
      canvas.width = buffer.width
      if (canvas.height !== buffer.height) canvas.height = buffer.height
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(buffer, 0, 0)
      if (vector) {
        ctx.save()
        ctx.scale(canvas.width/scene.w,canvas.height/scene.h)
        await drawScene(ctx,scene,sample,null,load,'')
        ctx.restore()
      }
      if (!closed) overlay(scene)
    } catch {
      failed = true
      if (!closed) onError()
    } finally {
      drawing = false
      if (closed) buffer.width = 0
      else if (layers !== latest) request()
    }
  }
  const endPreview = beginPreview()
  return {
    update(layers:Layer[]) {
      latest = layers
      request()
    },
    close() {
      closed = true
      endPreview()
      cancelAnimationFrame(scheduled)
      if (!drawing) buffer.width = 0
      for (const [el,css] of original) el.style.cssText = css
      return latest === stack(page) ? undefined : latest
    },
  }
}
