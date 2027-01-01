import test from 'node:test'
import assert from 'node:assert/strict'
import {
  grips, cursorFor, dragSize, panCrop, cropSides, dragTrim, photoFrame, photoPoint, resetCrop, trimSide, nudgeFeather, photoScale, photoSourceWindow, resetPhoto,
} from '../../src/features/canvas/geometry.ts'
import { validLayers } from '../../src/features/layers/layers.ts'

const width = 1080,
  height = 1350
function make(kind, angle = 0) {
  return { x: 320, y: 500, w: 300, h: 160, nominal: 60, tracking: -3, l: { kind, angle } }
}
const near = (actual, expected) =>
  assert.ok(Math.abs(actual - expected) < 1e-7, actual + ' ≠ ' + expected)
function rotate(x, y, degrees) {
  const a = (degrees * Math.PI) / 180
  return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]
}

test('every grip preserves the opposite point, including rotated shapes and scale-to-fit text', () => {
  assert.equal(new Set(grips.map((g) => g[0])).size, 8)
  for (const kind of ['text', 'brand', 'box', 'ellipse', 'line', 'image']) {
    for (const angle of [-180, -76, 0, 33, 90, 161]) {
      const item = make(kind, angle)
      for (const grip of grips) {
        const [, sx, sy] = grip
        const [dx, dy] = rotate(sx * 60, sy * 32, angle)
        const p = dragSize(item, grip, dx, dy, width, height)
        const reflow=kind==='text'&&sy===0
        const aspect = !reflow&&(kind === 'text' || kind === 'brand')
        const w = p.w * width
        const h = p.h === undefined ? (reflow?item.h:(item.h * w) / item.w) : p.h * height
        near(w, item.w * (sx || aspect ? 1.2 : 1))
        near(h, item.h * (sy || aspect ? 1.2 : 1))
        const [fx, fy] = rotate((-sx * item.w) / 2, (-sy * item.h) / 2, angle)
        const [tx, ty] = rotate((-sx * w) / 2, (-sy * h) / 2, angle)
        near(item.x + item.w / 2 + fx, p.x * width + w / 2 + tx)
        near(item.y + item.h / 2 + fy, p.y * height + h / 2 + ty)
        if (reflow) {
          assert.equal(p.size,undefined)
          assert.equal(p.tracking,undefined)
        }else if (kind === 'text') {
          near(p.size, 72)
          near(p.tracking, -3.6)
        }
      }
    }
  }
  assert.equal(cursorFor(grips[0], 90), 'nesw-resize')
})

test('resizing obeys saved bounds, reflows text on side grips and keeps Shift proportional', () => {
  const frame = make('text')
  const narrow = dragSize(frame, grips[3], -60, 0, width, height)
  near(narrow.w * width, 240)
  assert.equal(narrow.size, undefined)
  assert.equal(narrow.tracking, undefined)
  const scale=dragSize(frame,grips[3],60,0,width,height,true)
  near(scale.w*width,360);near(scale.size,72);near(scale.tracking,-3.6)
  const img = dragSize(make('image'), grips[3], 60, 0, width, height, true)
  near(img.h * height, 192)
  for (const kind of ['text', 'image', 'brand', 'box']) {
    for (const angle of [-90, 0, 19, 154]) {
      for (const grip of grips) {
        for (const sign of [1, -1]) {
          const item = make(kind, angle)
          const next = dragSize(item, grip, sign * 10000, sign * 73000, width, height)
          assert.ok(next.x >= 0 && next.y >= 0)
          assert.ok(next.w >= 0.01 && next.x + next.w <= 1.000001)
          if (next.h !== undefined) assert.ok(next.h >= 0.001 && next.y + next.h <= 1.000001)
          if (next.size !== undefined) assert.ok(next.size >= 8 && next.size <= 400)
        }
      }
    }
  }
})

test('crop pans in local photo axes, clamps to edges and holds a fitting axis stationary', () => {
  const image = make('image', 90)
  const src = { width: 600, height: 320 }
  assert.deepEqual(panCrop(image, src, 44, 50), { cropX: 0.5, cropY: 0.5 })
  image.l.zoom = 2
  const p = panCrop(image, src, 40, 75)
  near(p.cropX, 0.25)
  near(p.cropY, 0.75)
  assert.deepEqual(panCrop(image, src, -999, 999), { cropX: 0, cropY: 0 })
})

test('independent edge crops keep source pixels pinned, including on rotated photos', () => {
  for (const angle of [0, 45, 90, -133]) {
    let image = make('image', angle)
    const original = image
    for (const [side, grip] of Object.entries(cropSides)) {
      const [, sx, sy] = grip
      const [dx, dy] = rotate(-sx * 30, -sy * 16, angle)
      const next = dragTrim(image, grip, dx, dy, width, height)
      near(next.trim[side], 0.1)
      image = {
        ...image, l: { ...image.l, ...next },
        x: next.x * width, y: next.y * height, w: next.w * width, h: next.h * height,
      }
      const frame = photoFrame(image)
      near(frame.width, original.w)
      near(frame.height, original.h)
      const [ox, oy] = rotate(-frame.x - image.w / 2, -frame.y - image.h / 2, angle)
      const [px, py] = rotate(-original.w / 2, -original.h / 2, angle)
      // The uncut photo's top-left corner is fixed in canvas space.
      near(image.x + image.w / 2 + ox, original.x + original.w / 2 + px)
      near(image.y + image.h / 2 + oy, original.y + original.h / 2 + py)
    }
    const [dx, dy] = rotate(-image.w / 2, image.h / 2, angle)
    const point = photoPoint(image, dx, dy)
    near(point.x, 0.1)
    near(point.y, 0.9)
    const [mx, my] = rotate(-3, 1.6, angle)
    const fade = nudgeFeather(image, mx, my)
    near(fade.toX, 0.89)
    near(fade.toY, 0.51)
    const reset = resetCrop(image, width, height)
    near(reset.x * width, original.x)
    near(reset.y * height, original.y)
    near(reset.w * width, original.w)
    near(reset.h * height, original.h)
    assert.equal(reset.trim, undefined)
  }
})

test('photo fields reject invalid data, empty crops and zero-length fades', () => {
  const image = { id: 'img', kind: 'image', photo: 'data:image/jpeg;base64,AAAA' }
  const trim = { left: 0.2, right: 0.1, top: 0.1, bottom: 0.25 }
  const feather = { x: 0, y: 0.2, toX: 0.6, toY: 0.4, strength: 0.66 }
  const good = (props) => validLayers({ layers: [{ ...image, trim, feather, ...props }] })
  assert.ok(good({}))
  assert.ok(good({ photoFit: 'fit', mask: 'round', flipX: true, flipY: false }))
  for (const props of [
    { photoFit: 'invalid' }, { mask: 'external-path' }, { flipX: 1 }, { flipY: 'false' },
    { trim: { ...trim, top: -0.1 } }, { trim: { ...trim, right: 0.8 } },
    { feather: { ...feather, strength: 1.1 } }, { feather: { ...feather, toY: Infinity } },
    { feather: { ...feather, toX: 0, toY: 0.2 } }, { kind: 'box', photo: undefined },
  ]) assert.equal(good(props), false)
  const clipped = trimSide(make('image'), 'left', 1, width, height)
  assert.ok(clipped.w >= 0.01)
  assert.ok(good(clipped))
})


test('fit and fill choose the true image scale and pan follows mirrored axes', () => {
  const it = make('image')
  const source = {width: 600, height: 600}
  near(photoScale(it, source), 0.5)
  near(panCrop(it, source, 0, 35).cropY, 0.25)
  it.l.flipY = true
  near(panCrop(it, source, 0, 35).cropY, 0.75)
  it.l.photoFit = 'fit'
  near(photoScale(it, source), 160 / 600)
  near(panCrop(it, source, 35, 0).cropX, 0.75)
  it.l.flipX = true
  near(panCrop(it, source, 35, 0).cropX, 0.25)
  it.l.zoom = 4
  assert.ok(photoScale(it, source) > 1)
  it.l.mask = 'diamond'
  it.l.photo = 'original'
  const restored = { ...it.l, ...resetPhoto(it, width, height) }
  assert.equal(restored.photo, 'original')
  assert.equal(restored.mask, undefined)
  assert.equal(restored.flipX, undefined)
  assert.equal(restored.photoFit, undefined)
  near(photoScale({ ...it, l: restored }, source), 0.5)
})

test('source context uses the identical live crop window for trim, focus and flips',()=>{
  const source={width:600,height:800}
  for(const photoFit of ['fit','fill'])for(const flipX of [false,true])for(const flipY of [false,true]){
    const original={...make('image'),l:{kind:'image',photoFit,flipX,flipY,cropX:.23,cropY:.71,zoom:1.4}}
    const before=photoSourceWindow(original,source)
    const patch=dragTrim(original,cropSides.left,-30,0,width,height)
    // Move the left crop edge inward without changing the underlying source.
    const inside=dragTrim(original,cropSides.left,30,0,width,height)
    const next={...original,l:{...original.l,...inside},x:inside.x*width,y:inside.y*height,w:inside.w*width,h:inside.h*height}
    const after=photoSourceWindow(next,source)
    near(before.scale,after.scale)
    near(before.sy,after.sy)
    const beforeSourceLeft=original.x+(flipX?original.w-(source.width-before.sx)*before.scale:-before.sx*before.scale)
    const afterSourceLeft=next.x+(flipX?next.w-(source.width-after.sx)*after.scale:-after.sx*after.scale)
    near(beforeSourceLeft,afterSourceLeft)
    near(after.frame.width,original.w)
    assert.ok(inside.trim.left>0)
    assert.equal(patch.trim,undefined)
  }
})
