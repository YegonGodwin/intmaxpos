import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  TrendingUp, ShoppingBag, Package, AlertTriangle,
  ArrowUpRight, CheckCircle2, Clock, ShoppingCart, BarChart2, Loader2,
} from 'lucide-react'
import { cn, formatCurrency, formatDate } from '@/lib/utils'
import api from '@/lib/api'
import { useAuthStore } from '@/store/authStore'

const SALES_TARGET = 50000

interface RecentSale {
  id: string
  totalAmount: number
  status: string
  createdAt: string
  SaleItems?: { quantity: number }[]
  User?: { username: string }
}

interface PendingTransfer {
  id: string
  transferNumber: string
  fromBranch: string
  toBranch: string
  StockTransferItems?: { quantity: number }[]
  createdAt: string
}

interface LowStockItem {
  id: string
  name: string
  sku: string
  stockQuantity: number
}

interface DashData {
  revenue:          number
  orderCount:       number
  itemsSold:        number
  avgOrderValue:    number
  totalDiscount:    number
  lowStockCount:    number
  recentSales:      RecentSale[]
  pendingTransfers: PendingTransfer[]
  lowStockItems:    LowStockItem[]
}

export default function ManagerDashboard() {
  const navigate = useNavigate()
  const { activeBranchId } = useAuthStore()
  const [data, setData]       = useState<DashData | null>(null)
  const [loading, setLoading] = useState(true)

  const hour     = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10)
    const params: any = {}
    if (activeBranchId) params.branchId = activeBranchId

    setLoading(true)
    Promise.all([
      api.get('/reports/summary', { params: { ...params, startDate: today, endDate: today } }),
      api.get('/reports/low-stock', { params }),
      api.get('/stock-transfers', { params: { ...params, status: 'pending' } }),
      api.get('/sales',           { params: { ...params, limit: 5 } }),
    ])
      .then(([sumRes, lowRes, tfrRes, salesRes]) => {
        const sales: RecentSale[] = salesRes.data.sales

        setData({
          revenue:          Number(sumRes.data.totalRevenue   ?? 0),
          orderCount:       Number(sumRes.data.totalSalesCount ?? 0),
          itemsSold:        Number(sumRes.data.itemsSold       ?? 0),
          avgOrderValue:    Number(sumRes.data.avgOrderValue   ?? 0),
          totalDiscount:    Number(sumRes.data.totalDiscount   ?? 0),
          lowStockCount:    lowRes.data.length,
          recentSales:      sales,
          pendingTransfers: (tfrRes.data as PendingTransfer[]).slice(0, 3),
          lowStockItems:    (lowRes.data as LowStockItem[]).slice(0, 5),
        })
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [activeBranchId])

  if (loading) {
    return (
      <div className="h-full flex items-center justify-center gap-3 text-gray-400">
        <Loader2 size={28} className="animate-spin" />
        <span className="text-sm">Loading dashboard…</span>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="h-full flex flex-col items-center justify-center gap-3 text-gray-400">
        <AlertTriangle size={32} strokeWidth={1.2} className="text-amber-400" />
        <p className="text-sm font-semibold">Could not load dashboard data</p>
        <p className="text-xs text-gray-400">Make sure the server is running and you are logged in</p>
        <button onClick={() => window.location.reload()} className="mt-2 px-4 py-2 bg-[var(--sf-blue)] text-white text-xs font-semibold rounded-xl hover:bg-[#1a1e4a] transition-colors">
          Retry
        </button>
      </div>
    )
  }

  const d       = data
  const salesPct = Math.min(100, Math.round((d.revenue / SALES_TARGET) * 100))

  const kpis = [
    { label: "Today's Sales",  value: formatCurrency(d.revenue),           icon: TrendingUp,   bg: 'bg-blue-50',   color: 'text-blue-600'   },
    { label: 'Transactions',   value: String(d.orderCount),                icon: ShoppingBag,  bg: 'bg-orange-50', color: 'text-orange-600' },
    { label: 'Items Sold',     value: String(d.itemsSold),                 icon: Package,      bg: 'bg-purple-50', color: 'text-purple-600' },
    { label: 'Low Stock',      value: String(d.lowStockCount),             icon: AlertTriangle, bg: 'bg-red-50',   color: 'text-red-500'    },
  ]

  return (
    <div className="space-y-6">

      {/* Greeting */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-[var(--sf-text)]">{greeting}, Manager 👋</h1>
          <p className="text-sm text-gray-400 mt-0.5">
            {new Date().toLocaleDateString('en-KE', { weekday: 'long', month: 'long', day: 'numeric' })}
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => navigate('/reports')} className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">
            <BarChart2 size={15} /> Reports
          </button>
          <button onClick={() => navigate('/pos')} className="flex items-center gap-2 px-4 py-2 bg-[var(--sf-orange)] hover:bg-[#d95316] text-white rounded-xl text-sm font-semibold transition-colors shadow-md shadow-orange-200">
            <ShoppingCart size={15} /> Open POS
          </button>
        </div>
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {kpis.map(k => (
          <div key={k.label} className="bg-white rounded-xl px-5 py-4 border border-gray-100 flex flex-col gap-3">
            <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center', k.bg)}>
              <k.icon size={20} className={k.color} />
            </div>
            <div>
              <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">{k.label}</p>
              <p className="text-2xl font-black text-[var(--sf-text)] leading-tight mt-0.5">{k.value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Sales target */}
      <div className="bg-[var(--sf-blue)] rounded-xl px-6 py-5 text-white">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="text-white/60 text-xs font-semibold uppercase tracking-wider">Daily Sales Target</p>
            <p className="text-2xl font-black mt-0.5">
              {formatCurrency(d.revenue)}
              <span className="text-white/40 text-base font-medium ml-2">/ {formatCurrency(SALES_TARGET)}</span>
            </p>
          </div>
          <div className="text-right">
            <p className="text-3xl font-black text-[var(--sf-orange)]">{salesPct}%</p>
            <p className="text-white/40 text-xs">of target</p>
          </div>
        </div>
        <div className="h-2.5 bg-white/10 rounded-full overflow-hidden">
          <div className="h-full bg-[var(--sf-orange)] rounded-full transition-all duration-700" style={{ width: `${salesPct}%` }} />
        </div>
        <p className="text-white/40 text-xs mt-2">
          {formatCurrency(Math.max(0, SALES_TARGET - d.revenue))} remaining to hit today's target
          {d.totalDiscount > 0 && <span className="ml-2">· {formatCurrency(d.totalDiscount)} discounted</span>}
        </p>
      </div>

      {/* Main grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">

        {/* Recent orders */}
        <div className="xl:col-span-2 bg-white rounded-xl border border-gray-100 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-[var(--sf-text)]">Recent Transactions</h3>
            <button onClick={() => navigate('/orders')} className="text-xs text-[var(--sf-orange)] font-semibold hover:underline flex items-center gap-1">
              View all <ArrowUpRight size={12} />
            </button>
          </div>
          {d.recentSales.length === 0 ? (
            <div className="py-8 flex flex-col items-center text-gray-300 gap-2">
              <ShoppingBag size={32} strokeWidth={1.2} />
              <p className="text-sm">No transactions yet today</p>
            </div>
          ) : (
            <div className="space-y-2">
              {d.recentSales.map(o => (
                <div key={o.id} className="flex items-center gap-3 py-2 border-b border-gray-50 last:border-0">
                  <div className={cn('w-2 h-2 rounded-full shrink-0', o.status === 'completed' ? 'bg-green-500' : 'bg-amber-500')} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-[var(--sf-text)]">#{o.id.slice(-8).toUpperCase()}</p>
                    <p className="text-[10px] text-gray-400">{o.User?.username ?? '—'} · {formatDate(o.createdAt)}</p>
                  </div>
                  <span className={cn('text-sm font-bold shrink-0', o.status === 'refunded' ? 'text-red-500' : 'text-[var(--sf-text)]')}>
                    {o.status === 'refunded' ? '-' : ''}{formatCurrency(Number(o.totalAmount))}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Pending transfers */}
        <div className="bg-white rounded-xl border border-gray-100 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-[var(--sf-text)]">Pending Transfers</h3>
            <button onClick={() => navigate('/stock-transfer')} className="text-xs text-[var(--sf-orange)] font-semibold hover:underline flex items-center gap-1">
              View all <ArrowUpRight size={12} />
            </button>
          </div>
          {d.pendingTransfers.length === 0 ? (
            <div className="py-8 flex flex-col items-center text-gray-300 gap-2">
              <CheckCircle2 size={32} strokeWidth={1.2} />
              <p className="text-sm">All transfers approved</p>
            </div>
          ) : (
            <div className="space-y-3">
              {d.pendingTransfers.map(t => (
                <div key={t.id} className="bg-amber-50 border border-amber-100 rounded-xl p-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-amber-800">{t.transferNumber}</span>
                    <span className="text-[10px] text-amber-600 flex items-center gap-1">
                      <Clock size={10} />{formatDate(t.createdAt)}
                    </span>
                  </div>
                  <p className="text-xs text-amber-700 truncate">{t.fromBranch} → {t.toBranch}</p>
                  <p className="text-[10px] text-amber-500 mt-0.5">
                    {(t.StockTransferItems ?? []).length} item{(t.StockTransferItems ?? []).length !== 1 ? 's' : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Low stock alerts */}
      {d.lowStockItems.length > 0 && (
        <div className="bg-white rounded-xl border border-gray-100 p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <AlertTriangle size={16} className="text-red-500" />
              <h3 className="font-bold text-[var(--sf-text)]">Stock Alerts</h3>
            </div>
            <button onClick={() => navigate('/inventory')} className="text-xs text-[var(--sf-orange)] font-semibold hover:underline flex items-center gap-1">
              Manage inventory <ArrowUpRight size={12} />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
            {d.lowStockItems.map(p => (
              <div key={p.id} className={cn('rounded-xl p-3 border', p.stockQuantity === 0 ? 'bg-red-50 border-red-100' : 'bg-amber-50 border-amber-100')}>
                <p className={cn('text-[10px] font-bold uppercase tracking-wider mb-1', p.stockQuantity === 0 ? 'text-red-500' : 'text-amber-600')}>
                  {p.stockQuantity === 0 ? 'Out of Stock' : 'Low Stock'}
                </p>
                <p className="text-sm font-semibold text-[var(--sf-text)] leading-tight truncate">{p.name}</p>
                <p className="text-[10px] text-gray-400 font-mono mt-0.5">{p.sku}</p>
                <p className={cn('text-lg font-black mt-1', p.stockQuantity === 0 ? 'text-red-500' : 'text-amber-600')}>
                  {p.stockQuantity} <span className="text-xs font-medium">units</span>
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
