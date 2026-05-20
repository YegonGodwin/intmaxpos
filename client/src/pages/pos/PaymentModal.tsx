import { useState, useEffect } from 'react'
import { X, Banknote, CreditCard, Smartphone, CheckCircle2, Phone, Loader2 } from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'

type PaymentMethod = 'cash' | 'card' | 'mpesa'

interface Props {
  total: number
  onClose: () => void
  onComplete: () => void
}

const QUICK_CASH = [20, 50, 100, 200, 500, 1000]

const METHODS: { id: PaymentMethod; label: string; icon: React.ElementType; color: string }[] = [
  { id: 'cash',  label: 'Cash',   icon: Banknote,   color: 'bg-green-600'  },
  { id: 'mpesa', label: 'M-Pesa', icon: Smartphone, color: 'bg-[#43b02a]'  }, // M-Pesa Green
  { id: 'card',  label: 'Card',   icon: CreditCard, color: 'bg-blue-600'   },
]

export default function PaymentModal({ total, onClose, onComplete }: Props) {
  const [method, setMethod]       = useState<PaymentMethod>('cash')
  const [cashInput, setCashInput] = useState('')
  const [phone, setPhone]         = useState('')
  const [status, setStatus]       = useState<'idle' | 'processing' | 'success'>('idle')

  const cashReceived = parseFloat(cashInput) || 0
  const change       = Math.max(0, cashReceived - total)
  
  const isCashValid  = method === 'cash' && cashReceived >= total
  const isMpesaValid = method === 'mpesa' && phone.length >= 10
  const isCardValid  = method === 'card'
  
  const canConfirm   = isCashValid || isMpesaValid || isCardValid

  const handleConfirm = () => {
    if (!canConfirm) return
    
    if (method === 'mpesa') {
      setStatus('processing')
      // Simulate STK Push delay
      setTimeout(() => {
        setStatus('success')
        setTimeout(() => onComplete(), 1500)
      }, 3000)
    } else {
      setStatus('success')
      setTimeout(() => onComplete(), 1500)
    }
  }

  if (status === 'success') {
    return (
      <Overlay>
        <div className="bg-white rounded-3xl p-10 flex flex-col items-center gap-4 shadow-2xl w-80 text-center animate-in zoom-in duration-300">
          <div className="w-20 h-20 bg-green-50 rounded-full flex items-center justify-center mb-2">
            <CheckCircle2 size={48} className="text-green-500" strokeWidth={1.5} />
          </div>
          <div>
            <p className="text-xl font-black text-[var(--sf-text)]">Payment Successful</p>
            <p className="text-sm text-gray-500 mt-1">Transaction completed</p>
          </div>
          {method === 'cash' && change > 0 && (
            <div className="mt-2 p-4 bg-gray-50 rounded-2xl w-full">
              <p className="text-xs text-gray-400 font-bold uppercase tracking-widest mb-1">Return Change</p>
              <p className="text-2xl font-black text-[var(--sf-orange)]">{formatCurrency(change)}</p>
            </div>
          )}
        </div>
      </Overlay>
    )
  }

  return (
    <Overlay>
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-300">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100">
          <h2 className="text-lg font-bold text-[var(--sf-text)]">Finalize Sale</h2>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100 transition-colors text-gray-400">
            <X size={20} />
          </button>
        </div>

        <div className="p-6 space-y-6">

          {/* Amount due */}
          <div className="bg-[var(--sf-blue)] rounded-2xl px-6 py-5 text-center shadow-inner relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full -mr-16 -mt-16" />
            <p className="text-white/60 text-xs uppercase tracking-widest font-bold mb-1">Total Amount Due</p>
            <p className="text-4xl font-black text-white">{formatCurrency(total)}</p>
          </div>

          {/* Payment method selector */}
          <div className="grid grid-cols-3 gap-3">
            {METHODS.map(m => (
              <button
                key={m.id}
                onClick={() => {
                  setMethod(m.id)
                  if (status === 'idle') setStatus('idle')
                }}
                disabled={status === 'processing'}
                className={cn(
                  'flex flex-col items-center gap-2 py-4 rounded-2xl border-2 transition-all text-xs font-bold',
                  method === m.id
                    ? 'border-[var(--sf-orange)] bg-orange-50 text-[var(--sf-orange)]'
                    : 'border-gray-50 bg-gray-50/50 text-gray-400 hover:border-gray-100 hover:bg-gray-100'
                )}
              >
                <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center text-white shadow-sm', m.color)}>
                  <m.icon size={20} />
                </div>
                {m.label}
              </button>
            ))}
          </div>

          <div className="min-h-[180px] flex flex-col justify-center">
            {/* Cash input */}
            {method === 'cash' && (
              <div className="space-y-4 animate-in fade-in slide-in-from-top-2">
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Cash Received</label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-gray-400 text-lg">Ksh</span>
                    <input
                      type="number"
                      min="0"
                      placeholder="0.00"
                      value={cashInput}
                      onChange={e => setCashInput(e.target.value)}
                      className="w-full pl-14 pr-4 py-4 text-2xl font-black border-2 border-gray-100 rounded-2xl focus:border-[var(--sf-orange)] focus:ring-4 focus:ring-orange-500/5 outline-none text-[var(--sf-text)] transition-all"
                      autoFocus
                    />
                  </div>
                </div>

                {/* Quick cash buttons */}
                <div className="grid grid-cols-3 gap-2">
                  {QUICK_CASH.filter(v => v >= total || v === 50 || v === 100).slice(0, 6).map(val => (
                    <button
                      key={val}
                      onClick={() => setCashInput(String(val))}
                      className="py-2.5 text-xs font-bold rounded-xl bg-gray-50 hover:bg-[var(--sf-orange)]/10 hover:text-[var(--sf-orange)] transition-colors border border-gray-100"
                    >
                      {val.toLocaleString()}
                    </button>
                  ))}
                </div>

                {/* Change */}
                {cashReceived > 0 && (
                  <div className={cn(
                    'flex justify-between items-center px-4 py-3 rounded-xl text-sm font-bold',
                    isCashValid ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'
                  )}>
                    <span className="flex items-center gap-2">
                      {isCashValid ? 'Change Due' : 'Insufficient Amount'}
                    </span>
                    {isCashValid && <span className="text-lg font-black">{formatCurrency(change)}</span>}
                  </div>
                )}
              </div>
            )}

            {/* M-Pesa Input */}
            {method === 'mpesa' && (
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
                  <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">M-Pesa Number</label>
                  <div className="relative group">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-gray-400 group-focus-within:text-[#43b02a] transition-colors">
                      <Phone size={18} />
                    </div>
                    <input
                      type="tel"
                      placeholder="07XX XXX XXX"
                      value={phone}
                      onChange={e => setPhone(e.target.value)}
                      disabled={status === 'processing'}
                      className="block w-full pl-11 pr-4 py-4 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-[#43b02a] focus:ring-4 focus:ring-[#43b02a]/5 transition-all outline-none text-lg font-bold text-gray-800 placeholder:text-gray-300"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Card Info */}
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

          {/* Confirm */}
          <button
            onClick={handleConfirm}
            disabled={!canConfirm || status === 'processing'}
            className={cn(
              'w-full py-4 rounded-2xl shadow-xl transition-all flex items-center justify-center gap-3 text-sm font-black uppercase tracking-widest',
              status === 'processing' 
                ? 'bg-gray-100 text-gray-400 cursor-not-allowed'
                : method === 'mpesa'
                  ? 'bg-[#43b02a] hover:bg-[#389122] text-white shadow-[#43b02a]/20'
                  : 'bg-[var(--sf-orange)] hover:bg-[#d95316] text-white shadow-orange-200'
            )}
          >
            {status === 'processing' ? (
              <>
                <Loader2 size={20} className="animate-spin" />
                Processing STK Push...
              </>
            ) : method === 'mpesa' ? (
              'Initiate STK Push'
            ) : (
              'Complete Payment'
            )}
          </button>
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
