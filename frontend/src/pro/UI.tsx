import { useModalFocus } from './useModalFocus'
import { type ReactNode } from 'react'
export { ProviderMark as Network } from './ProviderMark'
import { X } from 'lucide-react'
export function Mark({ size = 31 }: { size?: number }) {
  return (
    <span className="smark" style={{ fontSize: size * 0.63 }}>
      <img width={size} height={size} src="/studio.svg" alt="" />
      Social Studio
    </span>
  )
}
export function Dialog({
  title,
  close,
  children,
  width,
  closeLabel = 'Close',
}: {
  title: string
  close: () => void
  children: ReactNode
  width?: number
  closeLabel?: string
}) {
  const ref = useModalFocus()
  return (
    <div className="ss" style={{ position: 'fixed', height: 0 }}>
      <dialog
        aria-label={title}
        ref={ref}
        style={width ? { width, maxWidth: '94vw' } : {}}
        onClick={(e) => {
          if (e.target === ref.current) {
            const r = ref.current.getBoundingClientRect()
            if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
              close()
          }
        }}
        onCancel={(event) => {
          event.stopPropagation()
          close()
        }}
      >
        <div className="slabel">Social Studio</div>
        <div className="sdhead">
          <h2>{title}</h2>
          <button className="iconbtn" aria-label={closeLabel} onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </dialog>
    </div>
  )
}
