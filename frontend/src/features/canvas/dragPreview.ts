import { beginPreview } from './gestureSave'
import { copyPixels, interactionScale, type Damage } from './frameBuffer'
import type { Layer } from '../layers/layers'
import { stack } from '../layers/layers'
import type { Format, Locale, Page } from '../projects/model'
import { formatInfo } from '../projects/model'
import { load, paint } from '../rendering/render'
import { compose, drawScene, type Scene } from '../rendering/scene'
import { grips } from './geometry'
import { layerGroup } from '../layers/layerGroupGeometry'

// Restore just the previous shape from the unmodified underlay. Include
// antialiasing at both edges and clamp to pixel coordinates, even if the
// shape is rotated or extends beyond the document.
function bounds(scene: Scene, canvas: HTMLCanvasElement): Damage {
  const { x, y, w, h, l } = scene.items[0]
  const angle = (l.angle ?? 0) * Math.PI / 180
  const cos = Math.abs(Math.cos(angle)), sin = Math.abs(Math.sin(angle))
  const rx = (w * cos + h * sin) / 2, ry = (h * cos + w * sin) / 2
  const sx = canvas.width / scene.w, sy = canvas.height / scene.h
  const left = Math.max(0, Math.floor((x + w / 2 - rx) * sx) - 2)
  const top = Math.max(0, Math.floor((y + h / 2 - ry) * sy) - 2)
  const right = Math.min(canvas.width, Math.ceil((x + w / 2 + rx) * sx) + 2)
  const bottom = Math.min(canvas.height, Math.ceil((y + h / 2 + ry) * sy) + 2)
  return { x: left, y: top, w: right - left, h: bottom - top }
}

// Use display-sized buffers for a gesture. Keep the source pixels and
// document history untouched until release. Never queue up decodes on fast input.
export function dragPreview(
  surface: HTMLDivElement, canvas: HTMLCanvasElement, page: Page, format: Format,
  lang: Locale, initial: Scene, selected: string, folder: string | undefined,
  scale: number, onError: () => void, resizing = false, multiple = false,
) {
  const [w,h] = formatInfo(format)
  const ratio = interactionScale(w, h, initial.w * scale, window.devicePixelRatio)
  const buffer = document.createElement('canvas')
  const index = initial.items.findIndex(item => item.l.id === selected)
  const item = initial.items[index]
  const layer = item?.l
  // Only independent shapes and photos can bypass text layout. A topmost
  // item needs no foreground. Keep reflowing text and groups on the full path.
  const isolated = !multiple && !layer?.shadow && !initial.items.slice(index).some(it=>it.l.blendMode) && !folder && layer && !layer.field && ['box','line','ellipse','image','element'].includes(layer.kind)
  const split = isolated && index < initial.items.length - 1
    ? { index, foreground: document.createElement('canvas') } : undefined
  function releaseBuffers() {
    buffer.width = 0
    if (split) split.foreground.width = 0
  }
  // Move the hit target and frame together without laying out all the
  // handles on each pointer event. Individual translate precedes rotation,
  // keeping displacement in page axes even on rotated shapes.
  const origin = isolated && !resizing && 'translate' in surface.style ? item : undefined
  // A single oversized photo may exceed the shared cache limit. Pin only
  // this layer's decode while moving it, including through mask resizes.
  let photo: Promise<HTMLImageElement> | undefined
  const loadMoving = (src: string) => photo ??= load(src)
  let baseReady = false
  let previous: Damage | undefined
  const originalBounds = new Map(initial.items.map(item=>[item.l.id,item]))
  const nodes = new Map(Array.from(surface.querySelectorAll<HTMLElement>('.hit[data-layer]'), el => [el.dataset.layer,el]))
  const handles = surface.querySelector<HTMLElement>('.grip-frame')
  const anchors = Array.from(surface.querySelectorAll<HTMLElement>('.resize-anchor'))
  const original = new Map<HTMLElement,string>()
  let gripWidth = -1, gripHeight = -1
  let latest = stack(page), scheduled = 0, drawing = false, closed = false, failed = false

  function position(node:HTMLElement, rect:{x:number;y:number;w:number;h:number}) {
    if (!original.has(node)) original.set(node, node.style.cssText)
    if (origin) {
      node.style.translate = (rect.x-origin.x)+'px '+(rect.y-origin.y)+'px'
      return
    }
    Object.assign(node.style, {left:rect.x+'px',top:rect.y+'px',width:rect.w+'px',height:rect.h+'px'})
  }

  function overlay(scene:Scene) {
    for (const item of scene.items) {
      const node = nodes.get(item.l.id)
      const old = originalBounds.get(item.l.id)
      if (node && (original.has(node) || old?.x!==item.x || old.y!==item.y || old.w!==item.w || old.h!==item.h || old.l.angle!==item.l.angle)) {
        position(node,item)
        if (!origin) node.style.transform = 'rotate(' + (item.l.angle ?? 0) + 'deg)'
      }
    }
    const active = scene.items.find(it=>it.l.id===selected)
    if (!active || !handles) return
    const rect = (folder && layerGroup(scene,active.l,folder)) || active
    position(handles,rect)
    if (!folder && !origin) handles.style.transform = 'rotate(' + (active.l.angle ?? 0) + 'deg)'
    // Anchors are relative to the frame. Translation never changes their
    // offsets, so update eight pairs of inline styles only on a size change.
    if (origin || (gripWidth === rect.w && gripHeight === rect.h)) return
    gripWidth = rect.w
    gripHeight = rect.h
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
    let layers = latest
    try {
      if (isolated && !baseReady) {
        await paint(buffer,page,format,lang,ratio,0,selected,false,undefined,initial,split)
        if (closed) return
        // Resolve the photo before touching visible pixels. Input continues
        // while decoding, so show the newest pose on the very first frame.
        if (layer.photo) await loadMoving(layer.photo)
        if (closed) return
        baseReady = true
        layers = latest
      }
      const sample = { ...page, layers }
      const moving = layers[index]
      const scene = isolated && !resizing && moving.w != null && moving.x != null && moving.y != null
        ? { ...initial, items: [{ ...item, l: moving, x: moving.x * initial.w, y: moving.y * initial.h }] }
        : compose(isolated ? { ...sample, layers: [moving] } : sample, format, lang)
      if (!isolated) {
        await paint(buffer,sample,format,lang,ratio,0,'',false,undefined,scene)
        if (closed) return
      }
      // Swap pixels and hit frames in the same turn. Text reflow, rotated
      // outlines, photo crops and paint order follow the real scene renderer.
      const next = isolated ? bounds(scene, buffer) : undefined
      let damage = previous
      if (split && previous && next) {
        // Remove old and new foreground pixels before compositing them
        // once. Overlapping translucent layers must never darken on drag.
        const x = Math.min(previous.x, next.x), y = Math.min(previous.y, next.y)
        damage = { x, y, w: Math.max(previous.x + previous.w, next.x + next.w) - x,
          h: Math.max(previous.y + previous.h, next.y + next.h) - y }
      }
      const ctx = copyPixels(canvas, buffer, damage)
      if (isolated) {
        ctx.save()
        try {
          ctx.scale(canvas.width/scene.w,canvas.height/scene.h)
          await drawScene(ctx,scene,sample,null,loadMoving,'')
          if (split) {
            ctx.resetTransform()
            if (damage) {
              ctx.beginPath()
              ctx.rect(damage.x, damage.y, damage.w, damage.h)
              ctx.clip()
            }
            ctx.drawImage(split.foreground, 0, 0)
          }
          previous = next
        } finally { ctx.restore() }
      }
      if (!closed) overlay(scene)
    } catch {
      failed = true
      if (!closed) onError()
    } finally {
      drawing = false
      if (closed) releaseBuffers()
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
      photo = undefined
      endPreview()
      cancelAnimationFrame(scheduled)
      if (!drawing) releaseBuffers()
      for (const [el,css] of original) el.style.cssText = css
      return latest === stack(page) ? undefined : latest
    },
  }
}
