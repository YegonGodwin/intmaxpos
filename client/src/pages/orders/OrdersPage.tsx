import { useState, useMemo } from 'react'
import { 
  Search, 
  Filter, 
  Calendar, 
  ChevronRight, 
  Printer, 
  RotateCcw, 
  Download,
  CheckCircle2,
  Clock,
  XCircle,
  AlertCircle
} from 'lucide-react'
import { cn, formatCurrency, formatDate } from '@/lib/utils'
import type { Order } from '@/types'

// Mock Data
const MOCK_ORDERS: Order[] = [
  {
    id: 'TRX-9821',
    createdAt: '2026-05-19T10:30:00Z',
    total: 1250.50,
    status: 'completed',
    paymentMethod: 'cash',
    cashier: 'John Doe',
    items: []
  },
  {
    id: 'TRX-9820',
    createdAt: '2026-05-19T09:45:00Z',
    total: 450.00,
    status: 'completed',
    paymentMethod: 'gcash',
    cashier: 'John Doe',
    items: []
  },
  {
    id: 'TRX-9819',
    createdAt: '2026-05-18T16:20:00Z',
    total: 890.00,
    status: 'refunded',
    paymentMethod: 'card',
    cashier: 'Jane Smith',
    items: []
  },
  {
    id: 'TRX-9818',
    createdAt: '2026-05-18T14:10:00Z',
    total: 2100.00,
    status: 'completed',
    paymentMethod: 'cash',
    cashier: 'Jane Smith',
    items: []
  },
  {
    id: 'TRX-9817',
    createdAt: '2026-05-18T11:05:00Z',
    total: 120.00,
    status: 'cancelled',
    paymentMethod: 'cash',
    cashier: 'John Doe',
    items: []
  },
]

export default function OrdersPage() {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'refunded' | 'cancelled'>('all')

  const filteredOrders = useMemo(() => {
    return MOCK_ORDERS.filter(order => {
      const matchesSearch = order.id.toLowerCase().includes(searchQuery.toLowerCase()) || 
                           order.cashier.toLowerCase().includes(searchQuery.toLowerCase())
      const matchesStatus = statusFilter === 'all' || order.status === statusFilter
      return matchesSearch && matchesStatus
    })
  }, [searchQuery, statusFilter])

  const getStatusStyles = (status: Order['status']) => {
    switch (status) {
      case 'completed':
        return { bg: 'bg-green-100', text: 'text-green-700', icon: CheckCircle2 }
      case 'refunded':
        return { bg: 'bg-orange-100', text: 'text-orange-700', icon: RotateCcw }
      case 'cancelled':
        return { bg: 'bg-red-100', text: 'text-red-700', icon: XCircle }
      default:
        return { bg: 'bg-gray-100', text: 'text-gray-700', icon: Clock }
    }
  }

  return (
    <div className="flex h-[calc(100vh-64px)] overflow-hidden bg-[var(--sf-bg)]">
      {/* Left: Orders List */}
      <div className="flex-1 flex flex-col min-w-0 p-4 lg:p-6 gap-6 overflow-hidden">
        <div className="flex flex-col lg:flex-row gap-4 justify-between items-start lg:items-center">
          <h1 className="text-2xl font-bold text-[var(--sf-blue)]">Transaction History</h1>
          <div className="flex gap-2 w-full lg:w-auto">
            <button className="flex items-center gap-2 px-4 py-2.5 bg-white rounded-xl text-sm font-medium text-gray-600 shadow-sm hover:bg-gray-50 transition-all border border-gray-100">
              <Calendar size={18} />
              <span>Last 7 Days</span>
            </button>
            <button className="flex items-center gap-2 px-4 py-2.5 bg-white rounded-xl text-sm font-medium text-gray-600 shadow-sm hover:bg-gray-50 transition-all border border-gray-100">
              <Download size={18} />
              <span>Export</span>
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white p-4 rounded-3xl shadow-sm border border-gray-100 flex flex-col md:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
            <input
              type="text"
              placeholder="Search by Order ID or Cashier..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-11 pr-4 py-2.5 bg-gray-50 border-none rounded-xl focus:ring-2 focus:ring-[var(--sf-orange)]/20 outline-none text-sm"
            />
          </div>
          <div className="flex gap-2">
            {(['all', 'completed', 'refunded', 'cancelled'] as const).map(status => (
              <button
                key={status}
                onClick={() => setStatusFilter(status)}
                className={cn(
                  "px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all",
                  statusFilter === status
                    ? "bg-[var(--sf-blue)] text-white"
                    : "bg-gray-50 text-gray-400 hover:bg-gray-100"
                )}
              >
                {status}
              </button>
            ))}
          </div>
        </div>

        {/* Table */}
        <div className="flex-1 overflow-hidden bg-white rounded-3xl shadow-sm border border-gray-100 flex flex-col">
          <div className="overflow-y-auto flex-1 scrollbar-thin scrollbar-thumb-gray-200">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 bg-gray-50 z-10">
                <tr>
                  <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-widest">Order ID</th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-widest">Date & Time</th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-widest">Cashier</th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-widest text-right">Total</th>
                  <th className="px-6 py-4 text-xs font-bold text-gray-400 uppercase tracking-widest">Status</th>
                  <th className="px-6 py-4 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filteredOrders.map(order => {
                  const statusInfo = getStatusStyles(order.status)
                  const StatusIcon = statusInfo.icon
                  return (
                    <tr 
                      key={order.id} 
                      onClick={() => setSelectedOrder(order)}
                      className={cn(
                        "group cursor-pointer hover:bg-gray-50/80 transition-all",
                        selectedOrder?.id === order.id && "bg-[var(--sf-orange)]/5"
                      )}
                    >
                      <td className="px-6 py-4">
                        <span className="font-bold text-[var(--sf-blue)] group-hover:text-[var(--sf-orange)] transition-colors">
                          #{order.id}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-500">
                        {formatDate(order.createdAt)}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-full bg-gray-100 flex items-center justify-center text-[10px] font-bold text-gray-400">
                            {order.cashier.split(' ').map(n => n[0]).join('')}
                          </div>
                          <span className="text-sm font-medium text-gray-700">{order.cashier}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <span className="font-bold text-[var(--sf-blue)]">{formatCurrency(order.total)}</span>
                      </td>
                      <td className="px-6 py-4">
                        <span className={cn(
                          "inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider",
                          statusInfo.bg,
                          statusInfo.text
                        )}>
                          <StatusIcon size={12} />
                          {order.status}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-gray-300">
                        <ChevronRight size={18} className="group-hover:translate-x-1 transition-transform" />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {filteredOrders.length === 0 && (
              <div className="py-20 flex flex-col items-center justify-center text-gray-400 gap-4 opacity-50">
                <AlertCircle size={48} strokeWidth={1.5} />
                <p className="text-sm font-medium">No transactions found</p>
              </div>
            )}
          </div>
          <div className="p-4 bg-gray-50 border-t flex justify-between items-center text-xs text-gray-500 font-medium">
            <span>Showing {filteredOrders.length} transactions</span>
            <div className="flex gap-2">
              <button disabled className="px-3 py-1 bg-white border rounded-lg opacity-50">Previous</button>
              <button disabled className="px-3 py-1 bg-white border rounded-lg opacity-50">Next</button>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Order Details Sidebar */}
      <aside className={cn(
        "w-full max-w-sm xl:max-w-md bg-white flex flex-col shadow-2xl z-10 transition-transform duration-300",
        !selectedOrder && "translate-x-full absolute right-0 inset-y-0"
      )}>
        {selectedOrder ? (
          <>
            <div className="p-6 border-b flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[var(--sf-blue)]">Order Details</h2>
                <p className="text-xs text-gray-400 mt-1">Order #{selectedOrder.id}</p>
              </div>
              <button 
                onClick={() => setSelectedOrder(null)}
                className="text-gray-400 hover:text-gray-600 p-2 hover:bg-gray-100 rounded-lg transition-all"
              >
                <ChevronRight className="rotate-0" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-8 scrollbar-thin scrollbar-thumb-gray-200">
              {/* Receipt Visual */}
              <div className="bg-gray-50 p-6 rounded-3xl border-2 border-dashed border-gray-200 relative overflow-hidden">
                <div className="absolute -top-4 -left-4 w-8 h-8 bg-white rounded-full" />
                <div className="absolute -top-4 -right-4 w-8 h-8 bg-white rounded-full" />
                <div className="absolute -bottom-4 -left-4 w-8 h-8 bg-white rounded-full" />
                <div className="absolute -bottom-4 -right-4 w-8 h-8 bg-white rounded-full" />
                
                <div className="text-center space-y-1 mb-6">
                  <h3 className="font-black text-[var(--sf-blue)] tracking-tighter">INTMAX POS</h3>
                  <p className="text-[10px] text-gray-500 font-medium">123 Business Avenue, Suite 100</p>
                  <p className="text-[10px] text-gray-500 font-medium">Tel: +123 456 7890</p>
                </div>

                <div className="border-t border-b border-gray-200 border-dashed py-4 space-y-4">
                  {/* Mock items for detail view */}
                  {[
                    { name: 'Fresh Milk 1L', qty: 2, price: 310 },
                    { name: 'Organic Eggs (12pcs)', qty: 1, price: 210 },
                    { name: 'Arabica Coffee 500g', qty: 1, price: 730.50 }
                  ].map((item, i) => (
                    <div key={i} className="flex justify-between text-xs font-medium">
                      <div className="flex-1 pr-4">
                        <p className="text-[var(--sf-blue)]">{item.name}</p>
                        <p className="text-gray-400 text-[10px]">{item.qty} x {formatCurrency(item.price / item.qty)}</p>
                      </div>
                      <span className="text-[var(--sf-blue)]">{formatCurrency(item.price)}</span>
                    </div>
                  ))}
                </div>

                <div className="pt-4 space-y-2">
                  <div className="flex justify-between text-xs text-gray-500 font-medium">
                    <span>Subtotal</span>
                    <span>{formatCurrency(selectedOrder.total * 0.88)}</span>
                  </div>
                  <div className="flex justify-between text-xs text-gray-500 font-medium">
                    <span>VAT (12%)</span>
                    <span>{formatCurrency(selectedOrder.total * 0.12)}</span>
                  </div>
                  <div className="flex justify-between text-base font-black text-[var(--sf-blue)] pt-2">
                    <span>TOTAL</span>
                    <span>{formatCurrency(selectedOrder.total)}</span>
                  </div>
                </div>

                <div className="mt-8 text-center space-y-1">
                  <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">Payment Method</p>
                  <p className="text-xs font-black text-[var(--sf-orange)] uppercase">{selectedOrder.paymentMethod}</p>
                </div>
              </div>

              {/* Transaction Info */}
              <div className="space-y-4">
                <h4 className="text-xs font-bold text-gray-400 uppercase tracking-widest">Transaction Info</h4>
                <div className="grid grid-cols-2 gap-4">
                  <div className="p-4 bg-gray-50 rounded-2xl">
                    <p className="text-[10px] text-gray-400 font-bold mb-1">CASHIER</p>
                    <p className="text-sm font-bold text-[var(--sf-blue)]">{selectedOrder.cashier}</p>
                  </div>
                  <div className="p-4 bg-gray-50 rounded-2xl">
                    <p className="text-[10px] text-gray-400 font-bold mb-1">TERMINAL</p>
                    <p className="text-sm font-bold text-[var(--sf-blue)]">REG-01</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-6 bg-gray-50 border-t grid grid-cols-2 gap-3">
              <button className="flex items-center justify-center gap-2 bg-[var(--sf-blue)] hover:bg-[#1a1e4a] text-white font-bold py-3 rounded-2xl transition-all shadow-lg shadow-blue-900/10 text-xs">
                <Printer size={16} />
                Print Receipt
              </button>
              <button 
                disabled={selectedOrder.status === 'refunded'}
                className="flex items-center justify-center gap-2 bg-white border border-gray-200 hover:bg-gray-50 text-[var(--sf-blue)] font-bold py-3 rounded-2xl transition-all text-xs disabled:opacity-50"
              >
                <RotateCcw size={16} />
                Issue Refund
              </button>
            </div>
          </>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-gray-400 gap-4 opacity-50">
            <Filter size={64} strokeWidth={1.5} />
            <p className="text-sm font-medium text-center px-10">Select an order from the list to view full details</p>
          </div>
        )}
      </aside>
    </div>
  )
}
