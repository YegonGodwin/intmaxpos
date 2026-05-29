import { useState, useMemo, useEffect, useCallback } from 'react'
import {
  Search, Download, ChevronRight, Printer,
  RotateCcw, CheckCircle2, Clock, XCircle,
  AlertCircle, X, Banknote, CreditCard, Smartphone,
  TrendingUp, ShoppingBag, RefreshCw, Loader2, FileText, Users,
} from 'lucide-react'
import { cn, formatCurrency, formatDate } from '@/lib/utils'
import type { Sale } from '@/types'
import api from '@/lib/api'
import { useAuthStore } from '@/store/authStore'
import InvoiceModal from '@/components/orders/InvoiceModal'
import ReceiptModal from '@/components/pos/ReceiptModal'
import PaymentRecordModal from '@/components/orders/PaymentRecordModal'

const STATUS_CONFIG = {
  completed:      { bg: 'bg-green-50',  text: 'text-green-700',  icon: CheckCircle2 },
  partially_paid: { bg: 'bg-blue-50',   text: 'text-blue-700',   icon: Clock        },
  unpaid:         { bg: 'bg-red-50',    text: 'text-red-700',    icon: AlertCircle  },
  refunded:       { bg: 'bg-amber-50',  text: 'text-amber-700',  icon: RefreshCw    },
  cancelled:      { bg: 'bg-red-50',    text: 'text-red-600',    icon: XCircle      },
  pending:        { bg: 'bg-gray-100',  text: 'text-gray-600',   icon: Clock        },
}

const PAYMENT_CONFIG: Record<string, { icon: React.ElementType; label: string }> = {
  cash:    { icon: Banknote,   label: 'Cash'   },
  card:    { icon: CreditCard, label: 'Card'   },
  'm-pesa':{ icon: Smartphone, label: 'M-Pesa' },
  credit:  { icon: Users,      label: 'On Credit' },
  other:   { icon: Banknote,   label: 'Other'  },
}

type StatusFilter = 'all' | 'completed' | 'partially_paid' | 'unpaid' | 'refunded' | 'cancelled'

export default function OrdersPage() {
  const { activeBranchId } = useAuthStore()
  const [sales, setSales]                 = useState<Sale[]>([])
  const [loading, setLoading]             = useState(true)
  const [search, setSearch]               = useState('')
  const [statusFilter, setStatusFilter]   = useState<StatusFilter>('all')
  const [selectedOrder, setSelectedOrder] = useState<Sale | null>(null)
  const [refunding, setRefunding]         = useState(false)
  const [invoiceSaleId, setInvoiceSaleId] = useState<string | null>(null)
  const [receiptSale, setReceiptSale]     = useState<Sale | null>(null)
  const [recordPaymentSale, setRecordPaymentSale] = useState<Sale | null>(null)

  const fetchSales = useCallback(async () => {
    setLoading(true)
    try {
      const params: any = { limit: 200 }
      if (activeBranchId) params.branchId = activeBranchId
      const { data } = await api.get('/sales', { params })
      setSales(data.sales)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [activeBranchId])

  useEffect(() => { fetchSales() }, [fetchSales])

  const filtered = useMemo(() =>
    sales.filter(o => {
      const cashier = o.User?.username ?? ''
      const matchSearch = o.id.toLowerCase().includes(search.toLowerCase()) ||
                          cashier.toLowerCase().includes(search.toLowerCase())
      const matchStatus = statusFilter === 'all' || o.status === statusFilter
      return matchSearch && matchStatus
    }),
    [sales, search, statusFilter]
  )

  const stats = useMemo(() => {
    const completed = sales.filter(o => o.status === 'completed')
    return {
      revenue: completed.reduce((s, o) => s + Number(o.totalAmount), 0),
      orders:  completed.length,
      refunds: sales.filter(o => o.status === 'refunded').length,
    }
  }, [sales])

  const handleRefund = async (id: string) => {
    setRefunding(true)
    try {
      await api.patch(`/sales/${id}/refund`)
      await fetchSales()
      setSelectedOrder(prev => prev ? { ...prev, status: 'refunded' } : prev)
    } catch (err) {
      console.error(err)
    } finally {
      setRefunding(false)
    }
  }

  return (
    <div className="flex h-[calc(100vh-64px)] overflow-hidden">

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-[var(--sf-bg)]">
        <div className="px-6 pt-5 pb-4 flex flex-col gap-4">

          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold text-[var(--sf-text)]">Transaction History</h1>
            <button className="flex items-center gap-2 px-4 py-2 bg-white rounded-xl text-sm font-medium text-gray-600 border border-gray-200 hover:bg-gray-50 transition-colors">
              <Download size={16} /> Export
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <StatCard icon={TrendingUp}  iconBg="bg-green-50" iconColor="text-green-600" label="Today's Revenue"   value={formatCurrency(stats.revenue)} />
            <StatCard icon={ShoppingBag} iconBg="bg-blue-50"  iconColor="text-blue-600"  label="Completed Orders"  value={String(stats.orders)}          />
            <StatCard icon={RotateCcw}   iconBg="bg-amber-50" iconColor="text-amber-600" label="Refunds"           value={String(stats.refunds)}         />
          </div>

          <div className="flex gap-3 items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={16} />
              <input
                type="text"
                placeholder="Search by order ID or cashier…"
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2.5 bg-white rounded-xl border border-gray-200 focus:border-[var(--sf-orange)] focus:ring-2 focus:ring-[var(--sf-orange)]/20 outline-none text-sm transition"
              />
            </div>
            <div className="flex gap-1.5">
              {(['all', 'completed', 'refunded', 'cancelled'] as StatusFilter[]).map(s => (
                <button key={s} onClick={() => setStatusFilter(s)}
                  className={cn('px-3 py-2 rounded-xl text-xs font-semibold capitalize transition-all',
                    statusFilter === s ? 'bg-[var(--sf-blue)] text-white' : 'bg-white text-gray-500 border border-gray-200 hover:border-[var(--sf-blue)] hover:text-[var(--sf-blue)]'
                  )}>
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-hidden mx-6 mb-6 bg-white rounded-2xl border border-gray-100 flex flex-col">
          {loading ? (
            <div className="flex-1 flex items-center justify-center gap-3 text-gray-400">
              <Loader2 size={24} className="animate-spin" />
              <span className="text-sm">Loading transactions…</span>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto">
              <table className="w-full text-left">
                <thead className="sticky top-0 bg-gray-50 z-10 border-b border-gray-100">
                  <tr>
                    {['Order ID', 'Date & Time', 'Cashier', 'Payment', 'Items', 'Total', 'Status', ''].map(h => (
                      <th key={h} className="px-5 py-3.5 text-[10px] font-bold text-gray-400 uppercase tracking-widest whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {filtered.map(order => {
                    const s = STATUS_CONFIG[order.status] ?? STATUS_CONFIG.pending
                    const p = PAYMENT_CONFIG[order.paymentMethod] ?? PAYMENT_CONFIG.other
                    const StatusIcon  = s.icon
                    const PaymentIcon = p.icon
                    const isSelected  = selectedOrder?.id === order.id
                    return (
                      <tr key={order.id} onClick={() => setSelectedOrder(isSelected ? null : order)}
                        className={cn('group cursor-pointer transition-colors', isSelected ? 'bg-[var(--sf-orange)]/5' : 'hover:bg-gray-50/80')}>
                        <td className="px-5 py-4">
                          <span className={cn('font-bold text-sm transition-colors', isSelected ? 'text-[var(--sf-orange)]' : 'text-[var(--sf-blue)] group-hover:text-[var(--sf-orange)]')}>
                            #{order.id.slice(-8).toUpperCase()}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-sm text-gray-500 whitespace-nowrap">{formatDate(order.createdAt)}</td>
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-2">
                            <div className="w-7 h-7 rounded-full bg-[var(--sf-blue)]/10 flex items-center justify-center text-[10px] font-bold text-[var(--sf-blue)]">
                              {(order.User?.username ?? 'U')[0].toUpperCase()}
                            </div>
                            <span className="text-sm font-medium text-gray-700">{order.User?.username ?? '—'}</span>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600">
                            <PaymentIcon size={14} className="text-gray-400" />{p.label}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-sm text-gray-500">{order.SaleItems?.length ?? 0} item{(order.SaleItems?.length ?? 0) !== 1 ? 's' : ''}</td>
                        <td className="px-5 py-4"><span className="font-bold text-[var(--sf-text)]">{formatCurrency(Number(order.totalAmount))}</span></td>
                        <td className="px-5 py-4">
                          <span className={cn('inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider', s.bg, s.text)}>
                            <StatusIcon size={11} />{order.status}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-gray-300">
                          <ChevronRight size={16} className={cn('transition-transform', isSelected && 'rotate-90 text-[var(--sf-orange)]')} />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              {filtered.length === 0 && !loading && (
                <div className="py-20 flex flex-col items-center justify-center text-gray-300 gap-3">
                  <AlertCircle size={40} strokeWidth={1.2} />
                  <p className="text-sm">No transactions found</p>
                </div>
              )}
            </div>
          )}
          <div className="px-5 py-3 border-t border-gray-100 flex justify-between items-center text-xs text-gray-400 font-medium">
            <span>{filtered.length} of {sales.length} transactions</span>
          </div>
        </div>
      </div>

      <aside className={cn('shrink-0 bg-white border-l border-gray-100 flex flex-col transition-all duration-300 overflow-hidden', selectedOrder ? 'w-[360px] xl:w-[400px]' : 'w-0')}>
        {selectedOrder && (
          <OrderDetail
            order={selectedOrder}
            onClose={() => setSelectedOrder(null)}
            onRefund={handleRefund}
            refunding={refunding}
            onPrintReceipt={() => setReceiptSale(selectedOrder)}
            onViewInvoice={() => setInvoiceSaleId(selectedOrder.id)}
            onRecordPayment={() => setRecordPaymentSale(selectedOrder)}
          />
        )}
      </aside>

      {invoiceSaleId && (
        <InvoiceModal saleId={invoiceSaleId} onClose={() => setInvoiceSaleId(null)} />
      )}
      {receiptSale && (
        <ReceiptModal sale={receiptSale} onClose={() => setReceiptSale(null)} />
      )}
      {recordPaymentSale && (
        <PaymentRecordModal 
          sale={recordPaymentSale} 
          onClose={() => setRecordPaymentSale(null)} 
          onSuccess={() => { setRecordPaymentSale(null); fetchSales(); setSelectedOrder(null); }}
        />
      )}
    </div>
  )
}

function StatCard({ icon: Icon, iconBg, iconColor, label, value }: {
  icon: React.ElementType; iconBg: string; iconColor: string; label: string; value: string
}) {
  return (
    <div className="bg-white rounded-xl px-4 py-3.5 flex items-center gap-3 border border-gray-100">
      <div className={cn('w-9 h-9 rounded-lg flex items-center justify-center shrink-0', iconBg)}>
        <Icon size={18} className={iconColor} />
      </div>
      <div className="min-w-0">
        <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider truncate">{label}</p>
        <p className="text-lg font-black text-[var(--sf-text)] leading-tight">{value}</p>
      </div>
    </div>
  )
}

function OrderDetail({ order, onClose, onRefund, refunding, onPrintReceipt, onViewInvoice, onRecordPayment }: {
  order: Sale; onClose: () => void; onRefund: (id: string) => void; refunding: boolean
  onPrintReceipt: () => void; onViewInvoice: () => void; onRecordPayment: () => void
}) {
  const s = STATUS_CONFIG[order.status] ?? STATUS_CONFIG.pending
  const StatusIcon = s.icon
  const subtotal = (order.SaleItems ?? []).reduce((sum, i) => sum + Number(i.totalPrice), 0)
  const vat = subtotal * 0.16

  const isUnpaid = order.status === 'unpaid' || order.status === 'partially_paid'

  return (
    <>
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between shrink-0">
        <div>
          <p className="font-bold text-[var(--sf-text)]">#{order.id.slice(-8).toUpperCase()}</p>
          <p className="text-xs text-gray-400 mt-0.5">{formatDate(order.createdAt)}</p>
        </div>
        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 transition-colors"><X size={18} /></button>
      </div>

      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
        {isUnpaid && (
          <div className="bg-orange-50 border border-orange-100 rounded-2xl p-4 space-y-3">
            <div className="flex justify-between items-center">
              <p className="text-[10px] text-orange-400 font-bold uppercase tracking-wider">Outstanding Balance</p>
              <span className="text-lg font-black text-orange-600">{formatCurrency(Number(order.balanceDue))}</span>
            </div>
            <div className="flex justify-between text-[10px] text-orange-400 font-bold uppercase">
              <span>Paid: {formatCurrency(Number(order.paidAmount))}</span>
              <span>Total: {formatCurrency(Number(order.totalAmount))}</span>
            </div>
            <button
              onClick={onRecordPayment}
              className="w-full py-2.5 bg-orange-600 text-white rounded-xl text-xs font-bold hover:bg-orange-700 transition-colors flex items-center justify-center gap-2"
            >
              <Banknote size={14} /> Record Payment
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div className="bg-gray-50 rounded-xl p-3">
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-1">Status</p>
            <span className={cn('inline-flex items-center gap-1.5 text-xs font-bold uppercase', s.text)}>
              <StatusIcon size={13} />{order.status}
            </span>
          </div>
          <div className="bg-gray-50 rounded-xl p-3">
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-1">Cashier</p>
            <p className="text-sm font-bold text-[var(--sf-text)]">{order.User?.username ?? '—'}</p>
          </div>
          <div className="bg-gray-50 rounded-xl p-3">
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-1">Payment</p>
            <p className="text-sm font-bold text-[var(--sf-text)] uppercase">{order.paymentMethod}</p>
          </div>
          {order.Customer && (
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-1">Customer</p>
              <p className="text-sm font-bold text-[var(--sf-text)]">{order.Customer.name}</p>
            </div>
          )}
        </div>

        <div className="border-2 border-dashed border-gray-200 rounded-2xl overflow-hidden">
          <div className="bg-[var(--sf-blue)] px-5 py-3 text-center">
            <p className="text-white font-black text-sm tracking-tight">ESNA LIMITED</p>
            <p className="text-white/50 text-[10px]">Official Receipt</p>
          </div>
          <div className="px-5 py-4 space-y-2.5">
            {(order.SaleItems ?? []).map((item, i) => (
              <div key={i} className="flex justify-between items-start gap-2 text-sm">
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-[var(--sf-text)] text-xs leading-tight">{item.Product?.name ?? `Product #${item.productId}`}</p>
                  <p className="text-[10px] text-gray-400">{item.quantity} × {formatCurrency(Number(item.unitPrice))}</p>
                </div>
                <span className="font-bold text-[var(--sf-text)] text-xs shrink-0">{formatCurrency(Number(item.totalPrice))}</span>
              </div>
            ))}
          </div>
          <div className="border-t border-dashed border-gray-200 px-5 py-3 space-y-1.5">
            <div className="flex justify-between text-xs text-gray-500">
              <span>Subtotal</span><span className="font-medium">{formatCurrency(subtotal)}</span>
            </div>
            <div className="flex justify-between text-xs text-gray-500">
              <span>VAT (16%)</span><span className="font-medium">{formatCurrency(vat)}</span>
            </div>
            <div className="flex justify-between text-sm font-black text-[var(--sf-text)] pt-1.5 border-t border-gray-100">
              <span>TOTAL</span><span className="text-[var(--sf-orange)]">{formatCurrency(Number(order.totalAmount))}</span>
            </div>
            {order.amountTendered && (
              <div className="flex justify-between text-xs text-gray-500">
                <span>Tendered</span><span className="font-medium">{formatCurrency(Number(order.amountTendered))}</span>
              </div>
            )}
            {order.change && Number(order.change) > 0 && (
              <div className="flex justify-between text-xs text-green-600 font-bold">
                <span>Change</span><span>{formatCurrency(Number(order.change))}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="px-5 py-4 border-t border-gray-100 grid grid-cols-2 gap-2 shrink-0">
        <button
          onClick={onPrintReceipt}
          className="flex items-center justify-center gap-2 bg-[var(--sf-blue)] hover:bg-[#1a1e4a] text-white font-semibold py-3 rounded-xl transition-colors text-xs"
        >
          <Printer size={15} /> Print Receipt
        </button>
        <button
          onClick={onViewInvoice}
          className="flex items-center justify-center gap-2 bg-white border border-gray-200 hover:bg-gray-50 text-[var(--sf-text)] font-semibold py-3 rounded-xl transition-colors text-xs"
        >
          <FileText size={15} /> Invoice
        </button>
        <button
          onClick={() => onRefund(order.id)}
          disabled={order.status !== 'completed' || refunding}
          className="col-span-2 flex items-center justify-center gap-2 bg-white border border-gray-200 hover:bg-gray-50 text-[var(--sf-text)] font-semibold py-3 rounded-xl transition-colors text-xs disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {refunding ? <Loader2 size={14} className="animate-spin" /> : <RotateCcw size={15} />}
          Refund
        </button>
      </div>
    </>
  )
}
