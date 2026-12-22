import { AlertTriangle, Check } from 'lucide-react'

import type { ToastState } from '../../hooks/useToast.ts'

/** Transient confirmation. Icon + text, so it never relies on colour alone. */
export function Toast({ toast }: { readonly toast: ToastState | null }) {
  if (toast === null) return null

  return (
    <div
      className={`toast${toast.tone === 'error' ? ' toast--error' : ''}`}
      role="status"
      aria-live="polite"
    >
      {toast.tone === 'error' ? <AlertTriangle size={15} /> : <Check size={15} />}
      <span>{toast.message}</span>
    </div>
  )
}
