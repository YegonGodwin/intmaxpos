import { useState, useEffect } from 'react'
import { Building2, Plus, Search, Loader2, Check, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Tenant } from '@/types'
import api from '@/lib/api'

export default function TenantsPage() {
  const [tenants, setTenants]   = useState<Tenant[]>([])
  const [loading, setLoading]   = useState(true)
  const [showForm, setShowForm] = useState(false)
  const [search, setSearch]     = useState('')

  const fetchTenants = () => {
    setLoading(true)
    api.get('/superadmin/tenants', { params: { search } })
      .then(({ data }) => setTenants(data))
      .catch(console.error)
      .finally(() => setLoading(false))
  }

  useEffect(() => { fetchTenants() }, [search])

  const toggleStatus = async (id: string) => {
    try {
      await api.patch(`/superadmin/tenants/${id}/toggle-status`)
      fetchTenants()
    } catch (err) { console.error(err) }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-xl font-bold text-white">Tenants</h1>
          <p className="text-xs text-gray-500 mt-0.5">Manage all business tenants across the platform</p>
        </div>
        <button
          onClick={() => setShowForm(v => !v)}
          className="flex items-center gap-2 px-4 py-2.5 bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold rounded-xl transition-colors"
        >
          <Plus size={15} /> New Tenant
        </button>
      </div>

      {showForm && <CreateForm onSuccess={() => { setShowForm(false); fetchTenants(); }} />}

      <div className="flex items-center gap-3 bg-gray-900 border border-gray-800 rounded-xl px-4 py-3">
        <Search size={16} className="text-gray-500 shrink-0" />
        <input
          type="text"
          placeholder="Search tenants by name, subdomain, or email…"
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="flex-1 bg-transparent text-sm text-white placeholder:text-gray-600 outline-none"
        />
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-64 gap-3 text-gray-500">
          <Loader2 size={20} className="animate-spin" />
          <span className="text-sm">Loading tenants…</span>
        </div>
      ) : (
        <div className="bg-gray-900 border border-gray-800 rounded-xl overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-gray-800 border-b border-gray-700">
              <tr>
                {['Subdomain', 'Business Name', 'Plan', 'Users', 'Branches', 'Status', ''].map(h => (
                  <th key={h} className="px-5 py-3 text-[10px] font-bold text-gray-400 uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800">
              {tenants.map(t => (
                <tr key={t.id} className="hover:bg-gray-800/50 transition-colors">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-2">
                      <Building2 size={14} className="text-orange-400 shrink-0" />
                      <span className="font-mono text-xs font-semibold text-white">{t.subdomain}</span>
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <p className="text-xs font-semibold text-white">{t.businessName || t.name}</p>
                    <p className="text-[10px] text-gray-500">{t.email || '—'}</p>
                  </td>
                  <td className="px-5 py-4">
                    <span className={cn(
                      'text-[10px] font-bold px-2 py-1 rounded-full uppercase',
                      t.plan === 'trial'        && 'bg-gray-700 text-gray-300',
                      t.plan === 'starter'      && 'bg-blue-500/20 text-blue-400',
                      t.plan === 'professional' && 'bg-purple-500/20 text-purple-400',
                      t.plan === 'enterprise'   && 'bg-yellow-500/20 text-yellow-400',
                    )}>
                      {t.plan}
                    </span>
                  </td>
                  <td className="px-5 py-4 text-xs text-gray-400">{t._stats?.userCount ?? 0}</td>
                  <td className="px-5 py-4 text-xs text-gray-400">{t._stats?.branchCount ?? 0}</td>
                  <td className="px-5 py-4">
                    <button
                      onClick={() => toggleStatus(t.id)}
                      className={cn(
                        'text-[10px] font-bold px-2.5 py-1 rounded-full uppercase flex items-center gap-1.5 transition-all',
                        t.isActive
                          ? 'bg-green-500/20 text-green-400 hover:bg-green-500/30'
                          : 'bg-gray-700 text-gray-400 hover:bg-gray-600'
                      )}
                    >
                      {t.isActive ? <Check size={10} /> : <X size={10} />}
                      {t.isActive ? 'Active' : 'Inactive'}
                    </button>
                  </td>
                  <td className="px-5 py-4">
                    <a
                      href={`https://${t.subdomain}.intmax.com`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-orange-400 hover:underline"
                    >
                      Visit →
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {tenants.length === 0 && (
            <div className="py-12 flex flex-col items-center justify-center text-gray-500">
              <Building2 size={32} strokeWidth={1} />
              <p className="text-sm mt-3">No tenants found</p>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ─── Create Form ──────────────────────────────────────────────────────────────
function CreateForm({ onSuccess }: { onSuccess: () => void }) {
  const [form, setForm]   = useState({ subdomain: '', name: '', adminUsername: '', adminEmail: '', adminPassword: '' })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const submit = async () => {
    if (!form.subdomain || !form.name) {
      setError('Subdomain and name are required')
      return
    }
    setSaving(true)
    setError('')
    try {
      await api.post('/superadmin/tenants', form)
      onSuccess()
    } catch (err: unknown) {
      setError((err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Failed to create tenant')
    } finally {
      setSaving(false)
    }
  }

  const f = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm(prev => ({ ...prev, [key]: e.target.value }))

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-xl p-5">
      <p className="text-sm font-bold text-white mb-4">New Tenant</p>
      {error && <div className="mb-4 rounded-lg border border-red-500/50 bg-red-500/10 px-3 py-2 text-xs text-red-400">{error}</div>}

      <div className="grid grid-cols-2 gap-4 mb-4">
        <div>
          <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block mb-1.5">Subdomain *</label>
          <input type="text" value={form.subdomain} onChange={f('subdomain')} placeholder="esna" className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white placeholder:text-gray-600 outline-none focus:border-orange-500 transition" />
        </div>
        <div>
          <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block mb-1.5">Business Name *</label>
          <input type="text" value={form.name} onChange={f('name')} placeholder="Esna Limited" className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white placeholder:text-gray-600 outline-none focus:border-orange-500 transition" />
        </div>
        <div>
          <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block mb-1.5">Admin Username</label>
          <input type="text" value={form.adminUsername} onChange={f('adminUsername')} placeholder="admin" className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white placeholder:text-gray-600 outline-none focus:border-orange-500 transition" />
        </div>
        <div>
          <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block mb-1.5">Admin Email</label>
          <input type="email" value={form.adminEmail} onChange={f('adminEmail')} placeholder="admin@esna.com" className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white placeholder:text-gray-600 outline-none focus:border-orange-500 transition" />
        </div>
        <div className="col-span-2">
          <label className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block mb-1.5">Admin Password</label>
          <input type="password" value={form.adminPassword} onChange={f('adminPassword')} placeholder="••••••••" className="w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white placeholder:text-gray-600 outline-none focus:border-orange-500 transition" />
        </div>
      </div>

      <div className="flex items-center justify-end gap-2">
        <button onClick={() => onSuccess()} className="px-4 py-2 text-sm font-semibold text-gray-400 hover:text-white transition-colors">Cancel</button>
        <button onClick={submit} disabled={saving} className="px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold rounded-lg transition-colors flex items-center gap-1.5 disabled:opacity-60">
          {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
          Create Tenant
        </button>
      </div>
    </div>
  )
}
