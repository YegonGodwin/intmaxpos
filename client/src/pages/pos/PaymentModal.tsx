import { useState } from 'react'
import { X, Banknote, CreditCard, Smartphone, CheckCircle2 } from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'

type PaymentMethod = 'cash' | 'card' | 'gcash' | 'maya'

interface Props {
  total: number
  onClose: () => void
  onComplete: () => void
}

const QUICK_CASH = [20, 50, 100, 200, 500, 1000]

const METHODS: { id: PaymentMethod; label: string; icon: React.ElementType; color: string }[] = [
  { id: 'cash',  label: 'Cash',  icon: Banknote,    color: 'bg-green-500'  },
  { id: 'card',  label: 'Card',  icon: CreditCard,  color: 'bg-blue-600'   },
  { id: 'gcash', label: 'GCash', icon: Smartphone,  color: 'bg-blue-500'   },
  { id: 'maya',  label: 'Maya',  icon: Smartphone,  color: 'bg-emerald-500'},
]

export default function PaymentModal({ total, onClose, onComplete }: Props) {
  const [method, setMethod]       = useState<PaymentMethod>('cash')
  const [cashInput, setCashInput] = useState('')
  const [done, setDone]           = useState(false)

  const cashReceived = parseFloat(cashInput) || 0
  const change       = Math.max(0, cashReceived - total)
  const cashValid    = method !== 'cash' || cashReceived >= total

  const handleConfirm = () => {
    if (!cashValid) return
    setDone(true)
    setTimeout(() => onComplete(), 1500)
  }

  if (done) {
    return (
      <Overlay>
        <div className="bg-white rounded-3xl p-10 flex flex-col items-center gap-4 shadow-2xl w-80">
          <CheckCircle2 size={64} className="text-green-500" strokeWidth={1.5} />
          <p className="text-xl font-bold text-[var(--sf-text)]">Payment Complete</p>
          {method === 'cash' && change > 0 && (
            <div className="text-center">
              <p className="text-sm text-gray-500">Change</p>
              <p className="text-3xl font-black text-[var(--sf-orange)]">{formatCurrency(change)}</p>
            </div>
          )}
        </div>
      </Overlay>
    )
  }

  return (
    <Overlay>
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden">

        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100">
          <h2 className="text-lg font-bold text-[var(--sf-text)]">Payment</h2>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-gray-100 transition-colors text-gray-400">
            <X size={20} />
          </button>
        </div>

        <div className="p-6 space-y-6">

          {/* Amount due */}
          <div className="bg-[var(--sf-blue)] rounded-2xl px-6 py-5 text-center">
            <p className="text-white/60 text-xs uppercase tracking-widest font-semibold mb-1">Amount Due</p>
            <p className="text-4xl font-black text-white">{formatCurrency(total)}</p>
          </div>

          {/* Payment method selector */}
          <div className="grid grid-cols-4 gap-2">
            {METHODS.map(m => (
              <button
                key={m.id}
                onClick={() => setMethod(m.id)}
                className={cn(
                  'flex flex-col items-center gap-2 py-3 rounded-xl border-2 transition-all text-xs font-semibold',
                  method === m.id
                    ? 'border-[var(--sf-orange)] bg-[var(--sf-orange)]/5 text-[var(--sf-orange)]'
                    : 'border-gray-100 text-gray-500 hover:border-gray-200'
                )}
              >
                <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center text-white', m.color)}>
                  <m.icon size={16} />
                </div>
                {m.label}
              </button>
            ))}
          </div>

          {/* Cash input */}
          {method === 'cash' && (
            <div className="space-y-3">
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Cash Received</label>
              <input
                type="number"
                min="0"
                placeholder="0.00"
                value={cashInput}
                onChange={e => setCashInput(e.target.value)}
                className="w-full px-4 py-3 text-2xl font-bold border-2 border-gray-200 rounded-xl focus:border-[var(--sf-orange)] outline-none text-[var(--sf-text)] transition"
                autoFocus
              />

              {/* Quick cash buttons */}
              <div className="grid grid-cols-3 gap-2">
                {QUICK_CASH.filter(v => v >= total || v === 20 || v === 50).slice(0, 6).map(val => (
                  <button
                    key={val}
                    onClick={() => setCashInput(String(val))}
                    className="py-2 text-xs font-semibold rounded-lg bg-gray-50 hover:bg-[var(--sf-orange)]/10 hover:text-[var(--sf-orange)] transition-colors border border-gray-100"
                  >
                    Ksh {val.toLocaleString()}
                  </button>
                ))}
              </div>

              {/* Change */}
              {cashReceived > 0 && (
                <div className={cn(
                  'flex justify-between items-center px-4 py-3 rounded-xl text-sm font-semibold',
                  cashValid ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'
                )}>
                  <span>{cashValid ? 'Change' : 'Insufficient amount'}</span>
                  {cashValid && <span className="text-lg font-black">{formatCurrency(change)}</span>}
                </div>
              )}
            </div>
          )}

          {/* Non-cash instruction */}
          {method !== 'cash' && (
            <div className="bg-gray-50 rounded-xl px-5 py-4 text-center text-sm text-gray-500">
              Present QR code or tap card to complete payment of{' '}
              <span className="font-bold text-[var(--sf-text)]">{formatCurrency(total)}</span>
            </div>
          )}

          {/* Confirm */}
          <button
            onClick={handleConfirm}
            disabled={!cashValid}
            className="w-full bg-[var(--sf-orange)] hover:bg-[#d95316] active:scale-[0.98] text-white font-bold py-4 rounded-xl shadow-lg shadow-orange-200 transition-all disabled:opacity-40 disabled:shadow-none disabled:cursor-not-allowed text-sm uppercase tracking-widest"
          >
            Confirm Payment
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
