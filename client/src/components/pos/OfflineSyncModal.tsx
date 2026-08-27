import { useState } from 'react'
import {
  Wifi, WifiOff, RefreshCw, CheckCircle2, AlertCircle,
  Clock, Trash2, X, DownloadCloud, Database,
  ArrowRight, ShieldCheck, Receipt, Loader2, ChevronRight
} from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'
import { useOfflineStore } from '@/store/offlineStore'
import type { OfflineSaleQueueItem } from '@/lib/offlineDb'
import ReceiptModal from '@/components/pos/ReceiptModal'
import api from '@/lib/api'

interface Props {
  isOpen: boolean
  onClose: () => void
  onRefreshCatalog?: () => Promise<void>
}

export default function OfflineSyncModal({ isOpen, onClose, onRefreshCatalog }: Props) {
  const {
    isOnline,
    isSyncing,
    pendingCount,
    lastSyncTime,
    cachedProductCount,
    cachedCustomerCount,
    syncError,
    queue,
    syncPendingSales,
    deleteQueuedSale,
    clearCompletedSales,
    checkConnectivity
  } = useOfflineStore()

  const [refreshingCatalog, setRefreshingCatalog] = useState(false)
  const [syncFeedback, setSyncFeedback] = useState<string | null>(null)
  const [selectedReceiptSale, setSelectedReceiptSale] = useState<any | null>(null)

  if (!isOpen) return null

  const handleManualSync = async () => {
    setSyncFeedback(null)
    const res = await syncPendingSales()
    if (res.success > 0 || res.failed > 0) {
      setSyncFeedback(`Sync finished: ${res.success} synced successfully, ${res.failed} failed.`)
    } else {
      setSyncFeedback('All offline records are up to date.')
    }
    setTimeout(() => setSyncFeedback(null), 4000)
  }

  const handleForceRefreshCatalog = async () => {
    setRefreshingCatalog(true)
    try {
      if (onRefreshCatalog) {
        await onRefreshCatalog()
      } else {
        const { data } = await api.get('/products', { params: { limit: 500, posMode: 'true' } })
        const { cacheCatalog } = useOfflineStore.getState()
        await cacheCatalog(data.products || [])
      }
      setSyncFeedback('Local product catalog cache updated successfully!')
      setTimeout(() => setSyncFeedback(null), 3000)
    } catch (err: any) {
      console.error(err)
      setSyncFeedback('Failed to refresh catalog. Check server connection.')
    } finally {
      setRefreshingCatalog(false)
    }
  }

  const hasSyncedItems = queue.some(i => i.status === 'synced')

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl p-6 w-full max-w-2xl shadow-2xl border border-gray-100 flex flex-col gap-4 animate-in zoom-in-95 duration-200 max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className={cn(
              'w-10 h-10 rounded-2xl flex items-center justify-center shadow-xs',
              isOnline ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 'bg-red-50 text-red-600 border border-red-100'
            )}>
              {isOnline ? <Wifi size={20} /> : <WifiOff size={20} />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black text-gray-900">Offline Resilience & Sync</h3>
                <span className={cn(
                  'text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider',
                  isOnline ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
                )}>
                  {isOnline ? 'Connected' : 'Offline Mode'}
                </span>
              </div>
              <p className="text-xs text-gray-400">IndexedDB Local Storage & Server Replay Queue</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center cursor-pointer transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Sync Feedback Toast */}
        {syncFeedback && (
          <div className="p-3 bg-blue-50 text-blue-800 border border-blue-200 rounded-2xl text-xs font-bold flex items-center gap-2">
            <CheckCircle2 size={16} className="text-blue-600 shrink-0" />
            <span>{syncFeedback}</span>
          </div>
        )}

        {syncError && (
          <div className="p-3 bg-amber-50 text-amber-800 border border-amber-200 rounded-2xl text-xs font-bold flex items-center gap-2">
            <AlertCircle size={16} className="text-amber-600 shrink-0" />
            <span>{syncError}</span>
          </div>
        )}

        {/* Overview Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="bg-gray-50/80 rounded-2xl p-3.5 border border-gray-100">
            <div className="flex items-center justify-between text-gray-400 mb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider">Pending Sync</span>
              <Clock size={13} className="text-[var(--sf-orange)]" />
            </div>
            <p className="text-2xl font-black text-gray-900">{pendingCount}</p>
            <p className="text-[10px] text-gray-400 mt-0.5">Queued offline sales</p>
          </div>

          <div className="bg-gray-50/80 rounded-2xl p-3.5 border border-gray-100">
            <div className="flex items-center justify-between text-gray-400 mb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider">Local Catalog</span>
              <Database size={13} className="text-blue-500" />
            </div>
            <p className="text-2xl font-black text-gray-900">{cachedProductCount}</p>
            <p className="text-[10px] text-gray-400 mt-0.5">Products cached locally</p>
          </div>

          <div className="bg-gray-50/80 rounded-2xl p-3.5 border border-gray-100">
            <div className="flex items-center justify-between text-gray-400 mb-1">
              <span className="text-[10px] font-bold uppercase tracking-wider">Last Catalog Sync</span>
              <DownloadCloud size={13} className="text-emerald-500" />
            </div>
            <p className="text-xs font-bold text-gray-800 mt-2 truncate">
              {lastSyncTime ? new Date(lastSyncTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Never'}
            </p>
            <p className="text-[10px] text-gray-400 mt-0.5">
              {lastSyncTime ? new Date(lastSyncTime).toLocaleDateString() : 'Sync required'}
            </p>
          </div>
        </div>

        {/* Action Buttons Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2">
            <button
              onClick={handleManualSync}
              disabled={isSyncing || !isOnline || pendingCount === 0}
              className="px-4 py-2.5 bg-[var(--sf-orange)] hover:bg-[#d95316] text-white rounded-xl text-xs font-black shadow-md transition-all flex items-center gap-1.5 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              {isSyncing ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
              <span>{isSyncing ? 'Syncing Sales…' : `Sync ${pendingCount} Pending Sale${pendingCount === 1 ? '' : 's'}`}</span>
            </button>

            <button
              onClick={handleForceRefreshCatalog}
              disabled={refreshingCatalog || !isOnline}
              className="px-3.5 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition-colors flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
              title="Download fresh product and stock database from server"
            >
              {refreshingCatalog ? <Loader2 size={13} className="animate-spin" /> : <Database size={13} />}
              <span>Cache Catalog</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => checkConnectivity()}
              className="px-3 py-2 text-xs font-semibold text-gray-500 hover:text-gray-900 transition-colors"
            >
              Check Network
            </button>
            {hasSyncedItems && (
              <button
                onClick={() => clearCompletedSales()}
                className="px-3 py-2 text-xs font-semibold text-gray-400 hover:text-red-600 transition-colors"
              >
                Clear Synced History
              </button>
            )}
          </div>
        </div>

        {/* Offline Queue List */}
        <div className="flex-1 overflow-y-auto min-h-[220px] max-h-[340px] space-y-2 border border-gray-100 rounded-2xl p-2 bg-gray-50/50">
          {queue.length === 0 ? (
            <div className="h-44 flex flex-col items-center justify-center text-gray-300 gap-2">
              <Database size={36} strokeWidth={1.2} />
              <p className="text-xs font-bold text-gray-500">Sync Queue is Empty</p>
              <p className="text-[10px] text-gray-400">All transactions are synchronized with the central database</p>
            </div>
          ) : (
            queue.map(item => {
              const timeStr = new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
              const dateStr = new Date(item.createdAt).toLocaleDateString()

              return (
                <div
                  key={item.idempotencyKey}
                  className="bg-white rounded-xl p-3.5 border border-gray-100 shadow-2xs flex flex-col gap-2 transition-all hover:border-gray-200"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-black text-gray-800">{item.offlineReceiptNo}</span>
                      <span className={cn(
                        'text-[9px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider',
                        item.status === 'synced' ? 'bg-emerald-100 text-emerald-800' :
                        item.status === 'syncing' ? 'bg-blue-100 text-blue-800 animate-pulse' :
                        item.status === 'failed' ? 'bg-red-100 text-red-800' :
                        'bg-amber-100 text-amber-800'
                      )}>
                        {item.status === 'synced' ? 'Synced to Server' :
                         item.status === 'syncing' ? 'Syncing…' :
                         item.status === 'failed' ? 'Failed' : 'Pending Server Sync'}
                      </span>
                      <span className="text-[10px] text-gray-400">{timeStr}, {dateStr}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-sm font-black text-gray-900">{formatCurrency(item.total)}</span>
                      {item.status !== 'syncing' && (
                        <button
                          onClick={() => deleteQueuedSale(item.idempotencyKey)}
                          className="p-1 text-gray-300 hover:text-red-500 rounded transition-colors"
                          title="Delete from local queue"
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs text-gray-500 pt-1 border-t border-gray-50">
                    <div className="flex items-center gap-3">
                      <span>Payment: <b className="capitalize text-gray-700">{item.paymentMethod}</b></span>
                      <span>Items: <b className="text-gray-700">{item.cartItems?.length || 0} lines</b></span>
                      {item.customerName && <span>Customer: <b className="text-gray-700">{item.customerName}</b></span>}
                    </div>

                    <div className="flex items-center gap-2">
                      {item.status === 'failed' && item.errorMessage && (
                        <span className="text-[10px] text-red-600 font-semibold max-w-[200px] truncate" title={item.errorMessage}>
                          Error: {item.errorMessage}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          // Construct pseudo sale for receipt preview
                          const pseudoSale = item.serverSale || {
                            id: item.offlineReceiptNo,
                            totalAmount: item.total,
                            paymentMethod: item.paymentMethod as any,
                            amountTendered: item.payload.amountTendered,
                            discountAmount: item.payload.discountValue || 0,
                            createdAt: item.createdAt,
                            status: 'completed',
                            Customer: item.customerName ? { name: item.customerName, phone: item.customerPhone } : undefined,
                            Branch: { name: item.branchName || 'Current Branch' },
                            SaleItems: item.cartItems.map((ci, idx) => ({
                              id: `ci-${idx}`,
                              productId: ci.product.id,
                              quantity: ci.quantity,
                              unitPrice: ci.customPrice ?? Number(ci.product.price),
                              totalPrice: ci.quantity * (ci.customPrice ?? Number(ci.product.price)),
                              Product: ci.product
                            }))
                          }
                          setSelectedReceiptSale(pseudoSale)
                        }}
                        className="text-[11px] font-bold text-[var(--sf-orange)] hover:underline flex items-center gap-0.5"
                      >
                        <Receipt size={12} /> View Receipt
                      </button>
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Footer info */}
        <div className="flex items-center justify-between text-[11px] text-gray-400 pt-1">
          <p>Sales made while offline are safely saved locally and replay to the database upon reconnect.</p>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-gray-900 hover:bg-black text-white rounded-xl text-xs font-bold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>

      {/* Offline Receipt Preview Modal */}
      {selectedReceiptSale && (
        <ReceiptModal
          sale={selectedReceiptSale}
          onClose={() => setSelectedReceiptSale(null)}
        />
      )}
    </div>
  )
}
