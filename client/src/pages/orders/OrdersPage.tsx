import { useState, useMemo } from 'react'
import {
  Search, Download, ChevronRight, Printer,
  RotateCcw, CheckCircle2, Clock, XCircle,
  AlertCircle, X, Banknote, CreditCard, Smartphone,
  TrendingUp, ShoppingBag, RefreshCw,
} from 'lucide-react'
import { cn, formatCurrency, formatDate } from '@/lib/utils'
import type { Order } from '@/types'

// ─── Mock Data ────────────────────────────────────────────────────────────────
const MOCK_ORDERS: Order[] = [
  {
    id: 'TRX-9821', createdAt: '2026-05-19T10:30:00Z', total: 1250.50,
    status: 'completed', paymentMethod: 'cash', cashier: 'John Doe',
    items: [
      { product: { id: '1', name: 'Fresh Milk 1L',       price: 155, category: 'Dairy',     stock: 24 }, quantity: 2, subtotal: 310   },
      { product: { id: '3', name: 'Organic Eggs (12pcs)',price: 210, category: 'Dairy',     stock: 18 }, quantity: 1, subtotal: 210   },
      { product: { id: '5', name: 'Arabica Coffee 500g', price: 850, category: 'Beverages', stock: 15 }, quantity: 1, subtotal: 850   },
    ],
  },
  {
    id: 'TRX-9820', createdAt: '2026-05-19T09:45:00Z', total: 450.00,
    status: 'completed', paymentMethod: 'gcash', cashier: 'John Doe',
    items: [
      { product: { id: '4', name: 'Cooking Oil 2L',   price: 450, category: 'Pantry', stock: 8 }, quantity: 1, subtotal: 450 },
    ],
  },
  {
    id: 'TRX-9819', createdAt: '2026-05-18T16:20:00Z', total: 890.00,
    status: 'refunded', paymentMethod: 'card', cashier: 'Jane Smith',
    items: [
      { product: { id: '6', name: 'Premium Rice 5kg',  price: 320, category: 'Pantry',    stock: 30 }, quantity: 1, subtotal: 320 },
      { product: { id: '8', name: 'Apple Juice 1.5L',  price: 125, category: 'Beverages', stock: 20 }, quantity: 2, subtotal: 250 },
      { product: { id: '2', name: 'Whole Wheat Bread', price: 65,  category: 'Bakery',    stock: 12 }, quantity: 2, subtotal: 130 },
    ],
  },
  {
    id: 'TRX-9818', createdAt: '2026-05-18T14:10:00Z', total: 2100.00,
    status: 'completed', paymentMethod: 'cash', cashier: 'Jane Smith',
    items: [
      { product: { id: '5', name: 'Arabica Coffee 500g', price: 850, category: 'Beverages', stock: 15 }, quantity: 2, subtotal: 1700 },
      { product: { id: '1', name: 'Fresh Milk 1L',       price: 155, category: 'Dairy',     stock: 24 }, quantity: 2, subtotal: 310  },
      { product: { id: '7', name: 'Canned Tuna 180g',    price: 45,  category: 'Canned Goods', stock: 50 }, quantity: 2, subtotal: 90 },
    ],
  },
  {
    id: 'TRX-9817', createdAt: '2026-05-18T11:05:00Z', total: 120.00,
    status: 'cancelled', paymentMethod: 'cash', cashier: 'John Doe',
    items: [
      { product: { id: '8', name: 'Apple Juice 1.5L', price: 125, category: 'Beverages', stock: 20 }, quantity: 1, subtotal: 120 },
    ],
  },
  {
    id: 'TRX-9816', createdAt: '2026-05-17T15:30:00Z', total: 675.00,
    status: 'completed', paymentMethod: 'maya', cashier: 'John Doe',
    items: [
      { product: { id: '6', name: 'Premium Rice 5kg', price: 320, category: 'Pantry',    stock: 30 }, quantity: 1, subtotal: 320 },
      { product: { id: '4', name: 'Cooking Oil 2L',   price: 450, category: 'Pantry',    stock: 8  }, quantity: 1, subtotal: 355 },
    ],
  },
]

// ─── Helpers ──────────────────────────────────────────────────────────────────
const STATUS_CONFIG = {
  completed: { bg: 'bg-green-50',  text: 'text-green-700',  icon: CheckCircle2 },
  refunded:  { bg: 'bg-amber-50',  text: 'text-amber-700',  icon: RefreshCw    },
  cancelled: { bg: 'bg-red-50',    text: 'text-red-600',    icon: XCircle      },
  pending:   { bg: 'bg-gray-100',  text: 'text-gray-600',   icon: Clock        },
}

const PAYMENT_CONFIG: Record<string, { icon: React.ElementType; label: string }> = {
  cash:  { icon: Banknote,   label: 'Cash'  },
  card:  { icon: CreditCard, label: 'Card'  },
  gcash: { icon: Smartphone, label: 'GCash' },
  maya:  { icon: Smartphone, label: 'Maya'  },
}

type StatusFilter = 'all' | 'completed' | 'refunded' | 'cancelled'

export default function OrdersPage() {
  const [search, setSearch]               = useState('')
  const [statusFilter, setStatusFilter]   = useState<StatusFilter>('all')
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)

  const filtered = useMemo(() =>
    MOCK_ORDERS.filter(o => {
      const matchSearch = o.id.toLowerCase().includes(search.toLowerCase()) ||
                          o.cashier.toLowerCase().includes(search.toLowerCase())
      const matchStatus = statusFilter === 'all' || o.status === statusFilter
      return matchSearch && matchStatus
    }),
    [search, statusFilter]
  )

  // Summary stats
  const stats = useMemo(() => {
    const completed = MOCK_ORDERS.filter(o => o.status === 'completed')
    return {
      revenue:  completed.reduce((s, o) => s + o.total, 0),
      orders:   completed.length,
      refunds:  MOCK_ORDERS.filter(o => o.status === 'refunded').length,
    }
  }, [])

  return (
    <div className="flex h-[calc(100vh-64px)] overflow-hidden">

      {/* ── Main panel ──────────────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-[var(--sf-bg)]">
        <div className="px-6 pt-5 pb-4 flex flex-col gap-4">

          {/* Top bar */}
          <div className="flex items-center justify-between">
            <h1 className="text-xl font-bold text-[var(--sf-text)]">Transaction History</h1>
            <button className="flex items-center gap-2 px-4 py-2 bg-white rounded-xl text-sm font-medium text-gray-600 border border-gray-200 hover:bg-gray-50 transition-colors">
              <Download size={16} />
              Export
            </button>
          </div>

          {/* Stat cards */}
          <div className="grid grid-cols-3 gap-3">
            <StatCard
              icon={TrendingUp}
              iconBg="bg-green-50"
              iconColor="text-green-600"
              label="Today's Revenue"
              value={formatCurrency(stats.revenue)}
            />
            <StatCard
              icon={ShoppingBag}
              iconBg="bg-blue-50"
              iconColor="text-blue-600"
              label="Completed Orders"
              value={String(stats.orders)}
            />
            <StatCard
              icon={RotateCcw}
              iconBg="bg-amber-50"
              iconColor="text-amber-600"
              label="Refunds"
              value={String(stats.refunds)}
            />
          </div>

          {/* Search + filters */}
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
                <button
                  key={s}
                  onClick={() => setStatusFilter(s)}
                  className={cn(
                    'px-3 py-2 rounded-xl text-xs font-semibold capitalize transition-all',
                    statusFilter === s
                      ? 'bg-[var(--sf-blue)] text-white'
                      : 'bg-white text-gray-500 border border-gray-200 hover:border-[var(--sf-blue)] hover:text-[var(--sf-blue)]'
                  )}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="flex-1 overflow-hidden mx-6 mb-6 bg-white rounded-2xl border border-gray-100 flex flex-col">
          <div className="flex-1 overflow-y-auto">
            <table className="w-full text-left">
              <thead className="sticky top-0 bg-gray-50 z-10 border-b border-gray-100">
                <tr>
                  {['Order ID', 'Date & Time', 'Cashier', 'Payment', 'Items', 'Total', 'Status', ''].map(h => (
                    <th key={h} className="px-5 py-3.5 text-[10px] font-bold text-gray-400 uppercase tracking-widest whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.map(order => {
                  const s = STATUS_CONFIG[order.status]
                  const p = PAYMENT_CONFIG[order.paymentMethod]
                  const StatusIcon  = s.icon
                  const PaymentIcon = p.icon
                  const isSelected  = selectedOrder?.id === order.id
                  return (
                    <tr
                      key={order.id}
                      onClick={() => setSelectedOrder(isSelected ? null : order)}
                      className={cn(
                        'group cursor-pointer transition-colors',
                        isSelected ? 'bg-[var(--sf-orange)]/5' : 'hover:bg-gray-50/80'
                      )}
                    >
                      <td className="px-5 py-4">
                        <span className={cn('font-bold text-sm transition-colors', isSelected ? 'text-[var(--sf-orange)]' : 'text-[var(--sf-blue)] group-hover:text-[var(--sf-orange)]')}>
                          #{order.id}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-500 whitespace-nowrap">{formatDate(order.createdAt)}</td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-[var(--sf-blue)]/10 flex items-center justify-center text-[10px] font-bold text-[var(--sf-blue)]">
                            {order.cashier.split(' ').map(n => n[0]).join('')}
                          </div>
                          <span className="text-sm font-medium text-gray-700">{order.cashier}</span>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-600">
                          <PaymentIcon size={14} className="text-gray-400" />
                          {p.label}
                        </span>
                      </td>
                      <td className="px-5 py-4 text-sm text-gray-500">{order.items.length} item{order.items.length !== 1 ? 's' : ''}</td>
                      <td className="px-5 py-4">
                        <span className="font-bold text-[var(--sf-text)]">{formatCurrency(order.total)}</span>
                      </td>
                      <td className="px-5 py-4">
                        <span className={cn('inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider', s.bg, s.text)}>
                          <StatusIcon size={11} />
                          {order.status}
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

            {filtered.length === 0 && (
              <div className="py-20 flex flex-col items-center justify-center text-gray-300 gap-3">
                <AlertCircle size={40} strokeWidth={1.2} />
                <p className="text-sm">No transactions found</p>
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-5 py-3 border-t border-gray-100 flex justify-between items-center text-xs text-gray-400 font-medium">
            <span>{filtered.length} of {MOCK_ORDERS.length} transactions</span>
            <div className="flex gap-1.5">
              <button disabled className="px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg opacity-50 cursor-not-allowed">Prev</button>
              <button disabled className="px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg opacity-50 cursor-not-allowed">Next</button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Detail panel ────────────────────────────────────────────────── */}
      <aside className={cn(
        'shrink-0 bg-white border-l border-gray-100 flex flex-col transition-all duration-300 overflow-hidden',
        selectedOrder ? 'w-[360px] xl:w-[400px]' : 'w-0'
      )}>
        {selectedOrder && (
          <OrderDetail order={selectedOrder} onClose={() => setSelectedOrder(null)} />
        )}
      </aside>
    </div>
  )
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function StatCard({ icon: Icon, iconBg, iconColor, label, value }: {
  icon: React.ElementType
  iconBg: string
  iconColor: string
  label: string
  value: string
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

function OrderDetail({ order, onClose }: { order: Order; onClose: () => void }) {
  const s = STATUS_CONFIG[order.status]
  const StatusIcon = s.icon
  const subtotal = order.items.reduce((sum, i) => sum + i.subtotal, 0)
  const vat = subtotal * 0.12

  return (
    <>
      {/* Header */}
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between shrink-0">
        <div>
          <p className="font-bold text-[var(--sf-text)]">#{order.id}</p>
          <p className="text-xs text-gray-400 mt-0.5">{formatDate(order.createdAt)}</p>
        </div>
        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 transition-colors">
          <X size={18} />
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">

        {/* Status + cashier */}
        <div className="grid grid-cols-2 gap-3">
          <div className="bg-gray-50 rounded-xl p-3">
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-1">Status</p>
            <span className={cn('inline-flex items-center gap-1.5 text-xs font-bold uppercase', s.text)}>
              <StatusIcon size={13} />
              {order.status}
            </span>
          </div>
          <div className="bg-gray-50 rounded-xl p-3">
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-1">Cashier</p>
            <p className="text-sm font-bold text-[var(--sf-text)]">{order.cashier}</p>
          </div>
          <div className="bg-gray-50 rounded-xl p-3">
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-1">Payment</p>
            <p className="text-sm font-bold text-[var(--sf-text)] uppercase">{order.paymentMethod}</p>
          </div>
          <div className="bg-gray-50 rounded-xl p-3">
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-1">Terminal</p>
            <p className="text-sm font-bold text-[var(--sf-text)]">REG-01</p>
          </div>
        </div>

        {/* Receipt */}
        <div className="border-2 border-dashed border-gray-200 rounded-2xl overflow-hidden">
          <div className="bg-[var(--sf-blue)] px-5 py-3 text-center">
            <p className="text-white font-black text-sm tracking-tight">INTMAX POS</p>
            <p className="text-white/50 text-[10px]">Official Receipt</p>
          </div>

          <div className="px-5 py-4 space-y-2.5">
            {order.items.map((item, i) => (
              <div key={i} className="flex justify-between items-start gap-2 text-sm">
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-[var(--sf-text)] text-xs leading-tight">{item.product.name}</p>
                  <p className="text-[10px] text-gray-400">{item.quantity} × {formatCurrency(item.product.price)}</p>
                </div>
                <span className="font-bold text-[var(--sf-text)] text-xs shrink-0">{formatCurrency(item.subtotal)}</span>
              </div>
            ))}
          </div>

          <div className="border-t border-dashed border-gray-200 px-5 py-3 space-y-1.5">
            <div className="flex justify-between text-xs text-gray-500">
              <span>Subtotal</span><span className="font-medium">{formatCurrency(subtotal)}</span>
            </div>
            <div className="flex justify-between text-xs text-gray-500">
              <span>VAT (12%)</span><span className="font-medium">{formatCurrency(vat)}</span>
            </div>
            <div className="flex justify-between text-sm font-black text-[var(--sf-text)] pt-1.5 border-t border-gray-100">
              <span>TOTAL</span><span className="text-[var(--sf-orange)]">{formatCurrency(order.total)}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Actions */}
      <div className="px-5 py-4 border-t border-gray-100 grid grid-cols-2 gap-2 shrink-0">
        <button className="flex items-center justify-center gap-2 bg-[var(--sf-blue)] hover:bg-[#1a1e4a] text-white font-semibold py-3 rounded-xl transition-colors text-xs">
          <Printer size={15} />
          Print Receipt
        </button>
        <button
          disabled={order.status === 'refunded' || order.status === 'cancelled'}
          className="flex items-center justify-center gap-2 bg-white border border-gray-200 hover:bg-gray-50 text-[var(--sf-text)] font-semibold py-3 rounded-xl transition-colors text-xs disabled:opacity-40 disabled:cursor-not-allowed"
        >
          <RotateCcw size={15} />
          Refund
        </button>
      </div>
    </>
  )
}
