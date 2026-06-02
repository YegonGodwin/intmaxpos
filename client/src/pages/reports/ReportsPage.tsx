import { useState, useEffect } from 'react'
import {
  TrendingUp, BarChart3, PieChart, Package, AlertTriangle,
  DollarSign, ShoppingCart, CreditCard, Calendar, Loader2, FileText,
} from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'
import api from '@/lib/api'
import { useAuthStore } from '@/store/authStore'
import { generateReportPDF } from '@/lib/reportPdf'

type Period = 'today' | 'week' | 'month' | 'custom'
type Tab = 'overview' | 'products' | 'payments' | 'categories'

interface SummaryData { totalRevenue: string | null; totalSalesCount: string | null }
interface TrendPoint { date: string; dailyRevenue: string }
interface TopProduct { productId: string; totalSold: string; totalRevenue: string; Product: { name: string; sku: string } }
interface LowStock { id: string; name: string; sku: string; stockQuantity: number; minStockLevel: number }
interface PaymentMethod { paymentMethod: string; count: string; revenue: string }
interface CategoryRevenue { category: string; revenue: string; unitsSold: string }

const PERIOD_LABELS: Record<Period, string> = {
  today: 'Today',
  week: 'This Week',
  month: 'This Month',
  custom: 'Custom Range',
}

const PAYMENT_COLORS: Record<string, string> = {
  cash: '#10b981',
  card: '#3b82f6',
  'm-pesa': '#43b02a',
  credit: '#f59e0b',
  other: '#6b7280',
}

function getDateRange(period: Period, customStart?: string, customEnd?: string) {
  if (period === 'custom' && customStart && customEnd) {
    const start = new Date(customStart)
    const end = new Date(customEnd)
    const days = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1
    return { startDate: customStart, endDate: customEnd, days }
  }
  const now = new Date()
  const end = now.toISOString().slice(0, 10)
  if (period === 'today') return { startDate: end, endDate: end, days: 1 }
  if (period === 'week') {
    const start = new Date(now)
    start.setDate(now.getDate() - 6)
    return { startDate: start.toISOString().slice(0, 10), endDate: end, days: 7 }
  }
  const start = new Date(now)
  start.setDate(now.getDate() - 29)
  return { startDate: start.toISOString().slice(0, 10), endDate: end, days: 30 }
}




export default function ReportsPage() {
  const { activeBranchId, activeBranchName } = useAuthStore()
  const [tab, setTab] = useState<Tab>('overview')
  const [period, setPeriod] = useState<Period>('week')
  const [customStart, setCustomStart] = useState('')
  const [customEnd, setCustomEnd] = useState('')
  const [pdfLoading, setPdfLoading] = useState(false)
  const [loading, setLoading] = useState(true)

  const [summary, setSummary] = useState<SummaryData | null>(null)
  const [trends, setTrends] = useState<TrendPoint[]>([])
  const [topProducts, setTopProducts] = useState<TopProduct[]>([])
  const [lowStock, setLowStock] = useState<LowStock[]>([])
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([])
  const [categories, setCategories] = useState<CategoryRevenue[]>([])

  useEffect(() => {
    const { startDate, endDate, days } = getDateRange(period, customStart, customEnd)
    const params: any = {}
    if (activeBranchId) params.branchId = activeBranchId

    setLoading(true)
    Promise.all([
      api.get('/reports/summary', { params: { ...params, startDate, endDate } }),
      api.get('/reports/trends', { params: { ...params, days } }),
      api.get('/reports/top-products', { params: { ...params, limit: 10 } }),
      api.get('/reports/low-stock', { params }),
      api.get('/reports/payment-methods', { params: { ...params, startDate, endDate } }),
      api.get('/reports/category-revenue', { params: { ...params, startDate, endDate } }),
    ])
      .then(([sumRes, trendRes, topRes, lowRes, pmRes, catRes]) => {
        setSummary(sumRes.data)
        setTrends(trendRes.data)
        setTopProducts(topRes.data)
        setLowStock(lowRes.data)
        setPaymentMethods(pmRes.data)
        setCategories(catRes.data)
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [period, customStart, customEnd, activeBranchId])

  const revenue = Number(summary?.totalRevenue ?? 0)
  const orderCount = Number(summary?.totalSalesCount ?? 0)
  const avgOrder = orderCount > 0 ? revenue / orderCount : 0
  const totalPaymentRevenue = paymentMethods.reduce((s, p) => s + Number(p.revenue), 0)


  const handleExportPDF = async () => {
    setPdfLoading(true)
    try {
      const { startDate, endDate } = getDateRange(period, customStart, customEnd)
      const periodLabel = period === 'custom'
        ? `${customStart} → ${customEnd}`
        : `${PERIOD_LABELS[period]} (${startDate} → ${endDate})`

      await generateReportPDF({
        period: periodLabel,
        branchName: activeBranchName ?? '',
        summary: {
          totalRevenue:    Number(summary?.totalRevenue   ?? 0),
          totalSalesCount: Number(summary?.totalSalesCount ?? 0),
          totalDiscount:   Number((summary as any)?.totalDiscount ?? 0),
          itemsSold:       Number((summary as any)?.itemsSold     ?? 0),
          avgOrderValue:   avgOrder,
        },
        trends: trends.map(t => ({ label: t.date.slice(5, 10), value: Number(t.dailyRevenue) })),
        topProducts: topProducts.map(p => ({
          name:      p.Product?.name ?? p.productId,
          sku:       p.Product?.sku  ?? '',
          unitsSold: Number(p.totalSold),
          revenue:   Number(p.totalRevenue),
        })),
        paymentMethods: paymentMethods.map(p => ({
          method:  p.paymentMethod,
          count:   Number(p.count),
          revenue: Number(p.revenue),
        })),
        categories: categories.map(c => ({
          category:  c.category,
          revenue:   Number(c.revenue),
          unitsSold: Number(c.unitsSold),
        })),
        lowStock: lowStock.map(p => ({
          name:     p.name,
          sku:      p.sku,
          stock:    p.stockQuantity,
          minStock: p.minStockLevel,
        })),
      })
    } catch (err) {
      console.error('PDF generation failed', err)
    } finally {
      setPdfLoading(false)
    }
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-[var(--sf-text)]">Reports & Analytics</h1>
          <p className="text-xs text-gray-400 mt-0.5">Comprehensive business insights</p>
        </div>
        <button
          onClick={handleExportPDF}
          disabled={loading || pdfLoading}
          className="flex items-center gap-2 px-4 py-2 bg-[var(--sf-blue)] hover:bg-[#1a1e4a] text-white rounded-xl text-xs font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {pdfLoading ? (
            <><Loader2 size={14} className="animate-spin" /> Generating…</>
          ) : (
            <><FileText size={14} /> Download PDF</>
          )}
        </button>
      </div>

      {/* Period Selector */}
      <div className="flex items-center gap-3 flex-wrap">
        <div className="flex bg-white border border-gray-200 rounded-xl p-1 gap-1">
          {(Object.keys(PERIOD_LABELS) as Period[]).map(p => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all',
                period === p ? 'bg-[var(--sf-blue)] text-white' : 'text-gray-500 hover:text-[var(--sf-text)]'
              )}
            >
              {PERIOD_LABELS[p]}
            </button>
          ))}
        </div>
        {period === 'custom' && (
          <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-xl px-3 py-1.5">
            <Calendar size={14} className="text-gray-400" />
            <input
              type="date"
              value={customStart}
              onChange={e => setCustomStart(e.target.value)}
              className="text-xs outline-none"
            />
            <span className="text-gray-300">→</span>
            <input
              type="date"
              value={customEnd}
              onChange={e => setCustomEnd(e.target.value)}
              className="text-xs outline-none"
            />
          </div>
        )}
      </div>


      {loading ? (
        <div className="py-20 flex items-center justify-center gap-3 text-gray-400">
          <Loader2 size={28} className="animate-spin" />
          <span className="text-sm">Loading reports…</span>
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            {[
              { label: 'Total Revenue', value: formatCurrency(revenue), icon: DollarSign, bg: 'bg-blue-50', color: 'text-blue-600' },
              { label: 'Total Orders', value: String(orderCount), icon: ShoppingCart, bg: 'bg-orange-50', color: 'text-orange-600' },
              { label: 'Avg Order', value: formatCurrency(avgOrder), icon: TrendingUp, bg: 'bg-purple-50', color: 'text-purple-600' },
              { label: 'Low Stock', value: String(lowStock.length), icon: AlertTriangle, bg: 'bg-red-50', color: 'text-red-500' },
            ].map(k => (
              <div key={k.label} className="bg-white rounded-xl px-4 py-4 border border-gray-100">
                <div className="flex items-center justify-between mb-3">
                  <div className={cn('w-9 h-9 rounded-lg flex items-center justify-center', k.bg)}>
                    <k.icon size={18} className={k.color} />
                  </div>
                </div>
                <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">{k.label}</p>
                <p className="text-xl font-black text-[var(--sf-text)] mt-0.5">{k.value}</p>
              </div>
            ))}
          </div>

          {/* Tabs */}
          <div className="flex gap-2 border-b border-gray-200">
            {[
              { id: 'overview', label: 'Overview', icon: BarChart3 },
              { id: 'products', label: 'Products', icon: Package },
              { id: 'payments', label: 'Payments', icon: CreditCard },
              { id: 'categories', label: 'Categories', icon: PieChart },
            ].map(t => (
              <button
                key={t.id}
                onClick={() => setTab(t.id as Tab)}
                className={cn(
                  'flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors',
                  tab === t.id
                    ? 'border-[var(--sf-orange)] text-[var(--sf-orange)]'
                    : 'border-transparent text-gray-400 hover:text-[var(--sf-text)]'
                )}
              >
                <t.icon size={14} />
                {t.label}
              </button>
            ))}
          </div>


          {/* Tab Content */}
          {tab === 'overview' && (
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
              {/* Sales Trend */}
              <div className="xl:col-span-2 bg-white rounded-xl border border-gray-100 p-5">
                <h3 className="font-bold text-sm text-[var(--sf-text)] mb-4">Sales Trend</h3>
                {trends.length > 0 ? (
                  <LineChart data={trends.map(t => ({ label: t.date.slice(5, 10), value: Number(t.dailyRevenue) }))} />
                ) : (
                  <div className="h-44 flex items-center justify-center text-gray-300 text-sm">No data</div>
                )}
              </div>

              {/* Low Stock */}
              <div className="bg-white rounded-xl border border-gray-100 p-5">
                <h3 className="font-bold text-sm text-[var(--sf-text)] mb-4">Low Stock Alerts</h3>
                {lowStock.length === 0 ? (
                  <div className="py-8 text-center text-gray-300 text-sm">All stock OK</div>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {lowStock.slice(0, 8).map(p => (
                      <div
                        key={p.id}
                        className={cn(
                          'rounded-xl px-3 py-2.5 border',
                          p.stockQuantity === 0 ? 'bg-red-50 border-red-100' : 'bg-amber-50 border-amber-100'
                        )}
                      >
                        <p className="text-xs font-semibold text-[var(--sf-text)] truncate">{p.name}</p>
                        <div className="flex justify-between items-center mt-0.5">
                          <span className="text-[10px] text-gray-400 font-mono">{p.sku}</span>
                          <span className={cn('text-xs font-black', p.stockQuantity === 0 ? 'text-red-500' : 'text-amber-600')}>
                            {p.stockQuantity} left
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}


          {tab === 'products' && (
            <div className="bg-white rounded-xl border border-gray-100 p-5">
              <h3 className="font-bold text-sm text-[var(--sf-text)] mb-4">Top Selling Products</h3>
              {topProducts.length === 0 ? (
                <div className="py-12 text-center text-gray-300 text-sm">No sales data</div>
              ) : (
                <div className="space-y-3">
                  {topProducts.map((p, i) => {
                    const maxUnits = Number(topProducts[0].totalSold)
                    const pct = (Number(p.totalSold) / maxUnits) * 100
                    return (
                      <div key={p.productId} className="flex items-center gap-3">
                        <span className="w-6 text-xs font-bold text-gray-400">{i + 1}</span>
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between items-center mb-1.5">
                            <p className="text-xs font-semibold text-[var(--sf-text)] truncate">{p.Product?.name ?? p.productId}</p>
                            <span className="text-xs text-gray-400 ml-2">{p.totalSold} units</span>
                          </div>
                          <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-700"
                              style={{
                                width: `${pct}%`,
                                background: i === 0 ? 'var(--sf-orange)' : i === 1 ? 'var(--sf-blue)' : '#94a3b8',
                              }}
                            />
                          </div>
                        </div>
                        <span className="text-xs font-bold text-[var(--sf-text)] w-24 text-right">
                          {formatCurrency(Number(p.totalRevenue))}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}


          {tab === 'payments' && (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              <div className="bg-white rounded-xl border border-gray-100 p-5">
                <h3 className="font-bold text-sm text-[var(--sf-text)] mb-4">Payment Method Breakdown</h3>
                {paymentMethods.length === 0 ? (
                  <div className="py-12 text-center text-gray-300 text-sm">No payment data</div>
                ) : (
                  <div className="space-y-3">
                    {paymentMethods.map(pm => {
                      const pct = totalPaymentRevenue > 0 ? (Number(pm.revenue) / totalPaymentRevenue) * 100 : 0
                      return (
                        <div key={pm.paymentMethod} className="space-y-1.5">
                          <div className="flex justify-between items-center">
                            <span className="text-xs font-semibold text-[var(--sf-text)] capitalize">{pm.paymentMethod}</span>
                            <span className="text-xs text-gray-400">{pm.count} orders</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-3 bg-gray-100 rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-700"
                                style={{ width: `${pct}%`, background: PAYMENT_COLORS[pm.paymentMethod] || '#6b7280' }}
                              />
                            </div>
                            <span className="text-xs font-bold text-[var(--sf-text)] w-24 text-right">
                              {formatCurrency(Number(pm.revenue))}
                            </span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>

              <div className="bg-white rounded-xl border border-gray-100 p-5">
                <h3 className="font-bold text-sm text-[var(--sf-text)] mb-4">Payment Summary</h3>
                <div className="space-y-2">
                  {paymentMethods.map(pm => (
                    <div key={pm.paymentMethod} className="flex justify-between items-center py-2 border-b border-gray-50 last:border-0">
                      <span className="text-sm text-gray-500 capitalize">{pm.paymentMethod}</span>
                      <span className="text-sm font-semibold text-[var(--sf-text)]">{formatCurrency(Number(pm.revenue))}</span>
                    </div>
                  ))}
                  <div className="flex justify-between items-center py-2 pt-3 border-t-2 border-gray-200">
                    <span className="text-sm font-bold text-[var(--sf-text)]">Total</span>
                    <span className="text-sm font-black text-[var(--sf-orange)]">{formatCurrency(totalPaymentRevenue)}</span>
                  </div>
                </div>
              </div>
            </div>
          )}


          {tab === 'categories' && (
            <div className="bg-white rounded-xl border border-gray-100 p-5">
              <h3 className="font-bold text-sm text-[var(--sf-text)] mb-4">Revenue by Category</h3>
              {categories.length === 0 ? (
                <div className="py-12 text-center text-gray-300 text-sm">No category data</div>
              ) : (
                <div className="space-y-3">
                  {categories.map((cat, i) => {
                    const maxRev = Number(categories[0].revenue)
                    const pct = (Number(cat.revenue) / maxRev) * 100
                    return (
                      <div key={i} className="flex items-center gap-3">
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between items-center mb-1.5">
                            <p className="text-xs font-semibold text-[var(--sf-text)]">{cat.category}</p>
                            <span className="text-xs text-gray-400 ml-2">{cat.unitsSold} units</span>
                          </div>
                          <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full bg-[var(--sf-orange)] transition-all duration-700"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                        <span className="text-xs font-bold text-[var(--sf-text)] w-24 text-right">
                          {formatCurrency(Number(cat.revenue))}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  )
}


function LineChart({ data }: { data: { label: string; value: number }[] }) {
  if (data.length < 2) return <div className="h-44 flex items-center justify-center text-gray-300 text-sm">Not enough data</div>
  const W = 600, H = 180, PAD = { top: 20, right: 16, bottom: 32, left: 52 }
  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom
  const max = Math.max(...data.map(d => d.value), 1)
  const xScale = (i: number) => PAD.left + (i / (data.length - 1)) * innerW
  const yScale = (v: number) => PAD.top + innerH - (v / max) * innerH
  const points = data.map((d, i) => ({ x: xScale(i), y: yScale(d.value), ...d }))
  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${PAD.top + innerH} L ${points[0].x} ${PAD.top + innerH} Z`
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(t => ({ v: t * max, y: yScale(t * max) }))

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: 180 }}>
      <defs>
        <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--sf-orange)" stopOpacity="0.15" />
          <stop offset="100%" stopColor="var(--sf-orange)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {yTicks.map((t, i) => (
        <g key={i}>
          <line x1={PAD.left} y1={t.y} x2={W - PAD.right} y2={t.y} stroke="#f1f5f9" strokeWidth="1" />
          <text x={PAD.left - 6} y={t.y + 4} textAnchor="end" fontSize="10" fill="#94a3b8" fontFamily="sans-serif">
            {t.v >= 1000 ? `${(t.v / 1000).toFixed(0)}k` : String(Math.round(t.v))}
          </text>
        </g>
      ))}
      <path d={areaPath} fill="url(#areaGrad)" />
      <path d={linePath} fill="none" stroke="var(--sf-orange)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {points.map((p, i) => (
        <g key={i}>
          <circle cx={p.x} cy={p.y} r="4" fill="white" stroke="var(--sf-orange)" strokeWidth="2" />
          <text x={p.x} y={H - 6} textAnchor="middle" fontSize="10" fill="#94a3b8" fontFamily="sans-serif">{p.label}</text>
        </g>
      ))}
    </svg>
  )
}
