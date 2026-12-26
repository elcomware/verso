import test from 'node:test'
import assert from 'node:assert/strict'
import { grips, cursorFor, dragSize, panCrop } from '../src/geometry.ts'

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
        const aspect = kind === 'text' || kind === 'brand'
        const w = p.w * width
        const h = p.h === undefined ? (item.h * w) / item.w : p.h * height
        near(w, item.w * (sx || aspect ? 1.2 : 1))
        near(h, item.h * (sy || aspect ? 1.2 : 1))
        const [fx, fy] = rotate((-sx * item.w) / 2, (-sy * item.h) / 2, angle)
        const [tx, ty] = rotate((-sx * w) / 2, (-sy * h) / 2, angle)
        near(item.x + item.w / 2 + fx, p.x * width + w / 2 + tx)
        near(item.y + item.h / 2 + fy, p.y * height + h / 2 + ty)
        if (kind === 'text') {
          near(p.size, 72)
          near(p.tracking, -3.6)
        }
      }
    }
  }
  assert.equal(cursorFor(grips[0], 90), 'nesw-resize')
})

test('resizing obeys saved bounds and supports text reflow or proportional image sizing with Shift', () => {
  const frame = make('text')
  const narrow = dragSize(frame, grips[3], -60, 0, width, height, true)
  near(narrow.w * width, 240)
  assert.equal(narrow.size, undefined)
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
