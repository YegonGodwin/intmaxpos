import { useState } from 'react'
import {
  TrendingUp, ArrowUpRight, ArrowDownRight,
  ShoppingBag, Users, DollarSign, Download,
  BarChart2, CreditCard,
} from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'

// ─── Mock datasets per period ─────────────────────────────────────────────────
const DATA = {
  today: {
    kpis: { sales: 18450, orders: 142, customers: 4, avgOrder: 129.93 },
    trend: [
      { label: '8am',  value: 1200 }, { label: '9am',  value: 2800 },
      { label: '10am', value: 3500 }, { label: '11am', value: 4100 },
      { label: '12pm', value: 5200 }, { label: '1pm',  value: 4800 },
      { label: '2pm',  value: 3900 }, { label: '3pm',  value: 2100 },
    ],
    payments: { cash: 55, card: 20, gcash: 15, maya: 10 },
    topProducts: [
      { name: 'Fresh Milk 1L',       units: 38, revenue: 5890 },
      { name: 'Arabica Coffee 500g', units: 22, revenue: 18700 },
      { name: 'Cooking Oil 2L',      units: 18, revenue: 8100 },
      { name: 'Premium Rice 5kg',    units: 15, revenue: 4800 },
      { name: 'Canned Tuna 180g',    units: 50, revenue: 2250 },
    ],
  },
  week: {
    kpis: { sales: 125400, orders: 980, customers: 48, avgOrder: 127.96 },
    trend: [
      { label: 'Mon', value: 12000 }, { label: 'Tue', value: 15000 },
      { label: 'Wed', value: 18000 }, { label: 'Thu', value: 14000 },
      { label: 'Fri', value: 22000 }, { label: 'Sat', value: 28000 },
      { label: 'Sun', value: 16400 },
    ],
    payments: { cash: 48, card: 22, gcash: 18, maya: 12 },
    topProducts: [
      { name: 'Fresh Milk 1L',       units: 210, revenue: 32550 },
      { name: 'Arabica Coffee 500g', units: 145, revenue: 123250 },
      { name: 'Cooking Oil 2L',      units: 98,  revenue: 44100 },
      { name: 'Premium Rice 5kg',    units: 87,  revenue: 27840 },
      { name: 'Canned Tuna 180g',    units: 320, revenue: 14400 },
    ],
  },
  month: {
    kpis: { sales: 520800, orders: 4120, customers: 186, avgOrder: 126.41 },
    trend: [
      { label: 'W1', value: 118000 }, { label: 'W2', value: 132000 },
      { label: 'W3', value: 145000 }, { label: 'W4', value: 125800 },
    ],
    payments: { cash: 45, card: 25, gcash: 20, maya: 10 },
    topProducts: [
      { name: 'Fresh Milk 1L',       units: 890,  revenue: 137950 },
      { name: 'Arabica Coffee 500g', units: 612,  revenue: 520200 },
      { name: 'Cooking Oil 2L',      units: 410,  revenue: 184500 },
      { name: 'Premium Rice 5kg',    units: 380,  revenue: 121600 },
      { name: 'Canned Tuna 180g',    units: 1240, revenue: 55800  },
    ],
  },
}

type Period = 'today' | 'week' | 'month'

const PERIOD_LABELS: Record<Period, string> = {
  today: 'Today',
  week:  'This Week',
  month: 'This Month',
}

const PAYMENT_COLORS: Record<string, string> = {
  cash:  '#22c55e',
  card:  '#3b82f6',
  gcash: '#60a5fa',
  maya:  '#10b981',
}

export default function ReportsPage() {
  const [period, setPeriod] = useState<Period>('week')
  const d = DATA[period]

  const prevKpis = { sales: d.kpis.sales * 0.88, orders: d.kpis.orders * 0.95, customers: d.kpis.customers * 1.025, avgOrder: d.kpis.avgOrder * 0.982 }
  const pct = (curr: number, prev: number) => {
    const p = ((curr - prev) / prev) * 100
    return { val: Math.abs(p).toFixed(1) + '%', up: p >= 0 }
  }

  const kpis = [
    { label: 'Gross Sales',    value: formatCurrency(d.kpis.sales),   raw: d.kpis.sales,    prev: prevKpis.sales,    icon: DollarSign, iconBg: 'bg-blue-50',   iconColor: 'text-blue-600'   },
    { label: 'Total Orders',   value: String(d.kpis.orders),          raw: d.kpis.orders,   prev: prevKpis.orders,   icon: ShoppingBag,iconBg: 'bg-orange-50', iconColor: 'text-orange-600' },
    { label: 'New Customers',  value: String(d.kpis.customers),       raw: d.kpis.customers,prev: prevKpis.customers,icon: Users,      iconBg: 'bg-green-50',  iconColor: 'text-green-600'  },
    { label: 'Avg Order Value',value: formatCurrency(d.kpis.avgOrder),raw: d.kpis.avgOrder, prev: prevKpis.avgOrder, icon: TrendingUp, iconBg: 'bg-purple-50', iconColor: 'text-purple-600' },
  ]

  return (
    <div className="space-y-5">

      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-[var(--sf-text)]">Reports & Analytics</h1>
          <p className="text-xs text-gray-400 mt-0.5">Business performance overview</p>
        </div>
        <div className="flex items-center gap-2">
          {/* Period selector */}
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
          <button className="flex items-center gap-2 px-4 py-2 bg-[var(--sf-blue)] hover:bg-[#1a1e4a] text-white rounded-xl text-xs font-semibold transition-colors">
            <Download size={14} />
            Export
          </button>
        </div>
      </div>

      {/* ── KPI cards ───────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {kpis.map(k => {
          const change = pct(k.raw, k.prev)
          return (
            <div key={k.label} className="bg-white rounded-xl px-4 py-4 border border-gray-100 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <div className={cn('w-9 h-9 rounded-lg flex items-center justify-center', k.iconBg)}>
                  <k.icon size={18} className={k.iconColor} />
                </div>
                <span className={cn(
                  'flex items-center gap-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full',
                  change.up ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600'
                )}>
                  {change.up ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}
                  {change.val}
                </span>
              </div>
              <div>
                <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">{k.label}</p>
                <p className="text-xl font-black text-[var(--sf-text)] leading-tight mt-0.5">{k.value}</p>
              </div>
            </div>
          )
        })}
      </div>

      {/* ── Charts row ──────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">

        {/* Line chart */}
        <div className="xl:col-span-2 bg-white rounded-xl border border-gray-100 p-5">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2">
              <BarChart2 size={16} className="text-[var(--sf-orange)]" />
              <h3 className="font-bold text-sm text-[var(--sf-text)]">Sales Trend</h3>
            </div>
            <span className="text-xs text-gray-400">{PERIOD_LABELS[period]}</span>
          </div>
          <LineChart data={d.trend} />
        </div>

        {/* Donut chart */}
        <div className="bg-white rounded-xl border border-gray-100 p-5">
          <div className="flex items-center gap-2 mb-5">
            <CreditCard size={16} className="text-[var(--sf-orange)]" />
            <h3 className="font-bold text-sm text-[var(--sf-text)]">Payment Methods</h3>
          </div>
          <DonutChart data={d.payments} />
        </div>
      </div>

      {/* ── Bottom row ──────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">

        {/* Top products */}
        <div className="bg-white rounded-xl border border-gray-100 p-5">
          <h3 className="font-bold text-sm text-[var(--sf-text)] mb-4">Top Selling Products</h3>
          <div className="space-y-3">
            {d.topProducts.map((p, i) => {
              const maxUnits = d.topProducts[0].units
              return (
                <div key={i} className="flex items-center gap-3">
                  <span className="w-5 text-xs font-bold text-gray-400 shrink-0">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-center mb-1">
                      <p className="text-xs font-semibold text-[var(--sf-text)] truncate">{p.name}</p>
                      <span className="text-xs text-gray-400 shrink-0 ml-2">{p.units} units</span>
                    </div>
                    <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-700"
                        style={{
                          width: `${(p.units / maxUnits) * 100}%`,
                          background: i === 0 ? 'var(--sf-orange)' : i === 1 ? 'var(--sf-blue)' : '#94a3b8',
                        }}
                      />
                    </div>
                  </div>
                  <span className="text-xs font-bold text-[var(--sf-text)] shrink-0 w-20 text-right">{formatCurrency(p.revenue)}</span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Sales summary table */}
        <div className="bg-white rounded-xl border border-gray-100 p-5">
          <h3 className="font-bold text-sm text-[var(--sf-text)] mb-4">Period Summary</h3>
          <div className="space-y-2">
            {[
              { label: 'Gross Sales',     value: formatCurrency(d.kpis.sales)                    },
              { label: 'VAT Collected',   value: formatCurrency(d.kpis.sales * 0.12)             },
              { label: 'Net Sales',       value: formatCurrency(d.kpis.sales * 0.88)             },
              { label: 'Total Discounts', value: formatCurrency(d.kpis.sales * 0.02)             },
              { label: 'Refunds',         value: formatCurrency(d.kpis.sales * 0.015)            },
              { label: 'Net Revenue',     value: formatCurrency(d.kpis.sales * 0.88 * 0.985), bold: true },
            ].map((row, i) => (
              <div key={i} className={cn('flex justify-between items-center py-2', i < 5 && 'border-b border-gray-50')}>
                <span className={cn('text-sm', row.bold ? 'font-bold text-[var(--sf-text)]' : 'text-gray-500')}>{row.label}</span>
                <span className={cn('text-sm', row.bold ? 'font-black text-[var(--sf-orange)]' : 'font-semibold text-[var(--sf-text)]')}>{row.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Projection banner ───────────────────────────────────────────── */}
      <div className="bg-[var(--sf-blue)] rounded-xl px-6 py-5 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center shrink-0">
            <TrendingUp size={20} className="text-[var(--sf-orange)]" />
          </div>
          <div>
            <p className="text-white font-bold text-sm">Sales Projection</p>
            <p className="text-white/60 text-xs mt-0.5">
              Estimated next period: <span className="text-[var(--sf-orange)] font-bold">{formatCurrency(d.kpis.sales * 1.08)}</span>
            </p>
          </div>
        </div>
        <button className="px-4 py-2 bg-white text-[var(--sf-blue)] font-bold rounded-xl text-xs hover:bg-gray-100 transition-colors shrink-0">
          Download PDF
        </button>
      </div>
    </div>
  )
}

// ─── SVG Line Chart ───────────────────────────────────────────────────────────
function LineChart({ data }: { data: { label: string; value: number }[] }) {
  const W = 600, H = 180, PAD = { top: 20, right: 16, bottom: 32, left: 52 }
  const innerW = W - PAD.left - PAD.right
  const innerH = H - PAD.top - PAD.bottom

  const max = Math.max(...data.map(d => d.value))
  const min = 0

  const xScale = (i: number) => PAD.left + (i / (data.length - 1)) * innerW
  const yScale = (v: number) => PAD.top + innerH - ((v - min) / (max - min)) * innerH

  const points = data.map((d, i) => ({ x: xScale(i), y: yScale(d.value), ...d }))
  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ')
  const areaPath = `${linePath} L ${points[points.length - 1].x} ${PAD.top + innerH} L ${points[0].x} ${PAD.top + innerH} Z`

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(t => ({ v: min + t * (max - min), y: yScale(min + t * (max - min)) }))

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: 180 }}>
      <defs>
        <linearGradient id="areaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%"   stopColor="var(--sf-orange)" stopOpacity="0.15" />
          <stop offset="100%" stopColor="var(--sf-orange)" stopOpacity="0"    />
        </linearGradient>
      </defs>

      {/* Y grid lines */}
      {yTicks.map((t, i) => (
        <g key={i}>
          <line x1={PAD.left} y1={t.y} x2={W - PAD.right} y2={t.y} stroke="#f1f5f9" strokeWidth="1" />
          <text x={PAD.left - 6} y={t.y + 4} textAnchor="end" fontSize="10" fill="#94a3b8" fontFamily="Poppins, sans-serif">
            {t.v >= 1000 ? `Ksh ${(t.v / 1000).toFixed(0)}k` : `Ksh ${t.v}`}
          </text>
        </g>
      ))}

      {/* Area fill */}
      <path d={areaPath} fill="url(#areaGrad)" />

      {/* Line */}
      <path d={linePath} fill="none" stroke="var(--sf-orange)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />

      {/* Points + labels */}
      {points.map((p, i) => (
        <g key={i}>
          <circle cx={p.x} cy={p.y} r="4" fill="white" stroke="var(--sf-orange)" strokeWidth="2" />
          <text x={p.x} y={H - 6} textAnchor="middle" fontSize="10" fill="#94a3b8" fontFamily="Poppins, sans-serif">
            {p.label}
          </text>
        </g>
      ))}
    </svg>
  )
}

// ─── SVG Donut Chart ──────────────────────────────────────────────────────────
function DonutChart({ data }: { data: Record<string, number> }) {
  const total  = Object.values(data).reduce((s, v) => s + v, 0)
  const cx = 80, cy = 80, r = 60, stroke = 28
  const circumference = 2 * Math.PI * r

  let offset = 0
  const slices = Object.entries(data).map(([key, pct]) => {
    const dash  = (pct / 100) * circumference
    const gap   = circumference - dash
    const slice = { key, pct, dash, gap, offset, color: PAYMENT_COLORS[key] ?? '#94a3b8' }
    offset += dash
    return slice
  })

  return (
    <div className="flex flex-col items-center gap-4">
      <svg viewBox="0 0 160 160" className="w-40 h-40">
        {slices.map(s => (
          <circle
            key={s.key}
            cx={cx} cy={cy} r={r}
            fill="none"
            stroke={s.color}
            strokeWidth={stroke}
            strokeDasharray={`${s.dash} ${s.gap}`}
            strokeDashoffset={-s.offset + circumference / 4}
            style={{ transition: 'stroke-dasharray 0.6s ease' }}
          />
        ))}
        <text x={cx} y={cy - 6} textAnchor="middle" fontSize="18" fontWeight="800" fill="var(--sf-text)" fontFamily="Poppins, sans-serif">
          {total}%
        </text>
        <text x={cx} y={cy + 12} textAnchor="middle" fontSize="9" fill="#94a3b8" fontFamily="Poppins, sans-serif">
          TOTAL
        </text>
      </svg>

      <div className="w-full space-y-2">
        {slices.map(s => (
          <div key={s.key} className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: s.color }} />
              <span className="text-xs font-semibold text-gray-600 capitalize">{s.key}</span>
            </div>
            <span className="text-xs font-bold text-[var(--sf-text)]">{s.pct}%</span>
          </div>
        ))}
      </div>
    </div>
  )
}
