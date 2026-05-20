import { useNavigate } from 'react-router-dom'
import {
  TrendingUp, ShoppingBag, Package, ArrowLeftRight,
  AlertTriangle, ArrowUpRight, CheckCircle2, Clock,
  Truck, ShoppingCart, BarChart2, Users,
} from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'

// ─── Mock data ────────────────────────────────────────────────────────────────
const TODAY_SALES   = 14800
const SALES_TARGET  = 20000
const salesPct      = Math.round((TODAY_SALES / SALES_TARGET) * 100)

const KPI = [
  { label: "Today's Sales",   value: formatCurrency(TODAY_SALES), change: '+11.4%', up: true,  icon: TrendingUp,  bg: 'bg-blue-50',   color: 'text-blue-600'   },
  { label: 'Transactions',    value: '118',                       change: '+6.2%',  up: true,  icon: ShoppingBag, bg: 'bg-orange-50', color: 'text-orange-600' },
  { label: 'Items Sold',      value: '342',                       change: '+9.8%',  up: true,  icon: Package,     bg: 'bg-purple-50', color: 'text-purple-600' },
  { label: 'Low Stock',       value: '7',                         change: '+2',     up: false, icon: AlertTriangle,bg:'bg-red-50',    color: 'text-red-500'    },
]

const LOW_STOCK = [
  { name: 'Organic Eggs (12pcs)', sku: 'DAI-002', stock: 0,  status: 'out'  },
  { name: 'Apple Juice 1.5L',     sku: 'BEV-002', stock: 2,  status: 'low'  },
  { name: 'Whole Wheat Bread',    sku: 'BAK-001', stock: 5,  status: 'low'  },
  { name: 'Mineral Water 6L',     sku: 'BEV-003', stock: 3,  status: 'low'  },
  { name: 'Cooking Oil 2L',       sku: 'PAN-001', stock: 8,  status: 'low'  },
]

const PENDING_TRANSFERS = [
  { id: 'TRF-0043', from: 'Branch 01 - Makati', to: 'Branch 03 - QC', items: 1, time: '11:00 AM' },
  { id: 'TRF-0039', from: 'Main Warehouse',     to: 'Branch 01',      items: 2, time: '1:00 PM'  },
]

const RECENT_ORDERS = [
  { id: 'TRX-9821', cashier: 'Jane Smith', total: 1250.50, time: '10:30 AM', status: 'completed' },
  { id: 'TRX-9820', cashier: 'John Doe',   total: 450.00,  time: '9:45 AM',  status: 'completed' },
  { id: 'TRX-9819', cashier: 'Jane Smith', total: 890.00,  time: '9:20 AM',  status: 'refunded'  },
  { id: 'TRX-9818', cashier: 'John Doe',   total: 2100.00, time: '8:55 AM',  status: 'completed' },
]

export default function ManagerDashboard() {
  const navigate = useNavigate()
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'

  return (
    <div className="space-y-6">

      {/* ── Greeting ──────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-[var(--sf-text)]">{greeting}, Manager 👋</h1>
          <p className="text-sm text-gray-400 mt-0.5">Branch 01 — Makati · {new Date().toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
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

      {/* ── KPI cards ─────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {KPI.map(k => (
          <div key={k.label} className="bg-white rounded-xl px-5 py-4 border border-gray-100 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center', k.bg)}>
                <k.icon size={20} className={k.color} />
              </div>
              <span className={cn('flex items-center gap-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full', k.up ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600')}>
                {k.up ? <ArrowUpRight size={11} /> : <AlertTriangle size={11} />}{k.change}
              </span>
            </div>
            <div>
              <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">{k.label}</p>
              <p className="text-2xl font-black text-[var(--sf-text)] leading-tight mt-0.5">{k.value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Sales target progress ──────────────────────────────────────── */}
      <div className="bg-[var(--sf-blue)] rounded-xl px-6 py-5 text-white">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="text-white/60 text-xs font-semibold uppercase tracking-wider">Daily Sales Target</p>
            <p className="text-2xl font-black mt-0.5">
              {formatCurrency(TODAY_SALES)}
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
          {formatCurrency(SALES_TARGET - TODAY_SALES)} remaining to hit today's target
        </p>
      </div>

      {/* ── Main grid ─────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">

        {/* Recent orders */}
        <div className="xl:col-span-2 bg-white rounded-xl border border-gray-100 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-[var(--sf-text)]">Recent Transactions</h3>
            <button onClick={() => navigate('/orders')} className="text-xs text-[var(--sf-orange)] font-semibold hover:underline flex items-center gap-1">
              View all <ArrowUpRight size={12} />
            </button>
          </div>
          <div className="space-y-2">
            {RECENT_ORDERS.map(o => (
              <div key={o.id} className="flex items-center gap-3 py-2 border-b border-gray-50 last:border-0">
                <div className={cn('w-2 h-2 rounded-full shrink-0', o.status === 'completed' ? 'bg-green-500' : 'bg-amber-500')} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[var(--sf-text)]">#{o.id}</p>
                  <p className="text-[10px] text-gray-400">{o.cashier} · {o.time}</p>
                </div>
                <span className={cn('text-sm font-bold shrink-0', o.status === 'refunded' ? 'text-red-500' : 'text-[var(--sf-text)]')}>
                  {o.status === 'refunded' ? '-' : ''}{formatCurrency(o.total)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Pending transfers */}
        <div className="bg-white rounded-xl border border-gray-100 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-[var(--sf-text)]">Pending Transfers</h3>
            <button onClick={() => navigate('/stock-transfer')} className="text-xs text-[var(--sf-orange)] font-semibold hover:underline flex items-center gap-1">
              View all <ArrowUpRight size={12} />
            </button>
          </div>
          {PENDING_TRANSFERS.length === 0 ? (
            <div className="py-8 flex flex-col items-center text-gray-300 gap-2">
              <CheckCircle2 size={32} strokeWidth={1.2} />
              <p className="text-sm">All transfers approved</p>
            </div>
          ) : (
            <div className="space-y-3">
              {PENDING_TRANSFERS.map(t => (
                <div key={t.id} className="bg-amber-50 border border-amber-100 rounded-xl p-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-amber-800">{t.id}</span>
                    <span className="text-[10px] text-amber-600 flex items-center gap-1"><Clock size={10} />{t.time}</span>
                  </div>
                  <p className="text-xs text-amber-700">{t.from} → {t.to}</p>
                  <p className="text-[10px] text-amber-500 mt-0.5">{t.items} item{t.items !== 1 ? 's' : ''}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ── Low stock alerts ──────────────────────────────────────────── */}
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
          {LOW_STOCK.map(p => (
            <div key={p.sku} className={cn('rounded-xl p-3 border', p.status === 'out' ? 'bg-red-50 border-red-100' : 'bg-amber-50 border-amber-100')}>
              <p className={cn('text-[10px] font-bold uppercase tracking-wider mb-1', p.status === 'out' ? 'text-red-500' : 'text-amber-600')}>
                {p.status === 'out' ? 'Out of Stock' : 'Low Stock'}
              </p>
              <p className="text-sm font-semibold text-[var(--sf-text)] leading-tight">{p.name}</p>
              <p className="text-[10px] text-gray-400 font-mono mt-0.5">{p.sku}</p>
              <p className={cn('text-lg font-black mt-1', p.status === 'out' ? 'text-red-500' : 'text-amber-600')}>
                {p.stock === 0 ? '0' : p.stock} <span className="text-xs font-medium">units</span>
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
