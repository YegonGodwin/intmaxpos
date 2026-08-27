import { useState } from 'react'
import { X, Banknote, CreditCard, Smartphone, CheckCircle2, Phone, Loader2, Receipt, Users, RotateCcw } from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'
import type { CartItem, Sale } from '@/types'
import api from '@/lib/api'
import ReceiptModal from '@/components/pos/ReceiptModal'
import { useAuthStore } from '@/store/authStore'
import { useMpesaTransaction, MAX_WAIT_SECONDS, type MpesaPhase } from '@/hooks/useMpesaTransaction'

type PaymentMethod = 'cash' | 'card' | 'm-pesa' | 'credit'

interface Props {
  total: number
  cartItems: CartItem[]
  discountType?: string
  discountValue?: number
  discountAmount?: number
  vatEnabled?: boolean
  vatAmount?: number
  customerId?: string
  customerName?: string
  /** Selected customer's saved phone — used to auto-fill the STK push number */
  customerPhone?: string
  onClose: () => void
  onComplete: () => void
}

import { enqueueOfflineSale } from '@/lib/offlineDb'
import { useOfflineStore } from '@/store/offlineStore'

const QUICK_CASH = [20, 50, 100, 200, 500, 1000]

/**
 * Mirrors server/utils/phone.js so the cashier gets instant feedback using the
 * same rules the backend enforces before calling Daraja:
 *   07XXXXXXXX | 01XXXXXXXX | +2547XXXXXXXX | 2547XXXXXXXX | 7XXXXXXXX
 */
function isValidKenyanMobile(raw: string): boolean {
  if (!raw) return false
  const digits = raw.replace(/\D/g, '')
  return /^0[17]\d{8}$/.test(digits) || /^254[17]\d{8}$/.test(digits) || /^[17]\d{8}$/.test(digits)
}

const METHODS: { id: PaymentMethod; label: string; icon: React.ElementType; color: string }[] = [
  { id: 'cash',   label: 'Cash',      icon: Banknote,   color: 'bg-green-600' },
  { id: 'm-pesa', label: 'M-Pesa',    icon: Smartphone, color: 'bg-[#43b02a]' },
  { id: 'card',   label: 'Card',      icon: CreditCard, color: 'bg-blue-600'  },
  { id: 'credit', label: 'On Credit', icon: Users,      color: 'bg-orange-600' },
]

/** Copy shown while the live STK Push tracker is visible, keyed by phase. */
function mpesaTrackerCopy(phase: MpesaPhase): { title: string; hint: string } {
  switch (phase) {
    case 'sending':
      return { title: 'Sending request to M-Pesa…', hint: 'Contacting Safaricom Daraja' }
    case 'confirming':
      return { title: 'Confirming payment…', hint: 'Verifying the final status with M-Pesa' }
    default:
      // awaiting_pin (the only other phase reached while the tracker shows)
      return { title: 'STK Push sent — enter M-Pesa PIN on the phone', hint: 'The prompt expires soon, so confirm promptly' }
  }
}

export default function PaymentModal({ total, cartItems, discountType, discountValue, discountAmount = 0, vatEnabled = false, vatAmount = 0, customerId, customerName, customerPhone, onClose, onComplete }: Props) {
  const { activeBranchId, activeBranchName } = useAuthStore()
  const { isOnline, setOnline, refreshQueue } = useOfflineStore()

  // Auto-fill the M-Pesa number from the selected customer so the cashier does
  // not have to retype it for the STK push. The modal is remounted per sale,
  // so mount-time initialisation always reflects the current selection.
  const savedCustomerPhone = customerPhone?.trim() ?? ''

  const [method, setMethod]         = useState<PaymentMethod>('cash')
  const [cashInput, setCashInput]   = useState('')
  const [phone, setPhone]           = useState(savedCustomerPhone)
  const [phoneEdited, setPhoneEdited] = useState(false)
  const [status, setStatus]         = useState<'idle' | 'processing' | 'success' | 'error'>('idle')
  const [errorMsg, setErrorMsg]     = useState('')
  const [isOfflineSaved, setIsOfflineSaved] = useState(false)
  const [completedSale, setCompletedSale] = useState<Sale | null>(null)
  const [showReceipt, setShowReceipt]     = useState(false)
  const [idempotencyKey] = useState(() => 
    typeof crypto !== 'undefined' && crypto.randomUUID 
      ? crypto.randomUUID() 
      : `sale-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`
  )

  // Real M-Pesa STK Push lifecycle: initiate → poll → reconcile → settle
  const mpesa = useMpesaTransaction()

  const cashReceived = parseFloat(cashInput) || 0
  const change       = Math.max(0, cashReceived - total)

  const phoneAutoFilled = !!savedCustomerPhone && !phoneEdited
  const phoneValid      = isValidKenyanMobile(phone)

  const isCashValid   = method === 'cash'   && cashReceived >= total
  const isMpesaValid  = method === 'm-pesa' && phoneValid
  const isCardValid   = method === 'card'
  const isCreditValid = method === 'credit' && !!customerId
  const canConfirm    = isCashValid || isMpesaValid || isCardValid || isCreditValid

  const mpesaBusy    = mpesa.phase === 'sending' || mpesa.phase === 'awaiting_pin' || mpesa.phase === 'confirming'
  const busy         = status === 'processing' || mpesaBusy
  const activeError  = errorMsg || mpesa.error || ''

  const buildSalePayload = (pm: PaymentMethod) => ({
    idempotencyKey,
    paymentMethod: pm,
    amountTendered: (pm === 'cash' || pm === 'credit') ? cashReceived : total,
    customerId: customerId || null,
    branchId: activeBranchId || null,
    discountType: discountType || null,
    discountValue: discountValue || 0,
    taxRate: vatEnabled ? 0.16 : 0,
    taxAmount: vatEnabled ? vatAmount : 0,
    items: cartItems.map(i => ({
      productId: i.product.id,
      quantity:  i.quantity,
      customPrice: i.customPrice,
      unitBarcode: i.unitBarcode
    })),
  })

  const extractApiError = (err: unknown): string =>
    (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Payment failed. Please try again.'

  /**
   * Records the sale only AFTER M-Pesa confirms the money actually moved.
   * If sale recording fails at this point the charge has already been taken,
   * so we surface a reconciliation message rather than risking a double charge.
   */
  const recordMpesaSale = async (receipt?: string | null) => {
    try {
      const { data } = await api.post<Sale>('/sales', buildSalePayload('m-pesa'))
      setCompletedSale(data)
      setStatus('success')
    } catch (err: any) {
      const isNetErr = !err.response || err.code === 'ECONNABORTED' || err.message?.includes('Network Error')
      if (isNetErr) {
        // Enqueue M-Pesa sale locally with the confirmed receipt
        const { offlineSale } = await enqueueOfflineSale({
          idempotencyKey,
          payload: { ...buildSalePayload('m-pesa'), notes: `M-Pesa Receipt: ${receipt || 'Confirmed'}` },
          cartItems,
          total,
          paymentMethod: 'm-pesa',
          customerName,
          customerPhone: phone,
          branchName: activeBranchName || undefined
        })
        await refreshQueue()
        setOnline(false)
        setCompletedSale(offlineSale)
        setIsOfflineSaved(true)
        setStatus('success')
        return
      }

      setStatus('error')
      setErrorMsg(
        `M-Pesa payment succeeded${receipt ? ` (receipt ${receipt})` : ''} but the sale could not be recorded: ${extractApiError(err)} ` +
        'Do NOT retry the push — reconcile this charge manually.'
      )
    }
  }

  const handleConfirm = async () => {
    if (!canConfirm || busy) return
    setErrorMsg('')

    if (method === 'm-pesa') {
      if (!isOnline && !navigator.onLine) {
        setErrorMsg('M-Pesa STK Push requires an active internet connection. Use Cash or Credit while offline.')
        return
      }

      // Never push twice for one confirmed payment
      if (mpesa.phase === 'success') return

      const txn = await mpesa.start({ phoneNumber: phone, amount: total })
      if (!txn) return // cancelled or failed — reason already visible via mpesa.error

      await recordMpesaSale(txn.mpesaReceiptNumber)
      return
    }

    // Cash, Card, or Credit: Check if we are already offline
    if (!isOnline || !navigator.onLine) {
      setStatus('processing')
      try {
        const { offlineSale } = await enqueueOfflineSale({
          idempotencyKey,
          payload: buildSalePayload(method),
          cartItems,
          total,
          paymentMethod: method,
          customerName,
          customerPhone,
          branchName: activeBranchName || undefined
        })
        await refreshQueue()
        setCompletedSale(offlineSale)
        setIsOfflineSaved(true)
        setStatus('success')
      } catch (err: any) {
        setErrorMsg('Failed to save offline sale to local database')
        setStatus('error')
      }
      return
    }

    // Attempt online API post
    setStatus('processing')
    try {
      const { data } = await api.post<Sale>('/sales', buildSalePayload(method))
      setCompletedSale(data)
      setIsOfflineSaved(false)
      setStatus('success')
    } catch (err: any) {
      const isNetErr = !err.response || err.code === 'ECONNABORTED' || err.message?.includes('Network Error')
      if (isNetErr) {
        // Fallback gracefully to IndexedDB offline queue!
        try {
          const { offlineSale } = await enqueueOfflineSale({
            idempotencyKey,
            payload: buildSalePayload(method),
            cartItems,
            total,
            paymentMethod: method,
            customerName,
            customerPhone,
            branchName: activeBranchName || undefined
          })
          await refreshQueue()
          setOnline(false)
          setCompletedSale(offlineSale)
          setIsOfflineSaved(true)
          setStatus('success')
          return
        } catch (dbErr) {
          console.error('IndexedDB save failed:', dbErr)
        }
      }

      setErrorMsg(extractApiError(err))
      setStatus('error')
    }
  }

  if (status === 'success') {
    return (
      <>
        <Overlay>
          <div className="bg-white rounded-3xl p-8 flex flex-col items-center gap-4 shadow-2xl w-88 text-center animate-in zoom-in duration-300">
            <div className={cn(
              'w-20 h-20 rounded-full flex items-center justify-center mb-1 shadow-sm',
              isOfflineSaved ? 'bg-amber-50 text-amber-600' : 'bg-green-50 text-green-500'
            )}>
              <CheckCircle2 size={44} strokeWidth={1.5} />
            </div>
            <div>
              <p className="text-xl font-black text-[var(--sf-text)]">
                {isOfflineSaved ? 'Saved Offline' : 'Payment Successful'}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                {isOfflineSaved
                  ? 'Queued in local IndexedDB — will auto-sync when online'
                  : 'Transaction completed & saved to server'}
              </p>
              {isOfflineSaved && (
                <div className="mt-2.5 px-3 py-1.5 bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold rounded-xl flex items-center justify-center gap-1.5">
                  <span>Queued Receipt:</span>
                  <span className="font-mono text-amber-900">{completedSale?.notes?.split('Ref: ')[1] || 'OFF-SALE'}</span>
                </div>
              )}
              {method === 'm-pesa' && mpesa.transaction?.mpesaReceiptNumber && (
                <p className="text-xs text-gray-400 mt-2">
                  M-Pesa Receipt: <span className="font-bold text-gray-600">{mpesa.transaction.mpesaReceiptNumber}</span>
                </p>
              )}
            </div>
            {method === 'cash' && change > 0 && (
              <div className="mt-1 p-3.5 bg-gray-50 rounded-2xl w-full">
                <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mb-0.5">Return Change</p>
                <p className="text-2xl font-black text-[var(--sf-orange)]">{formatCurrency(change)}</p>
              </div>
            )}
            <div className="w-full grid grid-cols-2 gap-2 mt-2">
              <button
                onClick={() => setShowReceipt(true)}
                className="flex items-center justify-center gap-1.5 py-3 rounded-2xl bg-[var(--sf-blue)] text-white text-xs font-bold hover:bg-[#1a1e4a] transition-colors cursor-pointer"
              >
                <Receipt size={14} /> View Receipt
              </button>
              <button
                onClick={onComplete}
                className="flex items-center justify-center gap-1.5 py-3 rounded-2xl bg-[var(--sf-orange)] text-white text-xs font-bold hover:bg-[#d95316] transition-colors cursor-pointer"
              >
                New Sale
              </button>
            </div>
          </div>
        </Overlay>
        {showReceipt && completedSale && (
          <ReceiptModal
            sale={completedSale}
            change={method === 'cash' ? change : undefined}
            onClose={() => { setShowReceipt(false); onComplete() }}
          />
        )}
      </>
    )
  }

  return (
    <Overlay>
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md flex flex-col max-h-[90vh] animate-in fade-in slide-in-from-bottom-4 duration-300">

        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 shrink-0">
          <h2 className="text-lg font-bold text-[var(--sf-text)]">Finalize Sale</h2>
          <button
            onClick={onClose}
            disabled={busy}
            title={busy ? 'A payment is still in progress' : 'Close'}
            className="p-2 rounded-lg hover:bg-gray-100 transition-colors text-gray-400 disabled:opacity-30 disabled:cursor-not-allowed"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-6 space-y-6 overflow-y-auto">

          <div className="bg-[var(--sf-blue)] rounded-2xl px-6 py-5 text-center shadow-inner relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full -mr-16 -mt-16" />
            <p className="text-white/60 text-xs uppercase tracking-widest font-bold mb-1">Total Amount Due</p>
            <p className="text-4xl font-black text-white">{formatCurrency(total)}</p>
            {vatEnabled && vatAmount > 0 && (
              <p className="text-white/50 text-xs mt-1">Includes VAT: {formatCurrency(vatAmount)}</p>
            )}
            {discountAmount > 0 && (
              <p className="text-white/50 text-xs mt-1">Discount applied: -{formatCurrency(discountAmount)}</p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3">
            {METHODS.map(m => (
              <button
                key={m.id}
                onClick={() => { setMethod(m.id); setStatus('idle'); setErrorMsg(''); mpesa.reset() }}
                disabled={busy}
                className={cn(
                  'flex flex-col items-center gap-2 py-4 rounded-2xl border-2 transition-all text-xs font-bold',
                  method === m.id
                    ? 'border-[var(--sf-orange)] bg-orange-50 text-[var(--sf-orange)]'
                    : 'border-gray-50 bg-gray-50/50 text-gray-400 hover:border-gray-100 hover:bg-gray-100',
                  busy && method !== m.id && 'cursor-not-allowed opacity-60'
                )}
              >
                <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-sm', m.color)}>
                  <m.icon size={20} />
                </div>
                {m.label}
              </button>
            ))}
          </div>

          {activeError && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-xl">
              {activeError}
            </div>
          )}

          <div className="min-h-[180px] flex flex-col justify-center">
            {(method === 'cash' || method === 'credit') && (
              <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">
                    {method === 'credit' ? 'Down Payment (Optional)' : 'Cash Received'}
                  </label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-gray-400 text-lg">Ksh</span>
                    <input
                      type="number"
                      min="0"
                      placeholder="0.00"
                      value={cashInput}
                      onChange={e => setCashInput(e.target.value)}
                      disabled={busy}
                      className="w-full pl-14 pr-4 py-4 text-2xl font-black border-2 border-gray-100 rounded-2xl focus:border-[var(--sf-orange)] focus:ring-4 focus:ring-orange-500/5 outline-none text-[var(--sf-text)] transition-all"
                      autoFocus
                    />
                  </div>
                </div>

                {method === 'cash' && (
                  <>
                    <div className="grid grid-cols-3 gap-2">
                      {QUICK_CASH.filter(v => v >= total || v === 50 || v === 100).slice(0, 6).map(val => (
                        <button
                          key={val}
                          onClick={() => setCashInput(String(val))}
                          disabled={busy}
                          className="py-2.5 text-xs font-bold rounded-xl bg-gray-50 hover:bg-[var(--sf-orange)]/10 hover:text-[var(--sf-orange)] transition-colors border border-gray-100 disabled:opacity-40"
                        >
                          {val.toLocaleString()}
                        </button>
                      ))}
                    </div>

                    {cashReceived > 0 && (
                      <div className={cn(
                        'flex justify-between items-center px-4 py-3 rounded-xl text-sm font-bold',
                        isCashValid ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'
                      )}>
                        <span>{isCashValid ? 'Change Due' : 'Insufficient Amount'}</span>
                        {isCashValid && <span className="text-lg font-black">{formatCurrency(change)}</span>}
                      </div>
                    )}
                  </>
                )}

                {method === 'credit' && (
                  <div className="bg-orange-50 border border-orange-100 rounded-2xl p-4 flex items-start gap-3">
                    <div className="w-8 h-8 rounded-full bg-orange-600 flex items-center justify-center shrink-0 text-white">
                      <Users size={16} />
                    </div>
                    <div>
                      <p className="text-xs text-orange-900 font-bold">Credit Transaction</p>
                      {customerId ? (
                        <p className="text-[10px] text-orange-600 mt-0.5">Balance of {formatCurrency(Math.max(0, total - cashReceived))} will be added to customer debt.</p>
                      ) : (
                        <p className="text-[10px] text-red-600 font-bold mt-0.5">Please select a customer in the POS sidebar first.</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {method === 'm-pesa' && (
              mpesaBusy ? (
                // ── Live STK Push tracker ────────────────────────────────────
                <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
                  <div className="relative bg-[#43b02a]/5 border border-[#43b02a]/20 rounded-2xl p-6 flex flex-col items-center text-center overflow-hidden">
                    <div className="relative mb-4">
                      {/* Pulsing rings signal an in-flight request */}
                      <div className="absolute inset-0 rounded-full bg-[#43b02a]/20 animate-ping" />
                      <div className="absolute inset-0 rounded-full bg-[#43b02a]/10 animate-pulse" />
                      <div className="relative w-16 h-16 rounded-full bg-[#43b02a] flex items-center justify-center shadow-lg shadow-[#43b02a]/30">
                        <Smartphone size={30} className="text-white" />
                      </div>
                    </div>

                    <p className="text-sm font-bold text-[#2d7a1c]">{mpesaTrackerCopy(mpesa.phase).title}</p>
                    <p className="text-xs text-[#2d7a1c]/70 mt-1">{mpesaTrackerCopy(mpesa.phase).hint}</p>

                    <div className="mt-3 px-4 py-2 bg-white/70 rounded-xl border border-[#43b02a]/10">
                      <p className="text-xs text-gray-500">
                        Charging <span className="font-bold text-gray-800">{formatCurrency(total)}</span> to{' '}
                        <span className="font-bold text-gray-800">{phone}</span>
                      </p>
                    </div>

                    <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mt-3 tabular-nums">
                      Expires in {Math.max(0, MAX_WAIT_SECONDS - mpesa.secondsElapsed)}s
                    </p>

                    <button
                      onClick={() => { mpesa.cancel(); setErrorMsg('') }}
                      className="mt-4 px-5 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-500 hover:bg-gray-50 hover:text-red-500 transition-colors"
                    >
                      Cancel Request
                    </button>
                    <p className="text-[10px] text-gray-400 mt-2 leading-relaxed max-w-[260px]">
                      If the customer already entered their PIN, the charge settles automatically — check this sale's payments later.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
                  <div className="bg-[#43b02a]/5 border border-[#43b02a]/20 rounded-2xl p-4 flex items-start gap-3">
                    <div className="w-8 h-8 rounded-full bg-[#43b02a] flex items-center justify-center shrink-0 text-white">
                      <Smartphone size={16} />
                    </div>
                    <p className="text-xs text-[#2d7a1c] font-medium leading-relaxed">
                      Customer will receive an <span className="font-bold">STK Push</span> prompt on their phone to enter their M-Pesa PIN.
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between ml-1 mr-1">
                      <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">M-Pesa Number</label>
                      {phoneAutoFilled && (
                        <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider text-[#43b02a] bg-[#43b02a]/10 px-2 py-0.5 rounded-full">
                          <CheckCircle2 size={9} />
                          From {customerName || 'customer'}
                          <button
                            type="button"
                            onClick={() => { setPhone(''); setPhoneEdited(true) }}
                            disabled={busy}
                            title="Use a different number"
                            className="ml-0.5 hover:text-red-500 transition-colors disabled:opacity-40"
                          >
                            <X size={9} />
                          </button>
                        </span>
                      )}
                    </div>
                    <div className="relative group">
                      <div className={cn(
                        'absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none transition-colors',
                        phone && !phoneValid
                          ? 'text-red-400'
                          : 'text-gray-400 group-focus-within:text-[#43b02a]'
                      )}>
                        <Phone size={18} />
                      </div>
                      <input
                        type="tel"
                        placeholder="07XX XXX XXX"
                        value={phone}
                        onChange={e => { setPhone(e.target.value); setPhoneEdited(true) }}
                        disabled={busy}
                        className={cn(
                          'block w-full pl-11 pr-4 py-4 bg-gray-50 border-2 rounded-2xl focus:bg-white focus:ring-4 transition-all outline-none text-lg font-bold text-gray-800 placeholder:text-gray-300',
                          phone && !phoneValid
                            ? 'border-red-200 focus:border-red-400 focus:ring-red-500/5'
                            : 'border-transparent focus:border-[#43b02a] focus:ring-[#43b02a]/5'
                        )}
                      />
                    </div>
                    {phone && !phoneValid && (
                      <p className="text-[10px] text-red-500 font-semibold ml-1">
                        Not a valid Kenyan mobile number — use e.g. 0712345678 or 254712345678
                      </p>
                    )}
                  </div>

                  {mpesa.phase === 'failed' && (
                    <button
                      onClick={() => { mpesa.reset(); setErrorMsg('') }}
                      className="w-full py-2.5 rounded-xl bg-orange-50 text-[var(--sf-orange)] text-xs font-bold hover:bg-orange-100 transition-colors flex items-center justify-center gap-1.5 border border-orange-100"
                    >
                      <RotateCcw size={12} />
                      Try Again
                    </button>
                  )}
                </div>
              )
            )}

            {method === 'card' && (
              <div className="space-y-4 animate-in fade-in slide-in-from-top-2 py-4">
                <div className="bg-blue-50 border border-blue-100 rounded-2xl p-6 text-center space-y-4">
                  <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center mx-auto shadow-lg shadow-blue-200">
                    <CreditCard size={32} className="text-white" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-sm font-bold text-blue-900 text-center">Waiting for Terminal...</p>
                    <p className="text-xs text-blue-600">Please tap or insert card on the PDQ machine</p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {!mpesaBusy && (
            <button
              onClick={handleConfirm}
              disabled={!canConfirm || busy}
              className={cn(
                'w-full py-4 rounded-2xl shadow-xl transition-all flex items-center justify-center gap-3 text-sm font-black uppercase tracking-widest',
                status === 'processing'
                  ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                  : method === 'm-pesa'
                    ? 'bg-[#43b02a] hover:bg-[#389122] text-white shadow-[#43b02a]/20'
                    : 'bg-[var(--sf-orange)] hover:bg-[#d95316] text-white shadow-orange-200'
              )}
            >
              {status === 'processing' ? (
                <>
                  <Loader2 size={20} className="animate-spin" />
                  Processing...
                </>
              ) : method === 'm-pesa' ? (
                'Initiate STK Push'
              ) : (
                'Complete Payment'
              )}
            </button>
          )}
        </div>
      </div>
    </Overlay>
  )
}

function Overlay({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
      {children}
    </div>
  )
}
