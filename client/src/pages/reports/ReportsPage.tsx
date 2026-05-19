import { useMemo } from 'react'
import { 
  BarChart2, 
  TrendingUp, 
  ArrowUpRight, 
  ArrowDownRight, 
  ShoppingBag, 
  Users, 
  DollarSign, 
  Calendar,
  Download,
  PieChart as PieChartIcon
} from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'

export default function ReportsPage() {
  const kpis = [
    { label: 'Gross Sales', value: 125400.50, change: '+12.5%', isPositive: true, icon: DollarSign, color: 'text-blue-600', bg: 'bg-blue-50' },
    { label: 'Total Orders', value: 1240, change: '+5.2%', isPositive: true, icon: ShoppingBag, color: 'text-orange-600', bg: 'bg-orange-50' },
    { label: 'New Customers', value: 48, change: '-2.4%', isPositive: false, icon: Users, color: 'text-emerald-600', bg: 'bg-emerald-50' },
    { label: 'Avg Order Value', value: 101.12, change: '+1.8%', isPositive: true, icon: TrendingUp, color: 'text-purple-600', bg: 'bg-purple-50' },
  ]

  const topProducts = [
    { name: 'Fresh Milk 1L', sales: 450, growth: '+15%' },
    { name: 'Organic Eggs (12pcs)', sales: 320, growth: '+8%' },
    { name: 'Arabica Coffee 500g', sales: 210, growth: '+12%' },
    { name: 'Premium Rice 5kg', sales: 180, growth: '-3%' },
  ]

  const salesTrend = useMemo(() => {
    return [
      { day: 'Mon', amount: 12000 },
      { day: 'Tue', amount: 15000 },
      { day: 'Wed', amount: 18000 },
      { day: 'Thu', amount: 14000 },
      { day: 'Fri', amount: 22000 },
      { day: 'Sat', amount: 28000 },
      { day: 'Sun', amount: 25000 },
    ]
  }, [])

  const maxAmount = Math.max(...salesTrend.map(s => s.amount))

  return (
    <div className="p-4 lg:p-8 space-y-8 bg-[var(--sf-bg)] min-h-full pb-20">
      {/* Header */}
      <div className="flex flex-col lg:flex-row gap-4 justify-between items-start lg:items-center">
        <div>
          <h1 className="text-3xl font-black text-[var(--sf-blue)] tracking-tight">Business Analytics</h1>
          <p className="text-sm text-gray-500 font-medium">Insights and performance tracking</p>
        </div>
        <div className="flex gap-2 w-full lg:w-auto">
          <button className="flex items-center gap-2 px-4 py-2.5 bg-white rounded-xl text-sm font-bold text-gray-600 shadow-sm hover:bg-gray-50 transition-all border border-gray-100">
            <Calendar size={18} />
            May 1 - May 19, 2026
          </button>
          <button className="flex items-center gap-2 px-4 py-2.5 bg-[var(--sf-blue)] rounded-xl text-sm font-bold text-white shadow-lg shadow-blue-900/10 hover:bg-[#1a1e4a] transition-all">
            <Download size={18} />
            Export Data
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6">
        {kpis.map((kpi, i) => (
          <div key={i} className="bg-white p-6 rounded-[2rem] shadow-sm border border-gray-100 flex flex-col justify-between group hover:shadow-md transition-all">
            <div className="flex justify-between items-start mb-4">
              <div className={cn("p-3 rounded-2xl transition-transform group-hover:scale-110", kpi.bg, kpi.color)}>
                <kpi.icon size={24} />
              </div>
              <div className={cn(
                "flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider",
                kpi.isPositive ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"
              )}>
                {kpi.isPositive ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                {kpi.change}
              </div>
            </div>
            <div>
              <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">{kpi.label}</p>
              <p className="text-2xl font-black text-[var(--sf-blue)]">
                {typeof kpi.value === 'number' && kpi.label.includes('Sales') ? formatCurrency(kpi.value) : 
                 typeof kpi.value === 'number' && kpi.label.includes('Avg') ? formatCurrency(kpi.value) : 
                 kpi.value}
              </p>
            </div>
          </div>
        ))}
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Sales Trend Chart (Visual Simulation) */}
        <div className="xl:col-span-2 bg-white p-8 rounded-[2.5rem] shadow-sm border border-gray-100 space-y-8">
          <div className="flex justify-between items-center">
            <h3 className="text-lg font-black text-[var(--sf-blue)] flex items-center gap-2">
              <BarChart2 size={20} className="text-[var(--sf-orange)]" />
              Weekly Sales Trend
            </h3>
            <select className="bg-gray-50 border-none rounded-xl text-xs font-bold px-4 py-2 outline-none">
              <option>This Week</option>
              <option>Last Week</option>
            </select>
          </div>
          <div className="h-64 flex items-end justify-between gap-4 px-2">
            {salesTrend.map((s, i) => (
              <div key={i} className="flex-1 flex flex-col items-center gap-4 group">
                <div className="w-full relative">
                  <div 
                    className="w-full bg-gray-50 rounded-t-xl transition-all duration-1000 group-hover:bg-orange-50"
                    style={{ height: '100%' }}
                  />
                  <div 
                    className="w-full bg-[var(--sf-blue)] rounded-t-xl absolute bottom-0 transition-all duration-1000 group-hover:bg-[var(--sf-orange)]"
                    style={{ height: `${(s.amount / maxAmount) * 100}%` }}
                  >
                    <div className="absolute -top-10 left-1/2 -translate-x-1/2 bg-[var(--sf-blue)] text-white text-[10px] font-black px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                      {formatCurrency(s.amount)}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-bold text-gray-400 uppercase tracking-widest">{s.day}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Top Products */}
        <div className="bg-white p-8 rounded-[2.5rem] shadow-sm border border-gray-100 space-y-6">
          <h3 className="text-lg font-black text-[var(--sf-blue)] flex items-center gap-2">
            <PieChartIcon size={20} className="text-[var(--sf-orange)]" />
            Top Selling Products
          </h3>
          <div className="space-y-4">
            {topProducts.map((p, i) => (
              <div key={i} className="flex items-center gap-4 p-4 hover:bg-gray-50 rounded-3xl transition-all group cursor-pointer">
                <div className="w-10 h-10 rounded-xl bg-gray-50 flex items-center justify-center font-black text-[var(--sf-blue)] group-hover:bg-[var(--sf-orange)] group-hover:text-white transition-all">
                  {i + 1}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-[var(--sf-blue)] truncate">{p.name}</p>
                  <p className="text-[10px] text-gray-400 font-black uppercase">{p.sales} Units Sold</p>
                </div>
                <div className="text-right">
                  <span className="text-xs font-black text-green-600">{p.growth}</span>
                </div>
              </div>
            ))}
          </div>
          <button className="w-full py-4 rounded-2xl border-2 border-dashed border-gray-200 text-xs font-black text-gray-400 uppercase tracking-widest hover:bg-gray-50 hover:border-gray-300 transition-all">
            View Full Inventory Report
          </button>
        </div>
      </div>

      {/* Footer Info */}
      <div className="bg-[var(--sf-blue)] p-8 rounded-[3rem] text-white flex flex-col md:flex-row items-center justify-between gap-6 shadow-xl shadow-blue-900/20">
        <div className="flex items-center gap-6">
          <div className="w-16 h-16 bg-white/10 rounded-3xl flex items-center justify-center">
            <TrendingUp size={32} className="text-[var(--sf-orange)]" />
          </div>
          <div>
            <h4 className="text-xl font-black">Sales Projection</h4>
            <p className="text-sm opacity-60 font-medium">Estimated sales for next week: <span className="text-[var(--sf-orange)] font-black">₱185,400.00</span></p>
          </div>
        </div>
        <button className="px-8 py-4 bg-white text-[var(--sf-blue)] font-black rounded-2xl hover:scale-105 transition-transform">
          Download PDF Summary
        </button>
      </div>
    </div>
  )
}
