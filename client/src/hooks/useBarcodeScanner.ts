import { useEffect, useRef } from 'react'

export function useBarcodeScanner(onScan: (barcode: string) => void) {
  const bufferRef = useRef<string>('')
  const lastKeyTimeRef = useRef<number>(Date.now())
  const onScanRef = useRef(onScan)

  // Keep the ref up to date without triggering re-binds
  useEffect(() => {
    onScanRef.current = onScan
  }, [onScan])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable
      ) {
        return
      }

      const currentTime = Date.now()
      const timeDiff = currentTime - lastKeyTimeRef.current

      if (timeDiff > 50) {
        bufferRef.current = ''
      }

      if (e.key === 'Enter') {
        if (bufferRef.current.length > 2) {
          onScanRef.current(bufferRef.current)
        }
        bufferRef.current = ''
      } else if (e.key.length === 1) { 
        bufferRef.current += e.key
      }

      lastKeyTimeRef.current = currentTime
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [])
}
