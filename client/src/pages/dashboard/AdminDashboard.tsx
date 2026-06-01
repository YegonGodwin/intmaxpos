import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  TrendingUp, ShoppingBag, Users, AlertTriangle,
  ArrowUpRight, ArrowLeftRight, Truck,
  BarChart2, ShoppingCart, Loader2, Package,
} from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'
import api from '@/lib/api'
import { useAuthStore } from '@/store/authStore'

interface DashData {
  revenue:          number
  orderCount:       number
  itemsSold:        number
  avgOrderValue:    number
  totalDiscount:    number
  customerCount:    number
  lowStockCount:    number
  pendingTransfers: number
  pendingPOs:       number
  recentSales:      { id: string; totalAmount: number; createdAt: string; User?: { username: string } }[]
  topProducts:      { productId: string; totalSold: string; totalRevenue: string; Product: { name: string } }[]
  lowStockItems:    { id: string; name: string; sku: string; stockQuantity: number }[]
}

export default function AdminDashboard() {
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
      api.get('/reports/summary',      { params: { ...params, startDate: today, endDate: today } }),
      api.get('/customers',            { params: { limit: 1 } }),
      api.get('/reports/low-stock',    { params }),
      api.get('/stock-transfers',      { params: { ...params, status: 'pending' } }),
      api.get('/suppliers/purchase-orders'),
      api.get('/sales',                { params: { ...params, limit: 5 } }),
      api.get('/reports/top-products', { params: { ...params, limit: 5 } }),
    ])
      .then(([sumRes, custRes, lowRes, tfrRes, poRes, salesRes, topRes]) => {
        setData({
          revenue:          Number(sumRes.data.totalRevenue   ?? 0),
          orderCount:       Number(sumRes.data.totalSalesCount ?? 0),
          itemsSold:        Number(sumRes.data.itemsSold       ?? 0),
          avgOrderValue:    Number(sumRes.data.avgOrderValue   ?? 0),
          totalDiscount:    Number(sumRes.data.totalDiscount   ?? 0),
          customerCount:    custRes.data.total,
          lowStockCount:    lowRes.data.length,
          pendingTransfers: tfrRes.data.length,
          pendingPOs:       poRes.data.filter((p: { status: string }) => p.status === 'sent' || p.status === 'partial').length,
          recentSales:      salesRes.data.sales,
          topProducts:      topRes.data,
          lowStockItems:    lowRes.data.slice(0, 5),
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

  const d = data

  const kpis = [
    { label: "Today's Revenue",  value: formatCurrency(d.revenue),           icon: TrendingUp,   bg: 'bg-blue-50',   color: 'text-blue-600'   },
    { label: 'Orders Today',     value: String(d.orderCount),                icon: ShoppingBag,  bg: 'bg-orange-50', color: 'text-orange-600' },
    { label: 'Items Sold',       value: String(d.itemsSold),                 icon: Package,      bg: 'bg-green-50',  color: 'text-green-600'  },
    { label: 'Low Stock Items',  value: String(d.lowStockCount),             icon: AlertTriangle, bg: 'bg-red-50',   color: 'text-red-500'    },
  ]

  return (
    <div className="space-y-6">

      {/* Greeting */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-[var(--sf-text)]">{greeting}, Admin 👋</h1>
          <p className="text-sm text-gray-400 mt-0.5">Here's what's happening across all branches today.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => navigate('/reports')} className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 rounded-xl text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">
            <BarChart2 size={15} /> Full Report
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

      {/* Action alerts */}
      {(d.pendingTransfers > 0 || d.pendingPOs > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {d.pendingTransfers > 0 && (
            <button onClick={() => navigate('/stock-transfer')}
              className="flex items-center gap-4 bg-amber-50 border border-amber-200 rounded-xl px-5 py-4 hover:bg-amber-100 transition-colors text-left group">
              <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
                <ArrowLeftRight size={18} className="text-amber-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-amber-800">{d.pendingTransfers} transfer{d.pendingTransfers !== 1 ? 's' : ''} awaiting approval</p>
                <p className="text-xs text-amber-600">Click to review and approve</p>
              </div>
              <ArrowUpRight size={16} className="text-amber-500 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
            </button>
          )}
          {d.pendingPOs > 0 && (
            <button onClick={() => navigate('/suppliers')}
              className="flex items-center gap-4 bg-blue-50 border border-blue-200 rounded-xl px-5 py-4 hover:bg-blue-100 transition-colors text-left group">
              <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center shrink-0">
                <Truck size={18} className="text-blue-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-blue-800">{d.pendingPOs} purchase order{d.pendingPOs !== 1 ? 's' : ''} pending delivery</p>
                <p className="text-xs text-blue-600">Click to track deliveries</p>
              </div>
              <ArrowUpRight size={16} className="text-blue-500 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
            </button>
          )}
        </div>
      )}

      {/* Main grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">

        {/* Top products */}
        <div className="xl:col-span-2 bg-white rounded-xl border border-gray-100 p-5">
          <div className="flex items-center justify-between mb-5">
            <h3 className="font-bold text-[var(--sf-text)]">Top Selling Products</h3>
            <span className="text-xs text-gray-400">Today</span>
          </div>
          {d.topProducts.length === 0 ? (
            <div className="py-8 flex flex-col items-center text-gray-300 gap-2">
              <Package size={32} strokeWidth={1.2} />
              <p className="text-sm">No sales data yet</p>
            </div>
          ) : (
            <div className="space-y-4">
              {d.topProducts.map((p, i) => {
                const maxUnits = Number(d.topProducts[0].totalSold)
                return (
                  <div key={p.productId}>
                    <div className="flex justify-between items-center mb-1.5">
                      <div className="flex items-center gap-2">
                        <span className="w-5 h-5 rounded-md bg-[var(--sf-blue)]/10 text-[var(--sf-blue)] text-[10px] font-black flex items-center justify-center">{i + 1}</span>
                        <span className="text-sm font-semibold text-[var(--sf-text)]">{p.Product?.name ?? p.productId}</span>
                      </div>
                      <span className="text-sm font-bold text-[var(--sf-text)]">{formatCurrency(Number(p.totalRevenue))}</span>
                    </div>
                    <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div className="h-full rounded-full transition-all duration-700"
                        style={{ width: `${(Number(p.totalSold) / maxUnits) * 100}%`, background: i === 0 ? 'var(--sf-orange)' : 'var(--sf-blue)' }} />
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Recent sales */}
        <div className="bg-white rounded-xl border border-gray-100 p-5">
          <div className="flex items-center justify-between mb-5">
            <h3 className="font-bold text-[var(--sf-text)]">Recent Transactions</h3>
            <button onClick={() => navigate('/orders')} className="text-xs text-[var(--sf-orange)] font-semibold hover:underline flex items-center gap-1">
              View all <ArrowUpRight size={12} />
            </button>
          </div>
          {d.recentSales.length === 0 ? (
            <div className="py-8 flex flex-col items-center text-gray-300 gap-2">
              <ShoppingBag size={32} strokeWidth={1.2} />
              <p className="text-sm">No transactions yet</p>
            </div>
          ) : (
            <div className="space-y-3">
              {d.recentSales.map(s => (
                <div key={s.id} className="flex items-center gap-3 py-1">
                  <div className="w-8 h-8 rounded-lg bg-green-50 flex items-center justify-center shrink-0">
                    <ShoppingBag size={14} className="text-green-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-[var(--sf-text)] truncate">#{s.id.slice(-8).toUpperCase()}</p>
                    <p className="text-[10px] text-gray-400">{s.User?.username ?? '—'}</p>
                  </div>
                  <span className="text-xs font-bold text-[var(--sf-text)] shrink-0">{formatCurrency(Number(s.totalAmount))}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Low stock + quick actions */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">

        {/* Low stock */}
        {d.lowStockItems.length > 0 && (
          <div className="bg-white rounded-xl border border-gray-100 p-5">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <AlertTriangle size={16} className="text-red-500" />
                <h3 className="font-bold text-[var(--sf-text)]">Stock Alerts</h3>
              </div>
              <button onClick={() => navigate('/inventory')} className="text-xs text-[var(--sf-orange)] font-semibold hover:underline flex items-center gap-1">
                Manage <ArrowUpRight size={12} />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {d.lowStockItems.map(p => (
                <div key={p.id} className={cn('rounded-xl p-3 border', p.stockQuantity === 0 ? 'bg-red-50 border-red-100' : 'bg-amber-50 border-amber-100')}>
                  <p className={cn('text-[10px] font-bold uppercase tracking-wider mb-1', p.stockQuantity === 0 ? 'text-red-500' : 'text-amber-600')}>
                    {p.stockQuantity === 0 ? 'Out of Stock' : 'Low Stock'}
                  </p>
                  <p className="text-sm font-semibold text-[var(--sf-text)] leading-tight truncate">{p.name}</p>
                  <p className={cn('text-lg font-black mt-1', p.stockQuantity === 0 ? 'text-red-500' : 'text-amber-600')}>
                    {p.stockQuantity} <span className="text-xs font-medium">units</span>
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Quick actions */}
        <div className="bg-white rounded-xl border border-gray-100 p-5">
          <h3 className="font-bold text-[var(--sf-text)] mb-4">Quick Actions</h3>
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: 'Open POS',       icon: ShoppingCart,   to: '/pos',            bg: 'bg-orange-50', color: 'text-[var(--sf-orange)]' },
              { label: 'View Orders',    icon: ShoppingBag,    to: '/orders',         bg: 'bg-blue-50',   color: 'text-blue-600'           },
              { label: 'Inventory',      icon: Package,        to: '/inventory',      bg: 'bg-purple-50', color: 'text-purple-600'         },
              { label: 'Stock Transfer', icon: ArrowLeftRight, to: '/stock-transfer', bg: 'bg-amber-50',  color: 'text-amber-600'          },
              { label: 'Customers',      icon: Users,          to: '/customers',      bg: 'bg-green-50',  color: 'text-green-600'          },
              { label: 'Suppliers',      icon: Truck,          to: '/suppliers',      bg: 'bg-red-50',    color: 'text-red-500'            },
            ].map(q => (
              <button key={q.label} onClick={() => navigate(q.to)}
                className="flex items-center gap-3 p-3 rounded-xl border border-gray-100 hover:border-gray-200 hover:bg-gray-50 transition-colors text-left group">
                <div className={cn('w-9 h-9 rounded-lg flex items-center justify-center shrink-0', q.bg)}>
                  <q.icon size={18} className={q.color} />
                </div>
                <span className="text-sm font-semibold text-[var(--sf-text)] group-hover:text-[var(--sf-orange)] transition-colors">{q.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
