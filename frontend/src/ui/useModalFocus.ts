import { useLayoutEffect, useRef } from 'react'

// Close before React detaches the dialog. Removing an open dialog directly
// can leave keyboard users on the document body instead of the opener.
export function useModalFocus() {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    const opener = document.activeElement
    // A native dialog restores focus but Chromium can leave the editing
    // caret in the detached dialog. Preserve the selection without writing
    // to the editor or replacing its native undo history.
    const selection = opener instanceof HTMLElement && opener.isContentEditable ? getSelection() : null
    const range = selection?.rangeCount && opener?.contains(selection.anchorNode) &&
      opener.contains(selection.focusNode) ? selection.getRangeAt(0).cloneRange() : null
    dialog.showModal()
    return () => {
      dialog.close()
      if (document.activeElement === document.body && opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true })
      if (range && selection && opener && document.activeElement === opener &&
          opener.contains(range.commonAncestorContainer)) {
        selection.removeAllRanges()
        selection.addRange(range)
      }
    }
  }, [])
  return ref
}
