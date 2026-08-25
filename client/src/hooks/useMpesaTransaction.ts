import { useCallback, useEffect, useRef, useState } from 'react'
import api from '@/lib/api'
import type { MpesaTransaction } from '@/types'

/**
 * Drives the full M-Pesa STK Push lifecycle for the POS:
 *
 *   sending ──▶ awaiting_pin ──▶ success
 *                  │
 *                  ▼  (poll GET /payments/:id every POLL_INTERVAL_MS)
 *              confirming ──▶ success | failed | timeout
 *
 * Design notes (best practices applied):
 *  - Polling instead of WebSockets: Safaricom's callback lands on our server,
 *    so a lightweight authenticated poll of the authoritative DB status is the
 *    simplest reliable channel.
 *  - Deadline reconciliation: if Safaricom's callback is lost, one final call
 *    to POST /payments/:id/requery reconciles via Daraja's official STK Query
 *    API, so money is never left "invisible".
 *  - Cancellation & unmount safety: every timer is tracked and cleared; a
 *    cancelled flag prevents stale poll results and setState-after-unmount.
 *  - No double charges: a synchronous ref guard plus phase checks mean only
 *    one push can ever be live; callers must cancel()/reset() first.
 *  - Promise-style result: `start()` resolves with the confirmed transaction
 *    on success, or null on any other exit — callers branch on it directly,
 *    no effects or refs needed at the call site.
 */

export type MpesaPhase =
  | 'idle'          // nothing in flight — form is editable
  | 'sending'       // POST /payments/stk-push is in flight
  | 'awaiting_pin'  // push accepted by Safaricom — customer must enter PIN
  | 'confirming'    // deadline hit — reconciling once via STK Query
  | 'success'
  | 'failed'

/** How long we wait for the customer to complete the prompt on their phone. */
export const MAX_WAIT_SECONDS = 90
const POLL_INTERVAL_MS = 2_000
const MAX_WAIT_MS = MAX_WAIT_SECONDS * 1_000

const STATUS_MESSAGES: Record<string, string> = {
  cancelled: 'The customer dismissed the M-Pesa prompt.',
  timeout:   'The customer did not enter their PIN in time.',
  failed:    'The M-Pesa payment failed.',
}

function extractErrorMessage(err: unknown, fallback: string): string {
  const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
  return msg || fallback
}

interface StartParams {
  /** Kenyan mobile number, validated by the caller (e.g. 07XXXXXXXX). */
  phoneNumber: string
  amount: number
}

export function useMpesaTransaction() {
  const [phase, setPhase] = useState<MpesaPhase>('idle')
  const [transaction, setTransaction] = useState<MpesaTransaction | null>(null)
  const [secondsElapsed, setSecondsElapsed] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const timerRef     = useRef<number | null>(null) // poll chain
  const tickerRef    = useRef<number | null>(null) // 1s elapsed counter
  const startedAtRef = useRef(0)
  const cancelledRef = useRef(false)
  const inFlightRef  = useRef(false) // synchronous double-start guard

  // Latest transaction snapshot readable from timer closures without staleness
  const lastTxnRef        = useRef<MpesaTransaction | null>(null)
  const pendingResolveRef = useRef<((txn: MpesaTransaction | null) => void) | null>(null)

  const clearTimers = useCallback(() => {
    if (timerRef.current !== null)  { window.clearTimeout(timerRef.current);   timerRef.current = null }
    if (tickerRef.current !== null) { window.clearInterval(tickerRef.current); tickerRef.current = null }
  }, [])

  /** Terminal transition: stops timers, updates UI state, releases the caller. */
  const finish = (nextPhase: MpesaPhase, message: string | null = null) => {
    inFlightRef.current = false
    clearTimers()
    setPhase(nextPhase)
    setError(message)
    const resolve = pendingResolveRef.current
    pendingResolveRef.current = null
    resolve?.(nextPhase === 'success' ? lastTxnRef.current : null)
  }

  /** Release everything without declaring failure (user walked away). */
  const releaseToIdle = () => {
    cancelledRef.current = true
    inFlightRef.current = false
    clearTimers()
    setPhase('idle')
    setError(null)
    const resolve = pendingResolveRef.current
    pendingResolveRef.current = null
    resolve?.(null)
  }

  // Unmount cleanup: stop polling, freeze updates, release any waiting caller.
  useEffect(() => {
    return () => {
      cancelledRef.current = true
      inFlightRef.current = false
      clearTimers()
      const resolve = pendingResolveRef.current
      pendingResolveRef.current = null
      resolve?.(null)
    }
  }, [clearTimers])

  /**
   * Last-chance reconciliation: Safaricom's callback may have been dropped, so
   * ask the server to query Daraja directly (STK Query API).
   */
  const runFinalRequery = async (txnId: string) => {
    setPhase('confirming')
    try {
      const { data } = await api.post<{
        pending: boolean
        transaction: MpesaTransaction
      }>(`/payments/${txnId}/requery`)
      if (cancelledRef.current) return

      lastTxnRef.current = data.transaction
      setTransaction(data.transaction)
      if (!data.pending && data.transaction.status === 'success') {
        finish('success')
      } else if (!data.pending) {
        finish('failed', STATUS_MESSAGES[data.transaction.status] ?? STATUS_MESSAGES.failed)
      } else {
        finish(
          'failed',
          'M-Pesa did not confirm the payment in time. If the customer completed the PIN entry, it settles automatically — check this sale\'s payments later.'
        )
      }
    } catch (err) {
      if (!cancelledRef.current) {
        finish('failed', extractErrorMessage(err, 'Could not verify the payment with M-Pesa.'))
      }
    }
  }

  const pollOnce = async (txnId: string) => {
    if (cancelledRef.current || !inFlightRef.current) return

    try {
      const { data } = await api.get<MpesaTransaction>(`/payments/${txnId}`)
      if (cancelledRef.current) return
      lastTxnRef.current = data
      setTransaction(data)

      if (data.status === 'success') return finish('success')
      if (data.status !== 'pending') {
        return finish('failed', STATUS_MESSAGES[data.status] ?? STATUS_MESSAGES.failed)
      }
    } catch {
      // Transient network hiccup — keep polling until the deadline.
    }

    if (Date.now() - startedAtRef.current + POLL_INTERVAL_MS >= MAX_WAIT_MS) {
      return runFinalRequery(txnId)
    }
    timerRef.current = window.setTimeout(() => { void pollOnce(txnId) }, POLL_INTERVAL_MS)
  }

  /**
   * Initiates the STK Push and tracks it to a terminal state.
   *
   * @returns the confirmed transaction on success; `null` when cancelled or
   *          failed (inspect `error` / `phase` for the reason).
   */
  const start = ({ phoneNumber, amount }: StartParams): Promise<MpesaTransaction | null> => {
    // Hard guard against double charges: one live push at a time. The ref
    // check is synchronous, closing the double-click race window that state
    // alone would leave open until the next render.
    if (inFlightRef.current || phase === 'sending' || phase === 'awaiting_pin' || phase === 'confirming') {
      return Promise.resolve(null)
    }

    return new Promise<MpesaTransaction | null>((resolve) => {
      cancelledRef.current = false
      inFlightRef.current = true
      pendingResolveRef.current = resolve
      lastTxnRef.current = null
      clearTimers()
      setTransaction(null)
      setError(null)
      setSecondsElapsed(0)
      setPhase('sending')
      startedAtRef.current = Date.now()

      tickerRef.current = window.setInterval(() => {
        setSecondsElapsed(Math.floor((Date.now() - startedAtRef.current) / 1000))
      }, 1_000)

      void (async () => {
        try {
          const { data } = await api.post<{ transaction: MpesaTransaction }>(
            '/payments/stk-push',
            { phoneNumber, amount }
          )
          if (!inFlightRef.current || cancelledRef.current) return

          lastTxnRef.current = data.transaction
          setTransaction(data.transaction)
          setPhase('awaiting_pin')
          timerRef.current = window.setTimeout(
            () => { void pollOnce(data.transaction.id) },
            POLL_INTERVAL_MS
          )
        } catch (err) {
          if (!cancelledRef.current) {
            finish('failed', extractErrorMessage(err, 'Could not reach M-Pesa. Check your internet connection and try again.'))
          }
        }
      })()
    })
  }

  /** Stop watching without declaring failure — the server-side record settles on its own. */
  const cancel = () => {
    releaseToIdle()
  }

  /** Full reset back to a clean form state (used after failures / retries). */
  const reset = () => {
    releaseToIdle()
    setTransaction(null)
    setSecondsElapsed(0)
  }

  return { phase, transaction, secondsElapsed, error, start, cancel, reset }
}
