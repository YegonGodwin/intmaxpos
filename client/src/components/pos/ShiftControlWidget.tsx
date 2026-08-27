import { useState, useEffect } from 'react'
import { Landmark, ArrowDownLeft, FileText, Lock, PlusCircle, Unlock, CheckCircle2 } from 'lucide-react'
import { useShiftStore } from '@/store/shiftStore'
import { useAuthStore } from '@/store/authStore'
import { formatCurrency } from '@/lib/utils'
import OpenShiftModal from './OpenShiftModal'
import CashMovementModal from './CashMovementModal'
import XReportModal from './XReportModal'
import CloseShiftModal from './CloseShiftModal'
import ManagerOverrideModal from './ManagerOverrideModal'

export default function ShiftControlWidget() {
  const { currentShift, xReport, isActive, fetchCurrentShift } = useShiftStore()
  const { activeBranchId } = useAuthStore()

  const [showOpen, setShowOpen] = useState(false)
  const [showMovement, setShowMovement] = useState(false)
  const [showXReport, setShowXReport] = useState(false)
  const [showClose, setShowClose] = useState(false)
  const [showNoSaleModal, setShowNoSaleModal] = useState(false)
  const [drawerAlert, setDrawerAlert] = useState<string | null>(null)

  useEffect(() => {
    fetchCurrentShift(activeBranchId || undefined)
  }, [activeBranchId, fetchCurrentShift])

  const expectedCash = xReport?.expectedCash || currentShift?.expectedCash || 0

  const handleNoSaleSuccess = (result: { authorizer: { username: string }; reason: string }) => {
    setDrawerAlert(`Cash drawer opened by ${result.authorizer.username} (${result.reason})`)
    setTimeout(() => {
      setDrawerAlert(null)
    }, 4000)
  }

  return (
    <>
      {drawerAlert && (
        <div className="bg-purple-50 border border-purple-200 text-purple-800 text-xs font-bold px-4 py-2.5 rounded-2xl flex items-center gap-2 animate-in slide-in-from-top-2 duration-200 shadow-xs">
          <CheckCircle2 size={16} className="text-purple-600 shrink-0" />
          <span>{drawerAlert}</span>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {isActive && currentShift ? (
          <>
            {/* Shift Summary Info */}
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-100/80 shrink-0">
                <Landmark size={18} />
              </div>
              <div className="flex flex-col">
                <div className="flex items-center gap-2">
                  <span className="flex h-2 w-2 relative">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                  </span>
                  <span className="text-xs font-black text-gray-900 tracking-tight">{currentShift.shiftNumber}</span>
                </div>
                <div className="text-[11px] text-gray-500 font-medium">
                  Drawer Float: <span className="font-bold text-gray-700">{formatCurrency(expectedCash)}</span>
                </div>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="flex items-center gap-1.5 ml-auto flex-wrap">
              <button
                type="button"
                onClick={() => setShowNoSaleModal(true)}
                className="px-3 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold text-xs flex items-center gap-1.5 transition-colors border border-purple-100/80 cursor-pointer"
                title="Open Cash Drawer without Sale (Manager PIN required)"
              >
                <Unlock size={13} className="text-purple-600" />
                <span className="hidden sm:inline">No-Sale Drawer</span>
              </button>

              <button
                type="button"
                onClick={() => setShowMovement(true)}
                className="px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Cash In / Cash Out"
              >
                <ArrowDownLeft size={14} className="text-gray-500" />
                <span className="hidden sm:inline">Cash In/Out</span>
              </button>

              <button
                type="button"
                onClick={() => setShowXReport(true)}
                className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs flex items-center gap-1.5 transition-colors border border-blue-100/60 cursor-pointer"
                title="View Mid-Shift X-Report"
              >
                <FileText size={14} />
                <span className="hidden sm:inline">X-Report</span>
              </button>

              <button
                type="button"
                onClick={() => setShowClose(true)}
                className="px-3 py-1.5 rounded-xl bg-gray-900 hover:bg-black text-white font-bold text-xs flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
                title="Close Shift & Z-Report"
              >
                <Lock size={13} />
                <span>Close Till</span>
              </button>
            </div>
          </>
        ) : (
          <div className="w-full flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-200/60 shrink-0">
                <Lock size={16} />
              </div>
              <div>
                <p className="text-xs font-bold text-gray-800">Register Closed</p>
                <p className="text-[11px] text-gray-500">Open a till session to audit your cash drawer</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowOpen(true)}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 transition-all shadow-xs cursor-pointer ml-auto"
            >
              <PlusCircle size={15} />
              <span>Open Register</span>
            </button>
          </div>
        )}
      </div>

      {/* Modals */}
      <OpenShiftModal isOpen={showOpen} onSuccess={() => setShowOpen(false)} />
      <CashMovementModal isOpen={showMovement} onClose={() => setShowMovement(false)} />
      <XReportModal isOpen={showXReport} onClose={() => setShowXReport(false)} />
      <CloseShiftModal isOpen={showClose} onClose={() => setShowClose(false)} />
      <ManagerOverrideModal
        isOpen={showNoSaleModal}
        action="NO_SALE_DRAWER_OPEN"
        title="Authorize No-Sale Drawer Opening"
        description="Physical cash drawer opening without a sale requires manager authorization."
        onClose={() => setShowNoSaleModal(false)}
        onSuccess={handleNoSaleSuccess}
      />
    </>
  )
}
