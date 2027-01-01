import assert from 'node:assert/strict'

// Confirm that the real high-consequence dialogs are on the workspace's
// raised paper, remain legible and preserve the common native modal scrim.
export async function assertManagedDialog(dialog, theme) {
  const css=await dialog.evaluate(el=>({
    native:el instanceof HTMLDialogElement && el.open,
    surface:getComputedStyle(el).backgroundColor,
    blur:getComputedStyle(el,'::backdrop').backdropFilter,
    bounds:el.getBoundingClientRect().toJSON(),
    viewport:[innerWidth,innerHeight],
  }))
  assert.ok(css.native,'Inspect the open native dialog, not its transparent content wrapper')
  assert.equal(css.surface,theme==='dark'?'rgb(35, 39, 39)':'rgb(255, 255, 255)')
  assert.match(css.blur,/blur\(/)
  assert.ok(css.bounds.left>=0&&css.bounds.right<=css.viewport[0]+1&&css.bounds.top>=0&&css.bounds.bottom<=css.viewport[1]+1,'Dialog fits viewport')
}
