import { useState, useEffect } from 'react'
import { Building2, Plus, Search, Loader2, Check, X, ArrowLeft, ArrowRight, Copy, ExternalLink, ShieldCheck, Store, UserRound, Rocket, CircleCheck } from 'lucide-react'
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

      {showForm && <CreateForm onClose={() => setShowForm(false)} onSuccess={fetchTenants} />}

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
type OnboardingForm = {
  subdomain: string; name: string; businessName: string; plan: 'trial' | 'starter' | 'professional' | 'enterprise'
  adminUsername: string; adminEmail: string; adminPassword: string; firstBranchName: string; firstBranchCode: string
}

const INITIAL_FORM: OnboardingForm = {
  subdomain: '', name: '', businessName: '', plan: 'trial', adminUsername: '', adminEmail: '', adminPassword: '', firstBranchName: 'Main Branch', firstBranchCode: 'MAIN'
}

function CreateForm({ onSuccess, onClose }: { onSuccess: () => void; onClose: () => void }) {
  const [form, setForm] = useState<OnboardingForm>(INITIAL_FORM)
  const [step, setStep] = useState(1)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [created, setCreated] = useState<{ subdomain: string; adminEmail: string; branchName: string } | null>(null)

  const update = (key: keyof OnboardingForm, value: string) => setForm(prev => ({ ...prev, [key]: value }))
  const normaliseSubdomain = (value: string) => value.toLowerCase().replace(/[^a-z0-9-]/g, '')
  const canContinue = step === 1
    ? Boolean(form.name.trim() && form.subdomain.trim())
    : Boolean(form.adminUsername.trim() && form.adminEmail.trim() && form.adminPassword.length >= 8 && form.firstBranchName.trim() && form.firstBranchCode.trim())

  const submit = async () => {
    if (!canContinue) {
      setError('Complete the required fields before creating this workspace')
      return
    }
    setSaving(true)
    setError('')
    try {
      await api.post('/superadmin/tenants', form)
      setCreated({ subdomain: form.subdomain, adminEmail: form.adminEmail, branchName: form.firstBranchName })
      onSuccess()
    } catch (err: unknown) {
      setError((err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? 'Failed to create tenant')
    } finally {
      setSaving(false)
    }
  }

  const next = () => {
    if (!canContinue) { setError(step === 1 ? 'Add a business name and workspace URL to continue' : 'Add the owner and first branch details to continue'); return }
    setError(''); setStep(2)
  }

  if (created) {
    const workspaceUrl = `https://${created.subdomain}.intmax.com`
    return (
      <div className="bg-gray-900 border border-green-500/30 rounded-2xl p-6 max-w-3xl">
        <div className="flex items-start gap-4">
          <div className="p-2.5 rounded-xl bg-green-500/15 text-green-400"><CircleCheck size={24} /></div>
          <div className="flex-1"><p className="text-base font-bold text-white">Workspace launched</p><p className="text-sm text-gray-400 mt-1">{form.businessName || form.name} is ready with an active owner account and {created.branchName}.</p></div>
        </div>
        <div className="mt-5 rounded-xl bg-gray-800 border border-gray-700 p-4 flex flex-wrap items-center gap-3 justify-between">
          <div><p className="text-[10px] font-bold text-gray-500 uppercase tracking-wider">Workspace URL</p><p className="mt-1 text-sm font-mono text-white">{workspaceUrl}</p></div>
          <div className="flex gap-2"><button onClick={() => navigator.clipboard?.writeText(workspaceUrl)} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-gray-700 hover:bg-gray-600 text-white"><Copy size={13} /> Copy</button><a href={workspaceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-orange-500 hover:bg-orange-600 text-white"><ExternalLink size={13} /> Open</a></div>
        </div>
        <p className="mt-4 text-xs text-gray-500">Next: share the workspace URL with <span className="text-gray-300">{created.adminEmail}</span>, then have them configure products, payment methods, and receipt branding.</p>
        <div className="mt-6 flex justify-end"><button onClick={onClose} className="px-4 py-2 rounded-lg bg-gray-800 hover:bg-gray-700 text-sm font-semibold text-white">Done</button></div>
      </div>
    )
  }

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden max-w-3xl">
      <div className="px-6 pt-6 pb-5 border-b border-gray-800"><div className="flex items-start justify-between gap-4"><div><p className="text-base font-bold text-white">Launch a new workspace</p><p className="text-xs text-gray-500 mt-1">Set up the business, its owner, and a ready-to-use first branch.</p></div><Rocket size={20} className="text-orange-400" /></div><div className="grid grid-cols-2 gap-2 mt-5">{[['1', 'Business'], ['2', 'Owner & branch']].map(([number, label]) => <div key={number} className={cn('flex items-center gap-2 text-xs font-semibold', Number(number) === step ? 'text-orange-400' : Number(number) < step ? 'text-green-400' : 'text-gray-600')}><span className={cn('w-5 h-5 flex items-center justify-center rounded-full text-[10px]', Number(number) <= step ? 'bg-current/15' : 'bg-gray-800')}>{Number(number) < step ? <Check size={12} /> : number}</span>{label}</div>)}</div></div>
      <div className="p-6">
      {error && <div className="mb-4 rounded-lg border border-red-500/50 bg-red-500/10 px-3 py-2 text-xs text-red-400">{error}</div>}
      {step === 1 ? <div className="space-y-5"><div className="grid grid-cols-2 gap-4"><Field label="Legal business name" required><input value={form.name} onChange={e => setForm(prev => ({ ...prev, name: e.target.value, businessName: prev.businessName === prev.name ? e.target.value : prev.businessName }))} placeholder="Esna Limited" className={inputClass} /></Field><Field label="Display name"><input value={form.businessName} onChange={e => update('businessName', e.target.value)} placeholder="Esna Retail" className={inputClass} /></Field></div><Field label="Workspace URL" required hint="Use lowercase letters, numbers, and hyphens. This cannot be changed after launch."><div className="flex rounded-lg overflow-hidden border border-gray-700 bg-gray-800 focus-within:border-orange-500"><input value={form.subdomain} onChange={e => update('subdomain', normaliseSubdomain(e.target.value))} placeholder="esna" className="min-w-0 flex-1 px-3 py-2 bg-transparent text-sm text-white outline-none" /><span className="px-3 py-2 text-xs text-gray-500 bg-gray-700/50 border-l border-gray-700">.intmax.com</span></div></Field><Field label="Subscription plan"><div className="grid grid-cols-4 gap-2">{(['trial', 'starter', 'professional', 'enterprise'] as const).map(plan => <button key={plan} type="button" onClick={() => update('plan', plan)} className={cn('rounded-lg border px-2 py-2 text-xs font-semibold capitalize transition', form.plan === plan ? 'border-orange-500 bg-orange-500/10 text-orange-300' : 'border-gray-700 bg-gray-800 text-gray-400 hover:text-white')}>{plan}</button>)}</div>{form.plan === 'trial' && <p className="mt-2 text-xs text-gray-500">A 14-day trial will be applied automatically.</p>}</Field></div> : <div className="space-y-5"><div><div className="flex items-center gap-2 mb-3"><UserRound size={15} className="text-orange-400" /><p className="text-sm font-semibold text-white">Workspace owner</p></div><div className="grid grid-cols-2 gap-4"><Field label="Username" required><input value={form.adminUsername} onChange={e => update('adminUsername', e.target.value)} placeholder="esna.admin" className={inputClass} /></Field><Field label="Email address" required><input type="email" value={form.adminEmail} onChange={e => update('adminEmail', e.target.value)} placeholder="owner@esna.com" className={inputClass} /></Field><div className="col-span-2"><Field label="Temporary password" required hint="At least 8 characters. Share it securely with the owner."><input type="password" value={form.adminPassword} onChange={e => update('adminPassword', e.target.value)} placeholder="Create a secure temporary password" className={inputClass} /></Field></div></div></div><div className="pt-5 border-t border-gray-800"><div className="flex items-center gap-2 mb-3"><Store size={15} className="text-orange-400" /><p className="text-sm font-semibold text-white">First selling location</p></div><div className="grid grid-cols-2 gap-4"><Field label="Branch name" required><input value={form.firstBranchName} onChange={e => update('firstBranchName', e.target.value)} placeholder="Main Branch" className={inputClass} /></Field><Field label="Branch code" required hint="A short internal code, e.g. MAIN."><input value={form.firstBranchCode} onChange={e => update('firstBranchCode', e.target.value.toUpperCase())} placeholder="MAIN" className={inputClass} /></Field></div></div><div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-3 text-xs text-blue-200 flex gap-2"><ShieldCheck size={15} className="shrink-0 text-blue-400" />The owner will be assigned to this branch and can add users, locations, products, and payment settings afterward.</div></div>}
      <div className="mt-7 flex items-center justify-between gap-3"><button onClick={step === 1 ? onClose : () => { setStep(1); setError('') }} className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-gray-400 hover:text-white">{step === 1 ? 'Cancel' : <><ArrowLeft size={14} /> Back</>}</button>{step === 1 ? <button onClick={next} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-sm font-semibold text-white">Continue <ArrowRight size={14} /></button> : <button onClick={submit} disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-sm font-semibold text-white disabled:opacity-60">{saving ? <Loader2 size={14} className="animate-spin" /> : <Rocket size={14} />} Launch workspace</button>}</div>
      </div>
    </div>
  )
}

const inputClass = 'w-full px-3 py-2 bg-gray-800 border border-gray-700 rounded-lg text-sm text-white placeholder:text-gray-600 outline-none focus:border-orange-500 transition'
function Field({ label, required, hint, children }: { label: string; required?: boolean; hint?: string; children: React.ReactNode }) { return <label className="block"><span className="text-[10px] font-bold text-gray-500 uppercase tracking-wider block mb-1.5">{label}{required && <span className="text-orange-400"> *</span>}</span>{children}{hint && <span className="block mt-1.5 text-[11px] text-gray-600 normal-case font-normal tracking-normal">{hint}</span>}</label> }
