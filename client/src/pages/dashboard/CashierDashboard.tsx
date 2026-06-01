import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ShoppingCart, ShoppingBag, TrendingUp,
  Clock, CheckCircle2, RotateCcw, ArrowUpRight, Loader2,
} from 'lucide-react'
import { cn, formatCurrency, formatDate } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'
import api from '@/lib/api'

const SHIFT_TARGET = 15000

interface MySale {
  id: string
  totalAmount: number
  status: string
  paymentMethod: string
  createdAt: string
  SaleItems?: { quantity: number }[]
}

interface DashData {
  revenue:          number
  orderCount:       number
  itemsSold:        number
  avgOrderValue:    number
  totalDiscount:    number
  mySales:          MySale[]
  paymentBreakdown: { label: string; amount: number; pct: number }[]
}

export default function CashierDashboard() {
  const navigate    = useNavigate()
  const { user, activeBranchId }    = useAuthStore()
  const [data, setData]       = useState<DashData | null>(null)
  const [loading, setLoading] = useState(true)

  const hour      = new Date().getHours()
  const greeting  = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const firstName = user?.name.split(' ')[0] ?? 'Cashier'

  useEffect(() => {
    const today = new Date().toISOString().slice(0, 10)
    const params: any = { startDate: today, endDate: today }
    if (activeBranchId) params.branchId = activeBranchId

    setLoading(true)
    Promise.all([
      api.get('/reports/summary', { params }),
      api.get('/sales', { params: { branchId: activeBranchId, userId: user?.id, limit: 10 } }),
    ])
      .then(([sumRes, salesRes]) => {
        const mySales: MySale[] = salesRes.data.sales

        const totals: Record<string, number> = {}
        let grandTotal = 0
        mySales.filter(s => s.status === 'completed').forEach(s => {
          const amt = Number(s.totalAmount)
          totals[s.paymentMethod] = (totals[s.paymentMethod] ?? 0) + amt
          grandTotal += amt
        })

        const paymentBreakdown = Object.entries(totals).map(([label, amount]) => ({
          label,
          amount,
          pct: grandTotal > 0 ? Math.round((amount / grandTotal) * 100) : 0,
        }))

        setData({
          revenue:       Number(sumRes.data.totalRevenue   ?? 0),
          orderCount:    Number(sumRes.data.totalSalesCount ?? 0),
          itemsSold:     Number(sumRes.data.itemsSold       ?? 0),
          avgOrderValue: Number(sumRes.data.avgOrderValue   ?? 0),
          totalDiscount: Number(sumRes.data.totalDiscount   ?? 0),
          mySales:       mySales.slice(0, 5),
          paymentBreakdown,
        })
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [activeBranchId, user?.id])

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
        <ShoppingCart size={32} strokeWidth={1.2} className="text-amber-400" />
        <p className="text-sm font-semibold">Could not load dashboard data</p>
        <p className="text-xs text-gray-400">Make sure the server is running and you are logged in</p>
        <button onClick={() => window.location.reload()} className="mt-2 px-4 py-2 bg-[var(--sf-blue)] text-white text-xs font-semibold rounded-xl hover:bg-[#1a1e4a] transition-colors">
          Retry
        </button>
      </div>
    )
  }

  const d       = data
  const shiftPct = Math.min(100, Math.round((d.revenue / SHIFT_TARGET) * 100))

  return (
    <div className="space-y-6">

      {/* Greeting */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black text-[var(--sf-text)]">{greeting}, {firstName} 👋</h1>
          <p className="text-sm text-gray-400 mt-0.5">
            {new Date().toLocaleDateString('en-KE', { weekday: 'long', month: 'long', day: 'numeric' })}
          </p>
        </div>
        <button
          onClick={() => navigate('/pos')}
          className="flex items-center gap-2 px-5 py-3 bg-[var(--sf-orange)] hover:bg-[#d95316] text-white rounded-xl font-bold transition-colors shadow-lg shadow-orange-200 text-sm"
        >
          <ShoppingCart size={18} /> Open POS
        </button>
      </div>

      {/* Shift KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Shift Revenue',   value: formatCurrency(d.revenue),       icon: TrendingUp,  bg: 'bg-blue-50',   color: 'text-blue-600'   },
          { label: 'Transactions',    value: String(d.orderCount),            icon: ShoppingBag, bg: 'bg-orange-50', color: 'text-orange-600' },
          { label: 'Items Sold',      value: String(d.itemsSold),             icon: CheckCircle2,bg: 'bg-green-50',  color: 'text-green-600'  },
          { label: 'Avg Order Value', value: formatCurrency(d.avgOrderValue), icon: RotateCcw,   bg: 'bg-purple-50', color: 'text-purple-600' },
        ].map(k => (
          <div key={k.label} className="bg-white rounded-xl px-5 py-4 border border-gray-100 flex items-center gap-4">
            <div className={cn('w-11 h-11 rounded-xl flex items-center justify-center shrink-0', k.bg)}>
              <k.icon size={22} className={k.color} />
            </div>
            <div>
              <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">{k.label}</p>
              <p className="text-xl font-black text-[var(--sf-text)] leading-tight mt-0.5">{k.value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Shift target */}
      <div className="bg-[var(--sf-blue)] rounded-xl px-6 py-5 text-white">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="text-white/60 text-xs font-semibold uppercase tracking-wider">My Shift Target</p>
            <p className="text-2xl font-black mt-0.5">
              {formatCurrency(d.revenue)}
              <span className="text-white/40 text-base font-medium ml-2">/ {formatCurrency(SHIFT_TARGET)}</span>
            </p>
          </div>
          <div className="text-right">
            <p className="text-3xl font-black text-[var(--sf-orange)]">{shiftPct}%</p>
            <p className="text-white/40 text-xs">achieved</p>
          </div>
        </div>
        <div className="h-2 bg-white/10 rounded-full overflow-hidden">
          <div className="h-full bg-[var(--sf-orange)] rounded-full transition-all duration-700" style={{ width: `${shiftPct}%` }} />
        </div>
        <p className="text-white/40 text-xs mt-2">
          {formatCurrency(Math.max(0, SHIFT_TARGET - d.revenue))} more to reach your target
          {d.totalDiscount > 0 && <span className="ml-2">· {formatCurrency(d.totalDiscount)} discounted</span>}
        </p>
      </div>

      {/* Main grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">

        {/* My transactions */}
        <div className="xl:col-span-2 bg-white rounded-xl border border-gray-100 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-[var(--sf-text)]">My Transactions Today</h3>
            <button onClick={() => navigate('/orders')} className="text-xs text-[var(--sf-orange)] font-semibold hover:underline flex items-center gap-1">
              View all <ArrowUpRight size={12} />
            </button>
          </div>
          {d.mySales.length === 0 ? (
            <div className="py-8 flex flex-col items-center text-gray-300 gap-2">
              <ShoppingBag size={32} strokeWidth={1.2} />
              <p className="text-sm">No transactions yet</p>
            </div>
          ) : (
            <div className="space-y-2">
              {d.mySales.map(t => {
                const itemCount = t.SaleItems?.reduce((s, i) => s + i.quantity, 0) ?? 0
                return (
                  <div key={t.id} className="flex items-center gap-3 py-2.5 border-b border-gray-50 last:border-0">
                    <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center shrink-0', t.status === 'completed' ? 'bg-green-50' : 'bg-amber-50')}>
                      {t.status === 'completed'
                        ? <CheckCircle2 size={15} className="text-green-600" />
                        : <RotateCcw    size={15} className="text-amber-600" />
                      }
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-[var(--sf-text)]">#{t.id.slice(-8).toUpperCase()}</p>
                      <p className="text-[10px] text-gray-400">{itemCount} items · {t.paymentMethod} · {formatDate(t.createdAt)}</p>
                    </div>
                    <span className={cn('text-sm font-bold shrink-0', t.status === 'refunded' ? 'text-red-500' : 'text-[var(--sf-text)]')}>
                      {t.status === 'refunded' ? '-' : ''}{formatCurrency(Number(t.totalAmount))}
                    </span>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Payment breakdown */}
        <div className="bg-white rounded-xl border border-gray-100 p-5">
          <h3 className="font-bold text-[var(--sf-text)] mb-4">Payment Breakdown</h3>
          {d.paymentBreakdown.length === 0 ? (
            <div className="py-8 flex flex-col items-center text-gray-300 gap-2">
              <TrendingUp size={28} strokeWidth={1.2} />
              <p className="text-sm">No data yet</p>
            </div>
          ) : (
            <div className="space-y-3">
              {d.paymentBreakdown.map(m => (
                <div key={m.label}>
                  <div className="flex justify-between items-center mb-1">
                    <span className="text-sm font-semibold text-[var(--sf-text)] capitalize">{m.label}</span>
                    <span className="text-sm font-bold text-[var(--sf-text)]">{formatCurrency(m.amount)}</span>
                  </div>
                  <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div className="h-full rounded-full transition-all duration-700"
                      style={{ width: `${m.pct}%`, background: m.label === 'cash' ? 'var(--sf-orange)' : 'var(--sf-blue)' }} />
                  </div>
                  <p className="text-[10px] text-gray-400 mt-0.5">{m.pct}% of shift sales</p>
                </div>
              ))}
            </div>
          )}

          <div className="mt-5 pt-4 border-t border-gray-100">
            <div className="flex items-center gap-2 text-gray-500">
              <Clock size={14} className="text-[var(--sf-orange)]" />
              <span className="text-xs font-semibold">
                {new Date().toLocaleDateString('en-KE', { weekday: 'long' })} shift
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
