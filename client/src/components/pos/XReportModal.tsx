import { useRef } from 'react'
import { Printer, X, FileText } from 'lucide-react'
import { useShiftStore } from '@/store/shiftStore'
import { formatCurrency } from '@/lib/utils'

interface Props {
  isOpen: boolean
  onClose: () => void
}

export default function XReportModal({ isOpen, onClose }: Props) {
  const { xReport } = useShiftStore()
  const printRef = useRef<HTMLDivElement>(null)

  if (!isOpen || !xReport) return null

  const handlePrint = () => {
    window.print()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl p-6 sm:p-8 w-full max-w-lg shadow-2xl border border-gray-100 flex flex-col gap-6 max-h-[90vh] overflow-y-auto animate-in zoom-in-95 duration-200">
        
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 border border-blue-100">
              <FileText size={24} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black text-gray-900 tracking-tight">X-Report (Interim Reading)</h2>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-blue-100 text-blue-800">
                  Mid-Shift
                </span>
              </div>
              <p className="text-xs text-gray-500 font-medium mt-0.5">
                Shift: <span className="font-bold text-gray-800">{xReport.shiftNumber}</span>
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Printable Area */}
        <div ref={printRef} className="bg-gray-50 p-6 rounded-2xl border border-gray-200 flex flex-col gap-4 font-mono text-xs text-gray-800">
          
          <div className="text-center pb-3 border-b border-dashed border-gray-300">
            <p className="text-sm font-black text-gray-900">INTMAX POS — X-REPORT</p>
            <p className="text-[11px] text-gray-500">Interim Till Financial Summary</p>
            <p className="text-[10px] text-gray-400 mt-1">Generated: {new Date().toLocaleString()}</p>
          </div>

          <div className="flex flex-col gap-1 pb-3 border-b border-dashed border-gray-300">
            <div className="flex justify-between">
              <span className="text-gray-500">Shift #</span>
              <span className="font-bold text-gray-900">{xReport.shiftNumber}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Opened At</span>
              <span>{new Date(xReport.openedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Branch</span>
              <span>{xReport.branchName || 'Main'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">Cashier</span>
              <span>{xReport.openedBy || 'Current User'}</span>
            </div>
          </div>

          {/* Sales Breakdown */}
          <div className="flex flex-col gap-1.5 pb-3 border-b border-dashed border-gray-300">
            <p className="font-bold uppercase tracking-wider text-gray-500 mb-1">Sales by Tender</p>
            <div className="flex justify-between">
              <span>Cash Sales:</span>
              <span className="font-bold">{formatCurrency(xReport.cashSalesAmount)}</span>
            </div>
            <div className="flex justify-between">
              <span>M-Pesa Sales:</span>
              <span className="font-bold">{formatCurrency(xReport.mpesaSalesAmount)}</span>
            </div>
            <div className="flex justify-between">
              <span>Card Sales:</span>
              <span className="font-bold">{formatCurrency(xReport.cardSalesAmount)}</span>
            </div>
            <div className="flex justify-between">
              <span>Credit Sales:</span>
              <span className="font-bold">{formatCurrency(xReport.creditSalesAmount)}</span>
            </div>
            {xReport.otherSalesAmount > 0 && (
              <div className="flex justify-between">
                <span>Other Sales:</span>
                <span className="font-bold">{formatCurrency(xReport.otherSalesAmount)}</span>
              </div>
            )}
            <div className="flex justify-between pt-1 border-t border-gray-200 font-black text-gray-900 text-sm">
              <span>Gross Sales ({xReport.salesCount} txns):</span>
              <span>{formatCurrency(xReport.totalSalesAmount)}</span>
            </div>
          </div>

          {/* Cash Drawer Flow */}
          <div className="flex flex-col gap-1.5 pb-3 border-b border-dashed border-gray-300">
            <p className="font-bold uppercase tracking-wider text-gray-500 mb-1">Cash Drawer Reconciliation</p>
            <div className="flex justify-between">
              <span>(+) Starting Float:</span>
              <span>{formatCurrency(xReport.openingFloat)}</span>
            </div>
            <div className="flex justify-between">
              <span>(+) Cash Tendered:</span>
              <span>{formatCurrency(xReport.cashSalesAmount)}</span>
            </div>
            <div className="flex justify-between text-emerald-700">
              <span>(+) Cash In (Paid In):</span>
              <span>{formatCurrency(xReport.paidInAmount)}</span>
            </div>
            <div className="flex justify-between text-amber-700">
              <span>(-) Cash Out (Paid Out):</span>
              <span>-{formatCurrency(xReport.paidOutAmount)}</span>
            </div>
          </div>

          {/* Current Drawer Target */}
          <div className="flex justify-between items-center p-3 bg-emerald-100/60 rounded-xl text-emerald-950 font-black text-sm">
            <span>Expected Cash in Drawer:</span>
            <span className="text-base">{formatCurrency(xReport.expectedCash)}</span>
          </div>

        </div>

        {/* Action Buttons */}
        <div className="flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3 px-4 rounded-xl border border-gray-200 text-gray-700 font-bold text-xs hover:bg-gray-50 transition-colors cursor-pointer"
          >
            Close Window
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="flex-1 py-3 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md shadow-blue-600/20 flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <Printer size={16} />
            <span>Print X-Report</span>
          </button>
        </div>

      </div>
    </div>
  )
}
