import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { Instagram, X } from 'lucide-react'
export function Mark({ size = 31 }: { size?: number }) {
  return (
    <span className="smark" style={{ fontSize: size * 0.63 }}>
      <img width={size} height={size} src="/studio.svg" alt="" />
      Social Studio
    </span>
  )
}
export function Network({ id, size = 19 }: { id: string; size?: number }) {
  return (
    <span
      className={'particle ' + id}
      style={{ '--sz': size + 'px' } as React.CSSProperties}
      title={
        ({ ig: 'Instagram', in: 'LinkedIn', fb: 'Facebook', tt: 'TikTok' } as Record<string, string>)[
          id
        ] || id
      }
    >
      {id === 'ig' ? (
        <Instagram size={size * 0.8} />
      ) : id === 'fb' ? (
        'f'
      ) : id === 'tt' ? (
        '♪'
      ) : id === 'in' ? (
        'in'
      ) : (
        id.slice(0, 1)
      )}
    </span>
  )
}
export function Dialog({
  title,
  close,
  children,
  width,
}: {
  title: string
  close: () => void
  children: ReactNode
  width?: number
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const x = ref.current!
    x.showModal()
    return () => x.close()
  }, [])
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
          <button className="iconbtn" aria-label="Close" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </dialog>
    </div>
  )
}
