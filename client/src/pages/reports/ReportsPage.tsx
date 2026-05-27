import { useState, useEffect } from 'react'
import {
  TrendingUp, ArrowUpRight, ArrowDownRight,
  ShoppingBag, Users, DollarSign, Download,
  BarChart2, CreditCard, Loader2,
} from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'
import api from '@/lib/api'
import { useAuthStore } from '@/store/authStore'

type Period = 'today' | 'week' | 'month'

const PERIOD_LABELS: Record<Period, string> = {
  today: 'Today',
  week:  'This Week',
  month: 'This Month',
}

function getDateRange(period: Period): { startDate: string; endDate: string; days: number } {
  const now = new Date()
  const end = now.toISOString().slice(0, 10)
  if (period === 'today') {
    return { startDate: end, endDate: end, days: 1 }
  }
  if (period === 'week') {
    const start = new Date(now); start.setDate(now.getDate() - 6)
    return { startDate: start.toISOString().slice(0, 10), endDate: end, days: 7 }
  }
  const start = new Date(now); start.setDate(now.getDate() - 29)
  return { startDate: start.toISOString().slice(0, 10), endDate: end, days: 30 }
}

interface SummaryData { totalRevenue: string | null; totalSalesCount: string | null }
interface TrendPoint  { date: string; dailyRevenue: string }
interface TopProduct  { productId: string; totalSold: string; totalRevenue: string; Product: { name: string; sku: string } }
interface LowStock    { id: string; name: string; sku: string; stockQuantity: number; minStockLevel: number }

export default function ReportsPage() {
  const { activeBranchId } = useAuthStore()
  const [period, setPeriod]           = useState<Period>('week')
  const [loading, setLoading]         = useState(true)
  const [summary, setSummary]         = useState<SummaryData | null>(null)
  const [trends, setTrends]           = useState<TrendPoint[]>([])
  const [topProducts, setTopProducts] = useState<TopProduct[]>([])
  const [lowStock, setLowStock]       = useState<LowStock[]>([])

  useEffect(() => {
    const { startDate, endDate, days } = getDateRange(period)
    const params: any = {}
    if (activeBranchId) params.branchId = activeBranchId

    setLoading(true)
    Promise.all([
      api.get('/reports/summary',      { params: { ...params, startDate, endDate } }),
      api.get('/reports/trends',       { params: { ...params, days } }),
      api.get('/reports/top-products', { params: { ...params, limit: 5 } }),
      api.get('/reports/low-stock',    { params }),
    ])
      .then(([sumRes, trendRes, topRes, lowRes]) => {
        setSummary(sumRes.data)
        setTrends(trendRes.data)
        setTopProducts(topRes.data)
        setLowStock(lowRes.data)
      })
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [period, activeBranchId])

  const revenue    = Number(summary?.totalRevenue ?? 0)
  const orderCount = Number(summary?.totalSalesCount ?? 0)
  const avgOrder   = orderCount > 0 ? revenue / orderCount : 0

  const kpis = [
    { label: 'Gross Sales',     value: formatCurrency(revenue),    icon: DollarSign, iconBg: 'bg-blue-50',   iconColor: 'text-blue-600'   },
    { label: 'Total Orders',    value: String(orderCount),         icon: ShoppingBag,iconBg: 'bg-orange-50', iconColor: 'text-orange-600' },
    { label: 'Low Stock Items', value: String(lowStock.length),    icon: Users,      iconBg: 'bg-red-50',    iconColor: 'text-red-500'    },
    { label: 'Avg Order Value', value: formatCurrency(avgOrder),   icon: TrendingUp, iconBg: 'bg-purple-50', iconColor: 'text-purple-600' },
  ]

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-[var(--sf-text)]">Reports & Analytics</h1>
          <p className="text-xs text-gray-400 mt-0.5">Business performance overview</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex bg-white border border-gray-200 rounded-xl p-1 gap-1">
            {(Object.keys(PERIOD_LABELS) as Period[]).map(p => (
              <button key={p} onClick={() => setPeriod(p)}
                className={cn('px-3 py-1.5 rounded-lg text-xs font-semibold transition-all',
                  period === p ? 'bg-[var(--sf-blue)] text-white' : 'text-gray-500 hover:text-[var(--sf-text)]'
                )}>
                {PERIOD_LABELS[p]}
              </button>
            ))}
          </div>
          <button className="flex items-center gap-2 px-4 py-2 bg-[var(--sf-blue)] hover:bg-[#1a1e4a] text-white rounded-xl text-xs font-semibold transition-colors">
            <Download size={14} /> Export
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-20 flex items-center justify-center gap-3 text-gray-400">
          <Loader2 size={28} className="animate-spin" /><span className="text-sm">Loading reports…</span>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
            {kpis.map(k => (
              <div key={k.label} className="bg-white rounded-xl px-4 py-4 border border-gray-100 flex flex-col gap-3">
                <div className="flex items-center justify-between">
                  <div className={cn('w-9 h-9 rounded-lg flex items-center justify-center', k.iconBg)}>
                    <k.icon size={18} className={k.iconColor} />
                  </div>
                  <span className="flex items-center gap-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full bg-green-50 text-green-700">
                    <ArrowUpRight size={11} /> Live
                  </span>
                </div>
                <div>
                  <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">{k.label}</p>
                  <p className="text-xl font-black text-[var(--sf-text)] leading-tight mt-0.5">{k.value}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
            <div className="xl:col-span-2 bg-white rounded-xl border border-gray-100 p-5">
              <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-2">
                  <BarChart2 size={16} className="text-[var(--sf-orange)]" />
                  <h3 className="font-bold text-sm text-[var(--sf-text)]">Sales Trend</h3>
                </div>
                <span className="text-xs text-gray-400">{PERIOD_LABELS[period]}</span>
              </div>
              {trends.length > 0
                ? <LineChart data={trends.map(t => ({ label: t.date.slice(5), value: Number(t.dailyRevenue) }))} />
                : <div className="h-44 flex items-center justify-center text-gray-300 text-sm">No trend data for this period</div>
              }
            </div>

            <div className="bg-white rounded-xl border border-gray-100 p-5">
              <div className="flex items-center gap-2 mb-5">
                <CreditCard size={16} className="text-[var(--sf-orange)]" />
                <h3 className="font-bold text-sm text-[var(--sf-text)]">Low Stock Alerts</h3>
              </div>
              {lowStock.length === 0 ? (
                <div className="py-8 flex flex-col items-center text-gray-300 gap-2">
                  <ArrowDownRight size={28} strokeWidth={1.2} />
                  <p className="text-sm">All stock levels OK</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {lowStock.slice(0, 6).map(p => (
                    <div key={p.id} className={cn('rounded-xl px-3 py-2.5 border', p.stockQuantity === 0 ? 'bg-red-50 border-red-100' : 'bg-amber-50 border-amber-100')}>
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

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <div className="bg-white rounded-xl border border-gray-100 p-5">
              <h3 className="font-bold text-sm text-[var(--sf-text)] mb-4">Top Selling Products</h3>
              {topProducts.length === 0 ? (
                <div className="py-8 flex items-center justify-center text-gray-300 text-sm">No sales data yet</div>
              ) : (
                <div className="space-y-3">
                  {topProducts.map((p, i) => {
                    const maxUnits = Number(topProducts[0].totalSold)
                    return (
                      <div key={p.productId} className="flex items-center gap-3">
                        <span className="w-5 text-xs font-bold text-gray-400 shrink-0">{i + 1}</span>
                        <div className="flex-1 min-w-0">
                          <div className="flex justify-between items-center mb-1">
                            <p className="text-xs font-semibold text-[var(--sf-text)] truncate">{p.Product?.name ?? p.productId}</p>
                            <span className="text-xs text-gray-400 shrink-0 ml-2">{p.totalSold} units</span>
                          </div>
                          <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                            <div className="h-full rounded-full transition-all duration-700"
                              style={{ width: `${(Number(p.totalSold) / maxUnits) * 100}%`, background: i === 0 ? 'var(--sf-orange)' : i === 1 ? 'var(--sf-blue)' : '#94a3b8' }} />
                          </div>
                        </div>
                        <span className="text-xs font-bold text-[var(--sf-text)] shrink-0 w-20 text-right">{formatCurrency(Number(p.totalRevenue))}</span>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl border border-gray-100 p-5">
              <h3 className="font-bold text-sm text-[var(--sf-text)] mb-4">Period Summary</h3>
              <div className="space-y-2">
                {[
                  { label: 'Gross Sales',     value: formatCurrency(revenue)              },
                  { label: 'VAT Collected',   value: formatCurrency(revenue * 0.16)       },
                  { label: 'Net Sales',       value: formatCurrency(revenue * 0.84)       },
                  { label: 'Total Orders',    value: String(orderCount)                   },
                  { label: 'Avg Order Value', value: formatCurrency(avgOrder)             },
                  { label: 'Net Revenue',     value: formatCurrency(revenue * 0.84), bold: true },
                ].map((row, i) => (
                  <div key={i} className={cn('flex justify-between items-center py-2', i < 5 && 'border-b border-gray-50')}>
                    <span className={cn('text-sm', row.bold ? 'font-bold text-[var(--sf-text)]' : 'text-gray-500')}>{row.label}</span>
                    <span className={cn('text-sm', row.bold ? 'font-black text-[var(--sf-orange)]' : 'font-semibold text-[var(--sf-text)]')}>{row.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-[var(--sf-blue)] rounded-xl px-6 py-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center shrink-0">
                <TrendingUp size={20} className="text-[var(--sf-orange)]" />
              </div>
              <div>
                <p className="text-white font-bold text-sm">Sales Projection</p>
                <p className="text-white/60 text-xs mt-0.5">
                  Estimated next period: <span className="text-[var(--sf-orange)] font-bold">{formatCurrency(revenue * 1.08)}</span>
                </p>
              </div>
            </div>
            <button className="px-4 py-2 bg-white text-[var(--sf-blue)] font-bold rounded-xl text-xs hover:bg-gray-100 transition-colors shrink-0">
              Download PDF
            </button>
          </div>
        </>
      )}
    </div>
  )
}

function LineChart({ data }: { data: { label: string; value: number }[] }) {
  if (data.length < 2) return null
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
          <stop offset="0%"   stopColor="var(--sf-orange)" stopOpacity="0.15" />
          <stop offset="100%" stopColor="var(--sf-orange)" stopOpacity="0"    />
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
