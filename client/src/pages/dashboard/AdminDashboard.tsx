import { useNavigate } from 'react-router-dom'
import {
  TrendingUp, ShoppingBag, Users, Package,
  ArrowUpRight, ArrowDownRight, ArrowLeftRight,
  AlertTriangle, CheckCircle2, Clock, BarChart2,
  ShoppingCart, Truck,
} from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'

// ─── Mock data ────────────────────────────────────────────────────────────────
const KPI = [
  { label: "Today's Revenue",  value: formatCurrency(48250),  change: '+14.2%', up: true,  icon: TrendingUp,  bg: 'bg-blue-50',   color: 'text-blue-600'   },
  { label: 'Orders Today',     value: '312',                  change: '+8.5%',  up: true,  icon: ShoppingBag, bg: 'bg-orange-50', color: 'text-orange-600' },
  { label: 'Active Customers', value: '1,284',                change: '+3.1%',  up: true,  icon: Users,       bg: 'bg-green-50',  color: 'text-green-600'  },
  { label: 'Low Stock Items',  value: '7',                    change: '+2',     up: false, icon: AlertTriangle,bg: 'bg-red-50',   color: 'text-red-500'    },
]

const TOP_CASHIERS = [
  { name: 'Jane Smith',   sales: 18450, orders: 142, avatar: 'J' },
  { name: 'John Doe',     sales: 15200, orders: 118, avatar: 'J' },
  { name: 'Mike Ross',    sales: 9800,  orders: 76,  avatar: 'M' },
  { name: 'Ana Cruz',     sales: 4800,  orders: 52,  avatar: 'A' },
]

const RECENT_ACTIVITY = [
  { type: 'sale',     label: 'New transaction TRX-9821',         time: '2 min ago',  amount: 1250.50,  positive: true  },
  { type: 'transfer', label: 'Stock transfer TRF-0043 approved', time: '15 min ago', amount: null,     positive: true  },
  { type: 'alert',    label: 'Organic Eggs out of stock',        time: '32 min ago', amount: null,     positive: false },
  { type: 'sale',     label: 'Refund issued TRX-9819',           time: '1 hr ago',   amount: -890,     positive: false },
  { type: 'user',     label: 'New customer registered',          time: '2 hr ago',   amount: null,     positive: true  },
]

const BRANCH_PERF = [
  { name: 'Main Warehouse',       revenue: 22400, pct: 100 },
  { name: 'Branch 01 - Makati',   revenue: 14800, pct: 66  },
  { name: 'Branch 02 - BGC',      revenue: 11050, pct: 49  },
  { name: 'Branch 03 - QC',       revenue: 8200,  pct: 37  },
]

const PENDING_TRANSFERS = 3
const PENDING_POS       = 2

export default function AdminDashboard() {
  const navigate = useNavigate()
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'

  return (
    <div className="space-y-6">

      {/* ── Greeting ──────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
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

      {/* ── KPI cards ─────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {KPI.map(k => (
          <div key={k.label} className="bg-white rounded-xl px-5 py-4 border border-gray-100 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center', k.bg)}>
                <k.icon size={20} className={k.color} />
              </div>
              <span className={cn('flex items-center gap-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full', k.up ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-600')}>
                {k.up ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}{k.change}
              </span>
            </div>
            <div>
              <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">{k.label}</p>
              <p className="text-2xl font-black text-[var(--sf-text)] leading-tight mt-0.5">{k.value}</p>
            </div>
          </div>
        ))}
      </div>

      {/* ── Action alerts ─────────────────────────────────────────────── */}
      {(PENDING_TRANSFERS > 0 || PENDING_POS > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {PENDING_TRANSFERS > 0 && (
            <button onClick={() => navigate('/stock-transfer')}
              className="flex items-center gap-4 bg-amber-50 border border-amber-200 rounded-xl px-5 py-4 hover:bg-amber-100 transition-colors text-left group">
              <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
                <ArrowLeftRight size={18} className="text-amber-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-amber-800">{PENDING_TRANSFERS} transfers awaiting approval</p>
                <p className="text-xs text-amber-600">Click to review and approve</p>
              </div>
              <ArrowUpRight size={16} className="text-amber-500 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
            </button>
          )}
          {PENDING_POS > 0 && (
            <button onClick={() => navigate('/suppliers')}
              className="flex items-center gap-4 bg-blue-50 border border-blue-200 rounded-xl px-5 py-4 hover:bg-blue-100 transition-colors text-left group">
              <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center shrink-0">
                <Truck size={18} className="text-blue-600" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-blue-800">{PENDING_POS} purchase orders pending delivery</p>
                <p className="text-xs text-blue-600">Click to track deliveries</p>
              </div>
              <ArrowUpRight size={16} className="text-blue-500 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform shrink-0" />
            </button>
          )}
        </div>
      )}

      {/* ── Main grid ─────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">

        {/* Branch performance */}
        <div className="xl:col-span-2 bg-white rounded-xl border border-gray-100 p-5">
          <div className="flex items-center justify-between mb-5">
            <h3 className="font-bold text-[var(--sf-text)]">Branch Performance</h3>
            <span className="text-xs text-gray-400">Today</span>
          </div>
          <div className="space-y-4">
            {BRANCH_PERF.map((b, i) => (
              <div key={b.name}>
                <div className="flex justify-between items-center mb-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-5 h-5 rounded-md bg-[var(--sf-blue)]/10 text-[var(--sf-blue)] text-[10px] font-black flex items-center justify-center">{i + 1}</span>
                    <span className="text-sm font-semibold text-[var(--sf-text)]">{b.name}</span>
                  </div>
                  <span className="text-sm font-bold text-[var(--sf-text)]">{formatCurrency(b.revenue)}</span>
                </div>
                <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-700"
                    style={{ width: `${b.pct}%`, background: i === 0 ? 'var(--sf-orange)' : 'var(--sf-blue)' }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Top cashiers */}
        <div className="bg-white rounded-xl border border-gray-100 p-5">
          <h3 className="font-bold text-[var(--sf-text)] mb-5">Top Cashiers Today</h3>
          <div className="space-y-3">
            {TOP_CASHIERS.map((c, i) => (
              <div key={c.name} className="flex items-center gap-3">
                <span className="text-xs font-black text-gray-300 w-4">{i + 1}</span>
                <div className="w-8 h-8 rounded-lg bg-[var(--sf-blue)] text-white flex items-center justify-center text-xs font-bold shrink-0">
                  {c.avatar}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[var(--sf-text)] truncate">{c.name}</p>
                  <p className="text-[10px] text-gray-400">{c.orders} orders</p>
                </div>
                <span className="text-sm font-bold text-[var(--sf-orange)] shrink-0">{formatCurrency(c.sales)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ── Bottom row ────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">

        {/* Recent activity */}
        <div className="bg-white rounded-xl border border-gray-100 p-5">
          <h3 className="font-bold text-[var(--sf-text)] mb-4">Recent Activity</h3>
          <div className="space-y-3">
            {RECENT_ACTIVITY.map((a, i) => (
              <div key={i} className="flex items-center gap-3 py-1">
                <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center shrink-0', a.positive ? 'bg-green-50' : 'bg-red-50')}>
                  {a.type === 'sale'     && <ShoppingBag size={14} className={a.positive ? 'text-green-600' : 'text-red-500'} />}
                  {a.type === 'transfer' && <ArrowLeftRight size={14} className="text-green-600" />}
                  {a.type === 'alert'    && <AlertTriangle size={14} className="text-red-500" />}
                  {a.type === 'user'     && <Users size={14} className="text-green-600" />}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-[var(--sf-text)] truncate">{a.label}</p>
                  <p className="text-[10px] text-gray-400">{a.time}</p>
                </div>
                {a.amount !== null && (
                  <span className={cn('text-xs font-bold shrink-0', a.amount > 0 ? 'text-[var(--sf-text)]' : 'text-red-500')}>
                    {a.amount > 0 ? '+' : ''}{formatCurrency(a.amount)}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Quick actions */}
        <div className="bg-white rounded-xl border border-gray-100 p-5">
          <h3 className="font-bold text-[var(--sf-text)] mb-4">Quick Actions</h3>
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: 'Open POS',        icon: ShoppingCart,  to: '/pos',            bg: 'bg-orange-50', color: 'text-[var(--sf-orange)]' },
              { label: 'View Orders',     icon: ShoppingBag,   to: '/orders',         bg: 'bg-blue-50',   color: 'text-blue-600'           },
              { label: 'Inventory',       icon: Package,       to: '/inventory',      bg: 'bg-purple-50', color: 'text-purple-600'         },
              { label: 'Stock Transfer',  icon: ArrowLeftRight,to: '/stock-transfer', bg: 'bg-amber-50',  color: 'text-amber-600'          },
              { label: 'Customers',       icon: Users,         to: '/customers',      bg: 'bg-green-50',  color: 'text-green-600'          },
              { label: 'Suppliers',       icon: Truck,         to: '/suppliers',      bg: 'bg-red-50',    color: 'text-red-500'            },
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
