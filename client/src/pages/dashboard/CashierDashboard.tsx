import { useNavigate } from 'react-router-dom'
import {
  ShoppingCart, ShoppingBag, TrendingUp,
  Clock, CheckCircle2, RotateCcw, ArrowUpRight,
} from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'

// ─── Mock shift data ──────────────────────────────────────────────────────────
const SHIFT_START   = '8:00 AM'
const SHIFT_SALES   = 9800
const SHIFT_ORDERS  = 76
const SHIFT_TARGET  = 15000
const shiftPct      = Math.round((SHIFT_SALES / SHIFT_TARGET) * 100)

const MY_RECENT = [
  { id: 'TRX-9821', total: 1250.50, items: 3, time: '10:30 AM', method: 'Cash',  status: 'completed' },
  { id: 'TRX-9818', total: 2100.00, items: 4, time: '9:55 AM',  method: 'GCash', status: 'completed' },
  { id: 'TRX-9815', total: 450.00,  items: 1, time: '9:20 AM',  method: 'Card',  status: 'completed' },
  { id: 'TRX-9812', total: 890.00,  items: 2, time: '8:45 AM',  method: 'Cash',  status: 'refunded'  },
  { id: 'TRX-9810', total: 320.00,  items: 2, time: '8:15 AM',  method: 'Maya',  status: 'completed' },
]

const METHOD_BREAKDOWN = [
  { label: 'Cash',  amount: 5200, pct: 53 },
  { label: 'GCash', amount: 2100, pct: 21 },
  { label: 'Card',  amount: 1500, pct: 15 },
  { label: 'Maya',  amount: 1000, pct: 10 },
]

export default function CashierDashboard() {
  const navigate = useNavigate()
  const { user } = useAuthStore()
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const firstName = user?.name.split(' ')[0] ?? 'Cashier'

  return (
    <div className="space-y-6">

      {/* ── Greeting ──────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-black text-[var(--sf-text)]">{greeting}, {firstName} 👋</h1>
          <p className="text-sm text-gray-400 mt-0.5">Shift started at {SHIFT_START} · {new Date().toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        </div>
        <button
          onClick={() => navigate('/pos')}
          className="flex items-center gap-2 px-5 py-3 bg-[var(--sf-orange)] hover:bg-[#d95316] text-white rounded-xl font-bold transition-colors shadow-lg shadow-orange-200 text-sm"
        >
          <ShoppingCart size={18} /> Open POS
        </button>
      </div>

      {/* ── Shift KPIs ────────────────────────────────────────────────── */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Shift Sales',      value: formatCurrency(SHIFT_SALES), icon: TrendingUp,  bg: 'bg-blue-50',   color: 'text-blue-600'   },
          { label: 'Transactions',     value: String(SHIFT_ORDERS),        icon: ShoppingBag, bg: 'bg-orange-50', color: 'text-orange-600' },
          { label: 'Avg Transaction',  value: formatCurrency(SHIFT_SALES / SHIFT_ORDERS), icon: CheckCircle2, bg: 'bg-green-50', color: 'text-green-600' },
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

      {/* ── Shift target ──────────────────────────────────────────────── */}
      <div className="bg-[var(--sf-blue)] rounded-xl px-6 py-5 text-white">
        <div className="flex items-center justify-between mb-3">
          <div>
            <p className="text-white/60 text-xs font-semibold uppercase tracking-wider">My Shift Target</p>
            <p className="text-2xl font-black mt-0.5">
              {formatCurrency(SHIFT_SALES)}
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
          {formatCurrency(SHIFT_TARGET - SHIFT_SALES)} more to reach your target
        </p>
      </div>

      {/* ── Main grid ─────────────────────────────────────────────────── */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">

        {/* My transactions */}
        <div className="xl:col-span-2 bg-white rounded-xl border border-gray-100 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-[var(--sf-text)]">My Transactions Today</h3>
            <button onClick={() => navigate('/orders')} className="text-xs text-[var(--sf-orange)] font-semibold hover:underline flex items-center gap-1">
              View all <ArrowUpRight size={12} />
            </button>
          </div>
          <div className="space-y-2">
            {MY_RECENT.map(t => (
              <div key={t.id} className="flex items-center gap-3 py-2.5 border-b border-gray-50 last:border-0">
                <div className={cn('w-8 h-8 rounded-lg flex items-center justify-center shrink-0', t.status === 'completed' ? 'bg-green-50' : 'bg-amber-50')}>
                  {t.status === 'completed'
                    ? <CheckCircle2 size={15} className="text-green-600" />
                    : <RotateCcw    size={15} className="text-amber-600" />
                  }
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[var(--sf-text)]">#{t.id}</p>
                  <p className="text-[10px] text-gray-400">{t.items} items · {t.method} · {t.time}</p>
                </div>
                <span className={cn('text-sm font-bold shrink-0', t.status === 'refunded' ? 'text-red-500' : 'text-[var(--sf-text)]')}>
                  {t.status === 'refunded' ? '-' : ''}{formatCurrency(t.total)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Payment breakdown */}
        <div className="bg-white rounded-xl border border-gray-100 p-5">
          <h3 className="font-bold text-[var(--sf-text)] mb-4">Payment Breakdown</h3>
          <div className="space-y-3">
            {METHOD_BREAKDOWN.map(m => (
              <div key={m.label}>
                <div className="flex justify-between items-center mb-1">
                  <span className="text-sm font-semibold text-[var(--sf-text)]">{m.label}</span>
                  <span className="text-sm font-bold text-[var(--sf-text)]">{formatCurrency(m.amount)}</span>
                </div>
                <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                  <div className="h-full rounded-full transition-all duration-700"
                    style={{ width: `${m.pct}%`, background: m.label === 'Cash' ? 'var(--sf-orange)' : 'var(--sf-blue)' }} />
                </div>
                <p className="text-[10px] text-gray-400 mt-0.5">{m.pct}% of shift sales</p>
              </div>
            ))}
          </div>

          {/* Shift timer */}
          <div className="mt-5 pt-4 border-t border-gray-100">
            <div className="flex items-center gap-2 text-gray-500">
              <Clock size={14} className="text-[var(--sf-orange)]" />
              <span className="text-xs font-semibold">Shift started {SHIFT_START}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
