import { useState } from 'react'
import { Landmark, ArrowRight, AlertCircle, Loader2 } from 'lucide-react'
import { useShiftStore } from '@/store/shiftStore'
import { useAuthStore } from '@/store/authStore'
import { formatCurrency } from '@/lib/utils'

interface Props {
  isOpen: boolean
  onSuccess?: () => void
}

const FLOAT_PRESETS = [0, 1000, 2000, 3000, 5000, 10000]

export default function OpenShiftModal({ isOpen, onSuccess }: Props) {
  const { openShift, loading } = useShiftStore()
  const { activeBranchId, activeBranchName } = useAuthStore()

  const [floatAmount, setFloatAmount] = useState('0')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')

  if (!isOpen) return null

  const handleOpen = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    const num = parseFloat(floatAmount)
    if (isNaN(num) || num < 0) {
      setError('Please enter a valid opening float amount')
      return
    }

    try {
      await openShift(num, notes.trim() || undefined, activeBranchId || undefined)
      onSuccess?.()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to open shift')
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl p-6 sm:p-8 w-full max-w-md shadow-2xl border border-gray-100 flex flex-col gap-6 animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 shadow-xs border border-emerald-100">
            <Landmark size={28} />
          </div>
          <div>
            <h2 className="text-xl font-black text-gray-900 tracking-tight">Open Register Shift</h2>
            <p className="text-xs text-gray-500 font-medium mt-0.5">
              Branch: <span className="text-emerald-700 font-bold">{activeBranchName || 'Default Branch'}</span>
            </p>
          </div>
        </div>

        {error && (
          <div className="p-3.5 bg-red-50 text-red-700 text-xs font-semibold rounded-xl flex items-center gap-2 border border-red-200">
            <AlertCircle size={16} className="shrink-0 text-red-500" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleOpen} className="flex flex-col gap-5">
          {/* Float input */}
          <div className="flex flex-col gap-2">
            <label className="text-xs font-bold uppercase tracking-wider text-gray-500">
              Starting Cash Float (Drawer Opening)
            </label>
            <div className="relative">
              <input
                type="number"
                min="0"
                step="any"
                required
                value={floatAmount}
                onChange={(e) => setFloatAmount(e.target.value)}
                placeholder="0.00"
                className="w-full pl-4 pr-4 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl font-black text-2xl text-gray-900 focus:bg-white focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 transition-all outline-hidden text-center"
                autoFocus
              />
            </div>

            {/* Quick Presets */}
            <div className="flex flex-wrap gap-1.5 mt-1 justify-center">
              {FLOAT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setFloatAmount(String(preset))}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    parseFloat(floatAmount) === preset
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                  }`}
                >
                  {preset === 0 ? 'Zero Float' : formatCurrency(preset)}
                </button>
              ))}
            </div>
          </div>

          {/* Notes */}
          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-bold uppercase tracking-wider text-gray-500">
              Shift Opening Notes <span className="font-normal text-gray-400">(Optional)</span>
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Morning Shift - Till 1"
              className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-800 focus:bg-white focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all outline-hidden"
            />
          </div>

          {/* Action button */}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-4 px-6 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-base shadow-lg shadow-emerald-600/20 flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer"
          >
            {loading ? (
              <>
                <Loader2 size={20} className="animate-spin" />
                <span>Opening Register...</span>
              </>
            ) : (
              <>
                <span>Start Shift & Open Register</span>
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  )
}
