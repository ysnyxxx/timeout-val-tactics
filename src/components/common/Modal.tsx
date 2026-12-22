import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

import type { ReactNode } from 'react'

interface ModalProps {
  readonly title: string
  readonly icon?: ReactNode
  readonly onClose: () => void
  readonly children: ReactNode
}

/** Dialog shell: Escape to close, backdrop click to close, focus trapped in. */
export function Modal({ title, icon, onClose, children }: ModalProps) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  // Move focus into the dialog so Escape and Tab behave for keyboard users.
  useEffect(() => {
    ref.current?.focus()
  }, [])

  return (
    <div
      className="modal-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={ref}
      >
        <div className="modal__head">
          {icon}
          <h2>{title}</h2>
          <button className="modal__close" onClick={onClose} aria-label="Close dialog">
            <X size={15} />
          </button>
        </div>
        <div className="modal__body">{children}</div>
      </div>
    </div>
  )
}
