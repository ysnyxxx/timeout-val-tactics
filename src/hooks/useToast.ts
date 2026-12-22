import { useCallback, useEffect, useRef, useState } from 'react'

export interface ToastState {
  readonly id: number
  readonly message: string
  readonly tone: 'ok' | 'error'
}

/** Minimal transient confirmation messages for copy / export actions. */
export function useToast(durationMs = 2600) {
  const [toast, setToast] = useState<ToastState | null>(null)
  const timerRef = useRef<number | null>(null)
  const idRef = useRef(0)

  const clear = useCallback(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = null
    setToast(null)
  }, [])

  const show = useCallback(
    (message: string, tone: ToastState['tone'] = 'ok') => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
      idRef.current += 1
      setToast({ id: idRef.current, message, tone })
      timerRef.current = window.setTimeout(() => setToast(null), durationMs)
    },
    [durationMs],
  )

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    }
  }, [])

  return { toast, show, clear }
}
