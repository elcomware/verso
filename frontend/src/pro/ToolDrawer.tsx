import { useEffect, useRef, type ReactNode } from 'react'
import type { Tool } from './types'
import { ArrowLeft, X } from 'lucide-react'
import './toolDrawer.css'

const titles: Record<Tool, string> = {
  Templates: 'Page templates',
  Brand: 'Brand settings',
  Photo: 'Photo backgrounds',
  Backgrounds: 'Backgrounds',
  Packs: 'Background packs',
  Caption: 'Caption & alt text',
  Resize: 'Platform and size',
}

export function ToolDrawer({
  tool,
  close,
  back,
  children,
  page,
  message,
}: {
  tool: Tool
  close: () => void
  back: () => void
  children: ReactNode
  page: number
  message: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const title = titles[tool] || tool
  useEffect(() => {
    const el = ref.current!
    const origin = document.activeElement
    el.showModal()
    return () => {
      el.close()
      if (origin instanceof HTMLElement && origin.isConnected) origin.focus({ preventScroll: true })
    }
  }, [])
  useEffect(() => {
    if (ref.current) ref.current.scrollTop = 0
  }, [tool])
  return (
    <dialog
      ref={ref}
      className="tool-sheet"
      aria-label={title}
      onCancel={close}
      onClick={(event) => {
        if (event.target !== ref.current) return
        const r = event.currentTarget.getBoundingClientRect()
        if (
          event.clientX < r.left ||
          event.clientY < r.top ||
          event.clientX > r.right ||
          event.clientY > r.bottom
        )
          close()
      }}
    >
      <header>
        {['Photo', 'Packs'].includes(tool) && (
          <button aria-label="Back to backgrounds" onClick={back}>
            <ArrowLeft />
          </button>
        )}
        <h2>{title}</h2>
        <button title="Close tools" aria-label="Close tools" onClick={close}>
          <X />
        </button>
      </header>
      <div className="tool-body">
        {tool === 'Templates' && (
          <small>Choose a layout to replace page {page}. You can undo this change.</small>
        )}
        {children}
      </div>
      {message && (
        <div role="status" className="tool-feedback">
          {message}
        </div>
      )}
    </dialog>
  )
}
