import { useState } from 'react'
import { X, Banknote, Loader2, CheckCircle2 } from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'
import type { Sale } from '@/types'
import api from '@/lib/api'

interface Props {
  sale: Sale
  onClose: () => void
  onSuccess: () => void
}

export default function PaymentRecordModal({ sale, onClose, onSuccess }: Props) {
  const [amount, setAmount] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  const balance = Number(sale.balanceDue)
  const paymentAmount = parseFloat(amount) || 0
  const isValid = paymentAmount > 0 && paymentAmount <= balance

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!isValid) return

    setLoading(true)
    setError('')
    try {
      await api.post(`/sales/${sale.id}/payments`, { amount: paymentAmount })
      setSuccess(true)
      setTimeout(onSuccess, 1500)
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to record payment')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden animate-in zoom-in duration-200">
        
        <div className="px-6 py-4 border-b border-gray-50 flex items-center justify-between bg-gray-50/50">
          <h3 className="font-bold text-[var(--sf-text)]">Record Payment</h3>
          <button onClick={onClose} className="p-1 hover:bg-gray-200 rounded-lg transition-colors text-gray-400">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-6">
          {success ? (
            <div className="flex flex-col items-center py-6 text-center animate-in fade-in zoom-in">
              <div className="w-16 h-16 bg-green-50 rounded-full flex items-center justify-center mb-4">
                <CheckCircle2 size={32} className="text-green-500" />
              </div>
              <p className="font-bold text-gray-800">Payment Recorded!</p>
              <p className="text-xs text-gray-500 mt-1">Updating order status...</p>
            </div>
          ) : (
            <>
              <div className="bg-orange-50 border border-orange-100 rounded-2xl p-4 text-center">
                <p className="text-[10px] text-orange-400 font-bold uppercase tracking-widest mb-1">Balance Due</p>
                <p className="text-3xl font-black text-orange-600">{formatCurrency(balance)}</p>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-widest ml-1">Payment Amount</label>
                <div className="relative">
                  <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-gray-400">Ksh</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    max={balance}
                    value={amount}
                    onChange={e => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full pl-14 pr-4 py-3.5 bg-gray-50 border-2 border-transparent rounded-xl focus:bg-white focus:border-[var(--sf-orange)] outline-none font-bold text-lg transition-all"
                    autoFocus
                  />
                </div>
                {paymentAmount > balance && (
                  <p className="text-[10px] text-red-500 font-bold mt-1 ml-1">Cannot exceed balance</p>
                )}
              </div>

              {error && (
                <p className="text-xs text-red-500 bg-red-50 p-3 rounded-lg border border-red-100">{error}</p>
              )}

              <button
                type="submit"
                disabled={!isValid || loading}
                className="w-full bg-[var(--sf-orange)] hover:bg-[#d95316] text-white font-black py-4 rounded-xl shadow-lg shadow-orange-100 transition-all disabled:opacity-40 disabled:shadow-none flex items-center justify-center gap-2 uppercase tracking-widest text-xs"
              >
                {loading ? <Loader2 size={16} className="animate-spin" /> : <Banknote size={16} />}
                Confirm Payment
              </button>
            </>
          )}
        </form>
      </div>
    </div>
  )
}
