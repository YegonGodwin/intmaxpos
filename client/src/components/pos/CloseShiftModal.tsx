import { useState, useRef } from 'react'
import { Landmark, AlertCircle, Loader2, CheckCircle2, Printer, ArrowRight, X } from 'lucide-react'
import { useShiftStore } from '@/store/shiftStore'
import { formatCurrency } from '@/lib/utils'
import type { ZReport } from '@/types'

interface Props {
  isOpen: boolean
  onClose: () => void
  onSuccess?: () => void
}

export default function CloseShiftModal({ isOpen, onClose, onSuccess }: Props) {
  const { closeShift, xReport, currentShift, loading } = useShiftStore()
  
  const [actualCashInput, setActualCashInput] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [zReport, setZReport] = useState<ZReport | null>(null)

  const printRef = useRef<HTMLDivElement>(null)

  if (!isOpen) return null

  const expectedCash = xReport?.expectedCash || currentShift?.expectedCash || 0
  const parsedCountedCash = parseFloat(actualCashInput)
  const difference = !isNaN(parsedCountedCash) ? parsedCountedCash - expectedCash : 0

  const handleCloseShift = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    if (isNaN(parsedCountedCash) || parsedCountedCash < 0) {
      setError('Please enter the physical cash counted in your drawer')
      return
    }

    try {
      const report = await closeShift(parsedCountedCash, notes.trim() || undefined)
      setZReport(report)
      onSuccess?.()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to close shift')
    }
  }

  const handlePrint = () => {
    window.print()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl p-6 sm:p-8 w-full max-w-lg shadow-2xl border border-gray-100 flex flex-col gap-6 max-h-[90vh] overflow-y-auto animate-in zoom-in-95 duration-200">
        
        {/* If Z-Report is completed, show the final printable settlement screen */}
        {zReport ? (
          <div className="flex flex-col gap-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0 border border-emerald-100">
                  <CheckCircle2 size={24} />
                </div>
                <div>
                  <h2 className="text-lg font-black text-gray-900 tracking-tight">Shift Closed (Z-Report)</h2>
                  <p className="text-xs text-gray-500 font-medium">Till settlement completed successfully</p>
                </div>
              </div>
              <button 
                onClick={onClose}
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Printable Z-Report */}
            <div ref={printRef} className="bg-gray-50 p-6 rounded-2xl border border-gray-200 flex flex-col gap-4 font-mono text-xs text-gray-800">
              <div className="text-center pb-3 border-b border-dashed border-gray-300">
                <p className="text-sm font-black text-gray-900">INTMAX POS — Z-REPORT</p>
                <p className="text-[11px] text-gray-500 font-bold uppercase tracking-wider">End of Shift Settlement</p>
                <p className="text-[10px] text-gray-400 mt-1">Closed: {new Date(zReport.closedAt || '').toLocaleString()}</p>
              </div>

              <div className="flex flex-col gap-1 pb-3 border-b border-dashed border-gray-300">
                <div className="flex justify-between">
                  <span className="text-gray-500">Shift #</span>
                  <span className="font-bold text-gray-900">{zReport.shiftNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Opened</span>
                  <span>{new Date(zReport.openedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Closed</span>
                  <span>{zReport.closedAt ? new Date(zReport.closedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '-'}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Cashier</span>
                  <span>{zReport.cashier || 'Current User'}</span>
                </div>
              </div>

              {/* Tender breakdown */}
              <div className="flex flex-col gap-1.5 pb-3 border-b border-dashed border-gray-300">
                <p className="font-bold uppercase tracking-wider text-gray-500 mb-1">Sales Breakdown</p>
                <div className="flex justify-between">
                  <span>Cash Sales:</span>
                  <span className="font-bold">{formatCurrency(zReport.cashSalesAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span>M-Pesa Sales:</span>
                  <span className="font-bold">{formatCurrency(zReport.mpesaSalesAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Card Sales:</span>
                  <span className="font-bold">{formatCurrency(zReport.cardSalesAmount)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Credit Sales:</span>
                  <span className="font-bold">{formatCurrency(zReport.creditSalesAmount)}</span>
                </div>
                <div className="flex justify-between pt-1 border-t border-gray-200 font-black text-gray-900 text-sm">
                  <span>Gross Sales ({zReport.salesCount} txns):</span>
                  <span>{formatCurrency(zReport.totalSalesAmount)}</span>
                </div>
              </div>

              {/* Drawer Cash Balance */}
              <div className="flex flex-col gap-1.5 pb-3 border-b border-dashed border-gray-300">
                <p className="font-bold uppercase tracking-wider text-gray-500 mb-1">Cash Reconciliation</p>
                <div className="flex justify-between">
                  <span>Opening Float:</span>
                  <span>{formatCurrency(zReport.openingFloat)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Cash Sales:</span>
                  <span>{formatCurrency(zReport.cashSalesAmount)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>(+) Cash In (Paid In):</span>
                  <span>{formatCurrency(zReport.paidInAmount)}</span>
                </div>
                <div className="flex justify-between text-amber-700">
                  <span>(-) Cash Out (Paid Out):</span>
                  <span>-{formatCurrency(zReport.paidOutAmount)}</span>
                </div>
                <div className="flex justify-between pt-1 border-t border-gray-200 font-bold">
                  <span>Expected Drawer Cash:</span>
                  <span>{formatCurrency(zReport.expectedCash)}</span>
                </div>
                <div className="flex justify-between font-black text-gray-900">
                  <span>Counted Drawer Cash:</span>
                  <span>{formatCurrency(zReport.actualCash)}</span>
                </div>
              </div>

              {/* Discrepancy Box */}
              <div className={`p-3 rounded-xl flex items-center justify-between font-black text-xs ${
                zReport.cashDifference === 0 
                  ? 'bg-emerald-100 text-emerald-900' 
                  : zReport.cashDifference > 0 
                  ? 'bg-blue-100 text-blue-900' 
                  : 'bg-red-100 text-red-900'
              }`}>
                <span>Discrepancy:</span>
                <span>{zReport.discrepancyStatus}</span>
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-3">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 py-3 px-4 rounded-xl border border-gray-200 text-gray-700 font-bold text-xs hover:bg-gray-50 transition-colors cursor-pointer"
              >
                Done
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="flex-1 py-3 px-4 rounded-xl bg-gray-900 hover:bg-black text-white font-bold text-xs shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <Printer size={16} />
                <span>Print Z-Report</span>
              </button>
            </div>
          </div>
        ) : (
          /* Step 1: Physical Cash Counting & Closure Form */
          <>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 border border-amber-100">
                  <Landmark size={24} />
                </div>
                <div>
                  <h2 className="text-lg font-black text-gray-900 tracking-tight">Close Till & Register</h2>
                  <p className="text-xs text-gray-500 font-medium">Count physical cash to finalize Z-Report</p>
                </div>
              </div>
              <button 
                onClick={onClose}
                className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {error && (
              <div className="p-3.5 bg-red-50 text-red-700 text-xs font-semibold rounded-xl flex items-center gap-2 border border-red-200">
                <AlertCircle size={16} className="shrink-0 text-red-500" />
                <span>{error}</span>
              </div>
            )}

            {/* Summary Preview */}
            <div className="p-4 bg-gray-50 rounded-2xl border border-gray-200 flex flex-col gap-2">
              <div className="flex justify-between text-xs text-gray-500">
                <span>Shift #</span>
                <span className="font-bold text-gray-900">{currentShift?.shiftNumber}</span>
              </div>
              <div className="flex justify-between text-xs text-gray-500">
                <span>Starting Float</span>
                <span className="font-bold text-gray-900">{formatCurrency(xReport?.openingFloat || currentShift?.openingFloat || 0)}</span>
              </div>
              <div className="flex justify-between text-xs text-gray-500">
                <span>Cash Sales Recorded</span>
                <span className="font-bold text-gray-900">{formatCurrency(xReport?.cashSalesAmount || 0)}</span>
              </div>
              {(xReport?.paidInAmount || 0) > 0 && (
                <div className="flex justify-between text-xs text-emerald-700 font-medium">
                  <span>(+) Paid In</span>
                  <span>{formatCurrency(xReport?.paidInAmount || 0)}</span>
                </div>
              )}
              {(xReport?.paidOutAmount || 0) > 0 && (
                <div className="flex justify-between text-xs text-amber-700 font-medium">
                  <span>(-) Paid Out</span>
                  <span>-{formatCurrency(xReport?.paidOutAmount || 0)}</span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-gray-200 text-sm font-black text-gray-900">
                <span>Expected Drawer Cash:</span>
                <span className="text-emerald-700">{formatCurrency(expectedCash)}</span>
              </div>
            </div>

            <form onSubmit={handleCloseShift} className="flex flex-col gap-5">
              {/* Actual Cash Counted */}
              <div className="flex flex-col gap-2">
                <label className="text-xs font-bold uppercase tracking-wider text-gray-600">
                  Actual Counted Physical Cash
                </label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={actualCashInput}
                  onChange={(e) => setActualCashInput(e.target.value)}
                  placeholder="Enter total counted notes & coins"
                  className="w-full px-4 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl font-black text-2xl text-gray-900 focus:bg-white focus:border-gray-900 transition-all outline-hidden text-center"
                  autoFocus
                />

                {/* Discrepancy live feedback */}
                {actualCashInput !== '' && !isNaN(parsedCountedCash) && (
                  <div className={`p-3 rounded-xl flex items-center justify-between text-xs font-bold transition-all ${
                    difference === 0 
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' 
                      : difference > 0 
                      ? 'bg-blue-50 text-blue-700 border border-blue-200' 
                      : 'bg-red-50 text-red-700 border border-red-200'
                  }`}>
                    <span>Difference:</span>
                    <span>
                      {difference === 0 
                        ? 'Exact Match (Balanced)' 
                        : difference > 0 
                        ? `Over by +${formatCurrency(difference)}` 
                        : `Short by -${formatCurrency(Math.abs(difference))}`
                      }
                    </span>
                  </div>
                )}
              </div>

              {/* Notes */}
              <div className="flex flex-col gap-1.5">
                <label className="text-xs font-bold uppercase tracking-wider text-gray-500">
                  Closing Notes / Discrepancy Reason <span className="font-normal text-gray-400">(Optional)</span>
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. End of evening shift count verified"
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-800 focus:bg-white focus:border-gray-400 transition-all outline-hidden"
                />
              </div>

              {/* Submit */}
              <button
                type="submit"
                disabled={loading}
                className="w-full py-4 px-6 rounded-2xl bg-gray-900 hover:bg-black text-white font-black text-base shadow-lg shadow-gray-900/20 flex items-center justify-center gap-2 transition-all active:scale-[0.98] disabled:opacity-50 cursor-pointer"
              >
                {loading ? (
                  <>
                    <Loader2 size={20} className="animate-spin" />
                    <span>Settling Shift...</span>
                  </>
                ) : (
                  <>
                    <span>Confirm & Generate Z-Report</span>
                    <ArrowRight size={18} />
                  </>
                )}
              </button>
            </form>
          </>
        )}

      </div>
    </div>
  )
}
