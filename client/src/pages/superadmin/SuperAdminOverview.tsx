import { useEffect, useState } from 'react'
import { Building2, Users, ShoppingCart, TrendingUp, Loader2 } from 'lucide-react'
import api from '@/lib/api'

interface Stats {
  totalTenants:   number
  activeTenants:  number
  totalUsers:     number
  totalSales:     number
  revenueByTenant: { tenantId: string; revenue: string; saleCount: string }[]
}

function StatCard({ icon: Icon, label, value, sub, color }: {
  icon: React.ElementType; label: string; value: string | number;
  sub?: string; color: string
}) {
  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl p-5 flex items-start gap-4">
      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${color}`}>
        <Icon size={18} />
      </div>
      <div>
        <p className="text-2xl font-bold text-white">{value}</p>
        <p className="text-xs text-gray-400 mt-0.5">{label}</p>
        {sub && <p className="text-[10px] text-gray-600 mt-1">{sub}</p>}
      </div>
    </div>
  )
}

export default function SuperAdminOverview() {
  const [stats, setStats]     = useState<Stats | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/superadmin/tenants/stats')
      .then(({ data }) => setStats(data))
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [])

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64 gap-3 text-gray-500">
        <Loader2 size={20} className="animate-spin" />
        <span className="text-sm">Loading overview…</span>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-white">Overview</h1>
        <p className="text-xs text-gray-500 mt-0.5">Platform-wide metrics across all tenants</p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={Building2}    label="Total Tenants"  value={stats?.totalTenants  ?? 0} color="bg-orange-500/20 text-orange-400" />
        <StatCard icon={Building2}    label="Active Tenants" value={stats?.activeTenants ?? 0} color="bg-green-500/20 text-green-400" />
        <StatCard icon={Users}        label="Total Users"    value={stats?.totalUsers    ?? 0} color="bg-blue-500/20 text-blue-400" />
        <StatCard icon={ShoppingCart} label="Total Sales"    value={stats?.totalSales    ?? 0} color="bg-purple-500/20 text-purple-400" />
      </div>

      {stats && stats.revenueByTenant.length > 0 && (
        <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp size={15} className="text-orange-400" />
            <p className="text-sm font-bold text-white">Revenue by Tenant — Last 30 Days</p>
          </div>
          <div className="divide-y divide-gray-800">
            {stats.revenueByTenant.map(r => (
              <div key={r.tenantId} className="py-3 flex items-center justify-between">
                <span className="text-xs text-gray-400 font-mono">{r.tenantId.slice(-8)}</span>
                <div className="flex items-center gap-6">
                  <span className="text-xs text-gray-500">{Number(r.saleCount).toLocaleString()} sales</span>
                  <span className="text-sm font-bold text-white">
                    Ksh {Number(r.revenue).toLocaleString('en-KE', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
