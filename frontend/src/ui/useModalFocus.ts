import { useLayoutEffect, useRef } from 'react'

// Close before React detaches the dialog. Removing an open dialog directly
// can leave keyboard users on the document body instead of the opener.
export function useModalFocus() {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current!
    const opener = document.activeElement
    dialog.showModal()
    return () => {
      dialog.close()
      if (document.activeElement === document.body && opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true })
    }
  }, [])
  return ref
}
