import { useState, useEffect, useCallback } from 'react'
import {
  Store, Users, Monitor, ShieldCheck, Bell,
  Receipt, Save, Trash2, Plus, Check,
  Eye, EyeOff, ToggleLeft, ToggleRight, Loader2,
  KeyRound, ShieldAlert, Search, Download,
  Filter, RefreshCw, X
} from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'
import type { Branch, AuditLog, AuditStats } from '@/types'
import { useTenantStore } from '@/store/tenantStore'
import { useAuthStore } from '@/store/authStore'
import api from '@/lib/api'

type Section = 'business' | 'users' | 'security' | 'audit_logs' | 'terminal' | 'notifications'

type Role = 'superadmin' | 'admin' | 'manager' | 'cashier'
interface StaffUser {
  id: string
  username: string
  email: string
  role: Role
  isActive: boolean
  hasPin?: boolean
  branchId?: string
  Branch?: { id: string; name: string }
}

const ROLE_COLORS: Record<Role, string> = {
  superadmin: 'bg-red-50    text-red-700',
  admin:      'bg-purple-50 text-purple-700',
  manager:    'bg-blue-50   text-blue-700',
  cashier:    'bg-gray-100  text-gray-600',
}

const inputCls = 'w-full px-3 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-lg focus:border-[var(--sf-orange)] focus:ring-2 focus:ring-[var(--sf-orange)]/20 outline-none transition'

function getApiErrorMessage(err: unknown, fallback: string) {
  return (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? fallback
}

export default function SettingsPage() {
  const [section, setSection] = useState<Section>('business')

  const nav: { id: Section; label: string; icon: React.ElementType; badge?: string }[] = [
    { id: 'business',      label: 'Business Profile',     icon: Store       },
    { id: 'users',         label: 'User Management',      icon: Users       },
    { id: 'security',      label: 'Security & PINs',      icon: ShieldCheck },
    { id: 'audit_logs',    label: 'Sensitive Actions Log',icon: ShieldAlert },
    { id: 'terminal',      label: 'Terminal Config',      icon: Monitor     },
    { id: 'notifications', label: 'Notifications',        icon: Bell        },
  ]

  return (
    <div className="flex gap-5">
      {/* Sidebar */}
      <aside className="w-56 shrink-0 bg-white rounded-xl border border-gray-100 p-3 flex flex-col gap-1 self-start">
        {nav.map(n => (
          <button
            key={n.id}
            onClick={() => setSection(n.id)}
            className={cn(
              'flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-all text-left',
              section === n.id
                ? 'bg-[var(--sf-orange)] text-white font-bold'
                : 'text-gray-500 hover:bg-gray-50 hover:text-[var(--sf-text)]'
            )}
          >
            <div className="flex items-center gap-2.5">
              <n.icon size={16} className="shrink-0" />
              <span>{n.label}</span>
            </div>
            {n.badge && (
              <span className="px-1.5 py-0.5 rounded-full text-[9px] bg-red-100 text-red-600 font-bold">
                {n.badge}
              </span>
            )}
          </button>
        ))}
      </aside>

      {/* Content */}
      <div className="flex-1 min-w-0">
        {section === 'business'      && <BusinessSection />}
        {section === 'users'         && <UsersSection />}
        {section === 'security'      && <SecuritySection />}
        {section === 'audit_logs'    && <AuditLogsSection />}
        {section === 'terminal'      && <TerminalSection />}
        {section === 'notifications' && <NotificationsSection />}
      </div>
    </div>
  )
}

// ─── Shared primitives ────────────────────────────────────────────────────────
function SectionHeader({ title, desc, action }: { title: string; desc: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between mb-5">
      <div>
        <h2 className="text-lg font-bold text-[var(--sf-text)]">{title}</h2>
        <p className="text-xs text-gray-400 mt-0.5">{desc}</p>
      </div>
      {action}
    </div>
  )
}

function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('bg-white rounded-xl border border-gray-100 p-5', className)}>
      {children}
    </div>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">{label}</label>
      {children}
    </div>
  )
}

function ToggleRow({ label, defaultChecked }: { label: string; defaultChecked: boolean }) {
  const [on, setOn] = useState(defaultChecked)
  return (
    <div className="flex items-center justify-between py-1">
      <span className="text-sm text-gray-600">{label}</span>
      <button onClick={() => setOn(v => !v)} className="shrink-0 ml-4 cursor-pointer">
        {on
          ? <ToggleRight size={24} className="text-[var(--sf-orange)]" />
          : <ToggleLeft  size={24} className="text-gray-300" />
        }
      </button>
    </div>
  )
}

// ─── Business Section ─────────────────────────────────────────────────────────
function BusinessSection() {
  const tenantConfig  = useTenantStore((s) => s.config)
  const setConfig     = useTenantStore((s) => s.setConfig)
  const [saved, setSaved]   = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError]   = useState('')

  const [form, setForm] = useState({
    businessName:  tenantConfig?.businessName  || '',
    phone:         tenantConfig?.phone         || '',
    email:         tenantConfig?.email         || '',
    taxPin:        tenantConfig?.taxPin        || '',
    address:       tenantConfig?.address       || '',
    receiptHeader: tenantConfig?.receiptHeader || '',
    receiptFooter: tenantConfig?.receiptFooter || '',
    vatRate:       tenantConfig ? String(Math.round(tenantConfig.vatRate * 100)) : '16',
    currency:      tenantConfig?.currency      || 'KES',
    primaryColor:  tenantConfig?.primaryColor  || '#f26722',
  })

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      const { data } = await api.put('/auth/tenant-config', {
        ...form,
        vatRate: parseFloat(form.vatRate) / 100,
      })
      setConfig(data.config)
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not save settings'))
    } finally {
      setSaving(false)
    }
  }

  const f = (key: keyof typeof form) => (
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm(prev => ({ ...prev, [key]: e.target.value }))
  )

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Business Profile"
        desc="Configure your store identity and receipt details"
        action={
          <button
            onClick={save}
            disabled={saving}
            className={cn(
              'flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all disabled:opacity-60 cursor-pointer',
              saved ? 'bg-green-500 text-white' : 'bg-[var(--sf-blue)] hover:bg-[#1a1e4a] text-white'
            )}
          >
            {saving ? <Loader2 size={15} className="animate-spin" /> : saved ? <Check size={15} /> : <Save size={15} />}
            {saved ? 'Saved!' : 'Save Changes'}
          </button>
        }
      />

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{error}</div>
      )}

      <Card>
        <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">Store Information</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Business Name">
            <input type="text" value={form.businessName} onChange={f('businessName')} className={inputCls} />
          </Field>
          <Field label="Contact Number">
            <input type="text" value={form.phone} onChange={f('phone')} className={inputCls} />
          </Field>
          <Field label="Email Address">
            <input type="email" value={form.email} onChange={f('email')} className={inputCls} />
          </Field>
          <Field label="Tax Identification (PIN)">
            <input type="text" value={form.taxPin} onChange={f('taxPin')} className={inputCls} />
          </Field>
          <div className="md:col-span-2">
            <Field label="Store Address">
              <textarea value={form.address} onChange={f('address')} rows={2} className={cn(inputCls, 'resize-none')} />
            </Field>
          </div>
        </div>
      </Card>

      <Card>
        <div className="flex items-center gap-2 mb-4">
          <Receipt size={15} className="text-[var(--sf-orange)]" />
          <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">Receipt Configuration</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Receipt Header">
            <input type="text" value={form.receiptHeader} onChange={f('receiptHeader')} className={inputCls} />
          </Field>
          <Field label="Receipt Footer">
            <input type="text" value={form.receiptFooter} onChange={f('receiptFooter')} className={inputCls} />
          </Field>
          <Field label="VAT Rate (%)">
            <input type="number" value={form.vatRate} onChange={f('vatRate')} min="0" max="100" step="0.1" className={inputCls} />
          </Field>
          <Field label="Currency">
            <select value={form.currency} onChange={f('currency')} className={inputCls}>
              <option value="KES">KES — Kenyan Shilling (Ksh)</option>
              <option value="USD">USD — US Dollar ($)</option>
              <option value="UGX">UGX — Ugandan Shilling</option>
              <option value="TZS">TZS — Tanzanian Shilling</option>
              <option value="NGN">NGN — Nigerian Naira (₦)</option>
              <option value="GHS">GHS — Ghanaian Cedi (₵)</option>
              <option value="ZAR">ZAR — South African Rand (R)</option>
            </select>
          </Field>
          <Field label="Brand Colour">
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={form.primaryColor}
                onChange={f('primaryColor')}
                className="w-10 h-10 rounded-lg border border-gray-200 cursor-pointer p-0.5"
              />
              <input
                type="text"
                value={form.primaryColor}
                onChange={f('primaryColor')}
                placeholder="#f26722"
                className={cn(inputCls, 'flex-1')}
              />
            </div>
          </Field>
        </div>
      </Card>
    </div>
  )
}

// ─── Users Section ────────────────────────────────────────────────────────────
function UsersSection() {
  const [users, setUsers]     = useState<StaffUser[]>([])
  const [branches, setBranches] = useState<Branch[]>([])
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [showPw, setShowPw]   = useState(false)
  const [saving, setSaving]   = useState(false)
  const [error, setError]     = useState('')
  const [success, setSuccess] = useState('')
  const [form, setForm]       = useState({ username: '', email: '', role: 'cashier' as Role, password: '', branchId: '', pin: '' })

  // Modal to set user PIN
  const [pinModalUser, setPinModalUser] = useState<StaffUser | null>(null)
  const [newPinInput, setNewPinInput]   = useState('')
  const [pinSaving, setPinSaving]       = useState(false)
  const [pinError, setPinError]         = useState('')

  const fetchUsers = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/users')
      setUsers(data)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchBranches = useCallback(async () => {
    try {
      const { data } = await api.get('/branches', { params: { status: 'active' } })
      setBranches(data)
    } catch (err) {
      console.error(err)
    }
  }, [])

  useEffect(() => {
    fetchUsers()
    fetchBranches()
  }, [fetchUsers, fetchBranches])

  const toggleActive = async (u: StaffUser) => {
    try {
      await api.put(`/users/${u.id}`, { isActive: !u.isActive })
      await fetchUsers()
    } catch (err) { console.error(err) }
  }

  const deleteUser = async (id: string) => {
    try {
      await api.delete(`/users/${id}`)
      await fetchUsers()
    } catch (err) { console.error(err) }
  }

  const addUser = async () => {
    const payload = {
      ...form,
      username: form.username.trim(),
      email: form.email.trim().toLowerCase(),
      branchId: form.branchId || undefined,
      pin: form.pin ? form.pin.trim() : undefined
    }

    setError('')
    setSuccess('')

    if (!payload.username || !payload.email || !payload.password) {
      setError('Username, email, and password are required')
      return
    }

    if (payload.pin && (payload.pin.length < 4 || payload.pin.length > 8)) {
      setError('Manager PIN must be between 4 and 8 digits')
      return
    }

    setSaving(true)
    try {
      await api.post('/auth/register', payload)
      setForm({ username: '', email: '', role: 'cashier', password: '', branchId: '', pin: '' })
      setShowAdd(false)
      await fetchUsers()
      setSuccess('User created successfully')
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not create user'))
    } finally {
      setSaving(false)
    }
  }

  const handleSavePin = async () => {
    if (!pinModalUser) return
    setPinError('')
    if (newPinInput && (newPinInput.length < 4 || newPinInput.length > 8)) {
      setPinError('PIN must be 4 to 8 numeric digits')
      return
    }

    setPinSaving(true)
    try {
      await api.put(`/users/${pinModalUser.id}/pin`, { pin: newPinInput ? newPinInput.trim() : null })
      setPinModalUser(null)
      setNewPinInput('')
      await fetchUsers()
      setSuccess(`Manager PIN updated for ${pinModalUser.username}`)
      setTimeout(() => setSuccess(''), 3000)
    } catch (err) {
      setPinError(getApiErrorMessage(err, 'Failed to update PIN'))
    } finally {
      setPinSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <SectionHeader
        title="User Management"
        desc="Manage employee access, roles, and Manager Override PINs"
        action={
          <button onClick={() => setShowAdd(v => !v)} className="flex items-center gap-2 px-4 py-2 bg-[var(--sf-orange)] hover:bg-[#d95316] text-white rounded-xl text-sm font-semibold transition-colors cursor-pointer">
            <Plus size={15} /> Add User
          </button>
        }
      />

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm font-medium text-green-700">
          {success}
        </div>
      )}

      {showAdd && (
        <Card>
          <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">New User</p>
          <div className="grid grid-cols-2 gap-3 mb-3">
            <Field label="Username">
              <input type="text" placeholder="johndoe" value={form.username} onChange={e => setForm(f => ({ ...f, username: e.target.value }))} className={inputCls} />
            </Field>
            <Field label="Email">
              <input type="email" placeholder="user@intmax.com" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} className={inputCls} />
            </Field>
            <Field label="Role">
              <select value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value as Role }))} className={inputCls}>
                <option value="superadmin">Super Admin</option>
                <option value="admin">Admin</option>
                <option value="manager">Manager</option>
                <option value="cashier">Cashier</option>
              </select>
            </Field>
            <Field label="Branch Assignment">
              <select value={form.branchId} onChange={e => setForm(f => ({ ...f, branchId: e.target.value }))} className={inputCls}>
                <option value="">— Global / None —</option>
                {branches.map(b => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </Field>
            <Field label="Password">
              <div className="relative">
                <input type={showPw ? 'text' : 'password'} placeholder="••••••••" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} className={cn(inputCls, 'pr-10')} />
                <button type="button" onClick={() => setShowPw(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">
                  {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
              </div>
            </Field>
            <Field label="Manager Override PIN (4-8 digits)">
              <div className="relative">
                <input
                  type="password"
                  placeholder={form.role === 'cashier' ? 'Optional for cashiers' : 'e.g. 1234'}
                  maxLength={8}
                  value={form.pin}
                  onChange={e => setForm(f => ({ ...f, pin: e.target.value }))}
                  className={inputCls}
                />
              </div>
            </Field>
          </div>
          <div className="flex gap-2 justify-end">
            <button onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-lg border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">Cancel</button>
            <button onClick={addUser} disabled={saving} className="px-4 py-2 rounded-lg bg-[var(--sf-orange)] text-white text-sm font-semibold hover:bg-[#d95316] transition-colors flex items-center gap-1.5 disabled:opacity-60 cursor-pointer">
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} Add User
            </button>
          </div>
        </Card>
      )}

      <Card className="p-0 overflow-hidden">
        {loading ? (
          <div className="py-12 flex items-center justify-center gap-3 text-gray-400">
            <Loader2 size={20} className="animate-spin" /><span className="text-sm">Loading users…</span>
          </div>
        ) : (
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                {['Employee', 'Role', 'Assigned Branch', 'Override PIN', 'Status', ''].map(h => (
                  <th key={h} className="px-5 py-3.5 text-[10px] font-bold text-gray-400 uppercase tracking-widest">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {users.map(u => {
                const isManagerial = ['superadmin', 'admin', 'manager'].includes(u.role)

                return (
                  <tr key={u.id} className="group hover:bg-gray-50/60 transition-colors">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-[var(--sf-blue)] text-white flex items-center justify-center text-xs font-bold shrink-0">{u.username[0].toUpperCase()}</div>
                        <div>
                          <p className="text-sm font-semibold text-[var(--sf-text)]">{u.username}</p>
                          <p className="text-xs text-gray-400">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <span className={cn('text-xs font-bold px-2.5 py-1 rounded-full capitalize', ROLE_COLORS[u.role])}>{u.role}</span>
                    </td>
                    <td className="px-5 py-4 text-xs font-semibold text-gray-500">
                      {u.Branch?.name || 'Global / None'}
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2">
                        {u.hasPin ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            PIN Active
                          </span>
                        ) : (
                          <span className={cn(
                            'inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full',
                            isManagerial ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'text-gray-400 bg-gray-50'
                          )}>
                            {isManagerial ? 'No PIN Set' : 'None'}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setPinModalUser(u)
                            setNewPinInput('')
                            setPinError('')
                          }}
                          className="p-1 text-gray-400 hover:text-[var(--sf-orange)] hover:bg-orange-50 rounded-md transition-colors"
                          title="Set / Reset Manager Override PIN"
                        >
                          <KeyRound size={13} />
                        </button>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <button onClick={() => toggleActive(u)} className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                        {u.isActive
                          ? <><ToggleRight size={20} className="text-green-500" /><span className="text-green-600">Active</span></>
                          : <><ToggleLeft  size={20} className="text-gray-400"  /><span className="text-gray-400">Inactive</span></>
                        }
                      </button>
                    </td>
                    <td className="px-5 py-4">
                      <button onClick={() => deleteUser(u.id)} className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-all cursor-pointer">
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </Card>

      {/* Set PIN Modal */}
      {pinModalUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-gray-100 flex flex-col gap-4 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-100">
                  <KeyRound size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black text-gray-900">Set Override PIN</h3>
                  <p className="text-xs text-gray-500">For {pinModalUser.username} ({pinModalUser.role})</p>
                </div>
              </div>
              <button
                onClick={() => setPinModalUser(null)}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center"
              >
                <X size={15} />
              </button>
            </div>

            {pinError && (
              <div className="p-3 bg-red-50 text-red-700 text-xs font-semibold rounded-xl border border-red-200">
                {pinError}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-gray-500">
                Numeric PIN (4–8 digits)
              </label>
              <input
                type="password"
                maxLength={8}
                value={newPinInput}
                onChange={e => setNewPinInput(e.target.value)}
                placeholder="Leave blank to remove PIN"
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl font-black text-xl text-gray-900 focus:bg-white focus:border-[var(--sf-orange)] transition-all outline-hidden text-center"
                autoFocus
              />
              <p className="text-[10px] text-gray-400 text-center">
                Used to authorize voids, price overrides, discounts, and no-sale drawer openings.
              </p>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPinModalUser(null)}
                className="flex-1 py-3 px-4 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSavePin}
                disabled={pinSaving}
                className="flex-1 py-3 px-4 rounded-xl bg-[var(--sf-orange)] hover:bg-[#d95316] text-white text-xs font-black shadow-md flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {pinSaving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                <span>Save PIN</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Security Section ─────────────────────────────────────────────────────────
function SecuritySection() {
  const { user } = useAuthStore()
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew]         = useState(false)

  // My PIN State
  const [myPin, setMyPin]             = useState('')
  const [myPassword, setMyPassword]   = useState('')
  const [pinSaved, setPinSaved]       = useState(false)
  const [pinSaving, setPinSaving]     = useState(false)
  const [pinError, setPinError]       = useState('')

  const handleUpdateMyPin = async (e: React.FormEvent) => {
    e.preventDefault()
    setPinError('')
    if (myPin && (myPin.length < 4 || myPin.length > 8)) {
      setPinError('PIN must be 4 to 8 numeric digits')
      return
    }

    setPinSaving(true)
    try {
      await api.put('/auth/me/pin', { currentPassword: myPassword || undefined, newPin: myPin ? myPin.trim() : null })
      setPinSaved(true)
      setMyPin('')
      setMyPassword('')
      setTimeout(() => setPinSaved(false), 3000)
    } catch (err: any) {
      setPinError(getApiErrorMessage(err, 'Failed to update override PIN'))
    } finally {
      setPinSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <SectionHeader title="Security & Roles" desc="Password and Manager Override PIN settings" />

      {/* My Override PIN Card */}
      {['superadmin', 'admin', 'manager'].includes(user?.role || '') && (
        <Card className="border-amber-100 bg-amber-50/20">
          <div className="flex items-center gap-2 mb-3">
            <KeyRound size={16} className="text-amber-600" />
            <h3 className="font-bold text-sm text-gray-900">My Manager Override PIN</h3>
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold ml-auto">
              High-Risk Authorization
            </span>
          </div>
          <p className="text-xs text-gray-500 mb-4">
            Your personal PIN used to authorize high-risk actions at checkout (Item Voids, Line Discounts, Price Overrides, and Drawer Openings).
          </p>

          {pinError && (
            <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700">
              {pinError}
            </div>
          )}

          {pinSaved && (
            <div className="mb-3 rounded-xl border border-green-200 bg-green-50 px-3.5 py-2.5 text-xs font-semibold text-green-700 flex items-center gap-1.5">
              <Check size={14} /> Override PIN successfully updated!
            </div>
          )}

          <form onSubmit={handleUpdateMyPin} className="space-y-3 max-w-sm">
            <Field label="New 4–8 Digit PIN">
              <input
                type="password"
                maxLength={8}
                value={myPin}
                onChange={e => setMyPin(e.target.value)}
                placeholder="Enter new 4–8 digit PIN"
                className={inputCls}
              />
            </Field>

            <Field label="Verify with Current Password">
              <input
                type="password"
                value={myPassword}
                onChange={e => setMyPassword(e.target.value)}
                placeholder="Account password"
                className={inputCls}
              />
            </Field>

            <button
              type="submit"
              disabled={pinSaving || !myPin}
              className="flex items-center gap-2 px-4 py-2.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-black shadow-md transition-colors disabled:opacity-50 cursor-pointer"
            >
              {pinSaving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
              Update Override PIN
            </button>
          </form>
        </Card>
      )}

      <Card>
        <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">Change Password</p>
        <div className="space-y-3 max-w-sm">
          <Field label="Current Password">
            <div className="relative">
              <input type={showCurrent ? 'text' : 'password'} placeholder="••••••••" className={cn(inputCls, 'pr-10')} />
              <button type="button" onClick={() => setShowCurrent(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">
                {showCurrent ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </Field>
          <Field label="New Password">
            <div className="relative">
              <input type={showNew ? 'text' : 'password'} placeholder="••••••••" className={cn(inputCls, 'pr-10')} />
              <button type="button" onClick={() => setShowNew(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">
                {showNew ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </Field>
          <Field label="Confirm New Password">
            <input type="password" placeholder="••••••••" className={inputCls} />
          </Field>
          <button className="flex items-center gap-2 px-4 py-2 bg-[var(--sf-blue)] hover:bg-[#1a1e4a] text-white rounded-xl text-sm font-semibold transition-colors mt-1 cursor-pointer">
            <Save size={14} /> Update Password
          </button>
        </div>
      </Card>

      <Card>
        <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">Manager Authorization Policies</p>
        <div className="space-y-3">
          <ToggleRow label="Require Manager PIN for Item Voids in POS"               defaultChecked={true}  />
          <ToggleRow label="Require Manager PIN for Manual Line / Order Discounts"   defaultChecked={true}  />
          <ToggleRow label="Require Manager PIN for Unit Price Overrides"            defaultChecked={true}  />
          <ToggleRow label="Require Manager PIN for No-Sale Cash Drawer Openings"     defaultChecked={true}  />
          <ToggleRow label="Require PIN for Refunds & Returns"                       defaultChecked={true}  />
          <ToggleRow label="Auto-logout register after 15 min idle"                  defaultChecked={true}  />
        </div>
      </Card>
    </div>
  )
}

// ─── Sensitive Actions Log (Audit Log Viewer) ─────────────────────────────────
function AuditLogsSection() {
  const [logs, setLogs] = useState<AuditLog[]>([])
  const [stats, setStats] = useState<AuditStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [totalCount, setTotalCount] = useState(0)

  // Filters
  const [actionFilter, setActionFilter] = useState('ALL')
  const [period, setPeriod]             = useState<'today' | 'week' | 'month' | 'all'>('week')
  const [search, setSearch]             = useState('')

  // Detail Modal
  const [selectedLog, setSelectedLog]   = useState<AuditLog | null>(null)

  const fetchLogs = useCallback(async () => {
    setLoading(true)
    try {
      const now = new Date()
      let startDate: string | undefined
      const endDate = now.toISOString().slice(0, 10)

      if (period === 'today') {
        startDate = endDate
      } else if (period === 'week') {
        const d = new Date(now)
        d.setDate(now.getDate() - 7)
        startDate = d.toISOString().slice(0, 10)
      } else if (period === 'month') {
        const d = new Date(now)
        d.setDate(now.getDate() - 30)
        startDate = d.toISOString().slice(0, 10)
      }

      const params: any = {
        page,
        limit: 25,
        action: actionFilter !== 'ALL' ? actionFilter : undefined,
        startDate,
        endDate: period !== 'all' ? endDate : undefined,
        search: search.trim() || undefined
      }

      const [logsRes, statsRes] = await Promise.all([
        api.get('/audit-logs', { params }),
        api.get('/audit-logs/stats', { params: { startDate, endDate: period !== 'all' ? endDate : undefined } })
      ])

      setLogs(logsRes.data.logs || [])
      setTotalPages(logsRes.data.totalPages || 1)
      setTotalCount(logsRes.data.total || 0)
      setStats(statsRes.data)
    } catch (err) {
      console.error('Failed to load audit logs:', err)
    } finally {
      setLoading(false)
    }
  }, [page, actionFilter, period, search])

  useEffect(() => {
    fetchLogs()
  }, [fetchLogs])

  const handleExportCSV = () => {
    if (logs.length === 0) return
    const headers = ['Timestamp', 'Action', 'Category', 'Severity', 'Performer', 'AuthorizedBy', 'Reason', 'Details']
    const rows = logs.map(l => [
      new Date(l.createdAt).toLocaleString(),
      l.action,
      l.category,
      l.severity,
      l.Performer?.username || l.userId,
      l.Authorizer?.username || 'Direct/Self',
      `"${(l.reason || '').replace(/"/g, '""')}"`,
      `"${JSON.stringify(l.details || {}).replace(/"/g, '""')}"`
    ])

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(e => e.join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `audit_logs_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const getActionBadge = (action: string) => {
    switch (action) {
      case 'ITEM_VOID':
      case 'CART_CLEAR':
        return 'bg-red-100 text-red-700 border-red-200'
      case 'PRICE_OVERRIDE':
        return 'bg-amber-100 text-amber-800 border-amber-200'
      case 'MANUAL_DISCOUNT':
      case 'LINE_DISCOUNT':
      case 'DISCOUNT_OVERRIDE':
        return 'bg-blue-100 text-blue-800 border-blue-200'
      case 'NO_SALE_DRAWER_OPEN':
        return 'bg-purple-100 text-purple-800 border-purple-200'
      default:
        return 'bg-gray-100 text-gray-700 border-gray-200'
    }
  }

  return (
    <div className="space-y-5">
      <SectionHeader
        title="Sensitive Actions & Audit Log"
        desc="Immutable ledger of all manager authorizations, item voids, price overrides, discounts, and drawer kicks"
        action={
          <div className="flex items-center gap-2">
            <button
              onClick={() => fetchLogs()}
              disabled={loading}
              className="p-2 bg-white border border-gray-200 hover:bg-gray-50 rounded-xl text-gray-600 transition-colors cursor-pointer"
              title="Refresh Logs"
            >
              <RefreshCw size={15} className={cn(loading && 'animate-spin')} />
            </button>
            <button
              onClick={handleExportCSV}
              disabled={logs.length === 0}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
            >
              <Download size={14} /> Export CSV
            </button>
          </div>
        }
      />

      {/* KPI Stats Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-white rounded-2xl p-3.5 border border-gray-100">
          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400">Total Events</p>
          <p className="text-xl font-black text-gray-900 mt-0.5">{stats?.totalLogs ?? totalCount}</p>
        </div>
        <div className="bg-white rounded-2xl p-3.5 border border-gray-100">
          <p className="text-[10px] font-bold uppercase tracking-wider text-red-500">Item Voids</p>
          <p className="text-xl font-black text-red-600 mt-0.5">{stats?.voidsCount ?? 0}</p>
        </div>
        <div className="bg-white rounded-2xl p-3.5 border border-gray-100">
          <p className="text-[10px] font-bold uppercase tracking-wider text-blue-500">Discounts</p>
          <p className="text-xl font-black text-blue-600 mt-0.5">{stats?.discountsCount ?? 0}</p>
        </div>
        <div className="bg-white rounded-2xl p-3.5 border border-gray-100">
          <p className="text-[10px] font-bold uppercase tracking-wider text-amber-500">Price Overrides</p>
          <p className="text-xl font-black text-amber-600 mt-0.5">{stats?.priceOverridesCount ?? 0}</p>
        </div>
        <div className="bg-white rounded-2xl p-3.5 border border-gray-100">
          <p className="text-[10px] font-bold uppercase tracking-wider text-purple-500">Drawer Kicks</p>
          <p className="text-xl font-black text-purple-600 mt-0.5">{stats?.drawerOpensCount ?? 0}</p>
        </div>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white rounded-2xl p-3.5 border border-gray-100 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          {/* Action Filter */}
          <div className="flex items-center gap-1.5 bg-gray-50 border border-gray-200 rounded-xl px-2.5 py-1.5">
            <Filter size={13} className="text-gray-400" />
            <select
              value={actionFilter}
              onChange={e => { setActionFilter(e.target.value); setPage(1) }}
              className="bg-transparent text-xs font-bold text-gray-700 outline-none cursor-pointer"
            >
              <option value="ALL">All Actions</option>
              <option value="ITEM_VOID">Item Voids</option>
              <option value="CART_CLEAR">Cart Voids</option>
              <option value="PRICE_OVERRIDE">Price Overrides</option>
              <option value="MANUAL_DISCOUNT">Discounts</option>
              <option value="NO_SALE_DRAWER_OPEN">No-Sale Drawer Opens</option>
            </select>
          </div>

          {/* Time Range */}
          <div className="flex bg-gray-50 border border-gray-200 rounded-xl p-1 gap-1">
            {[
              { id: 'today', label: 'Today' },
              { id: 'week', label: '7 Days' },
              { id: 'month', label: '30 Days' },
              { id: 'all', label: 'All Time' },
            ].map(t => (
              <button
                key={t.id}
                onClick={() => { setPeriod(t.id as any); setPage(1) }}
                className={cn(
                  'px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer',
                  period === t.id ? 'bg-white shadow-2xs text-[var(--sf-orange)]' : 'text-gray-500 hover:text-gray-900'
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Search */}
        <div className="relative min-w-[220px]">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search reason or action..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 text-xs bg-gray-50 border border-gray-200 rounded-xl outline-none focus:bg-white focus:border-[var(--sf-orange)] transition"
          />
        </div>
      </div>

      {/* Audit Logs Table */}
      <Card className="p-0 overflow-hidden">
        {loading ? (
          <div className="py-16 flex items-center justify-center gap-3 text-gray-400">
            <Loader2 size={24} className="animate-spin text-[var(--sf-orange)]" />
            <span className="text-sm font-medium">Loading audit events…</span>
          </div>
        ) : logs.length === 0 ? (
          <div className="py-16 flex flex-col items-center justify-center text-gray-300 gap-2">
            <ShieldCheck size={48} strokeWidth={1.2} />
            <p className="text-sm font-bold text-gray-500">No sensitive action records found</p>
            <p className="text-xs text-gray-400">High-risk manager overrides will be logged here in real time</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-gray-50/80 border-b border-gray-100">
                <tr>
                  {['Timestamp', 'Action', 'Performer', 'Authorized By', 'Reason / Reference', 'Details Summary', ''].map(h => (
                    <th key={h} className="px-4 py-3.5 text-[10px] font-black text-gray-400 uppercase tracking-widest">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50 text-xs">
                {logs.map(log => {
                  const dateStr = new Date(log.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })
                  const timeStr = new Date(log.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

                  return (
                    <tr key={log.id} className="hover:bg-gray-50/70 transition-colors">
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <p className="font-bold text-gray-800">{timeStr}</p>
                        <p className="text-[10px] text-gray-400">{dateStr}</p>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className={cn('px-2.5 py-1 rounded-full text-[10px] font-black border uppercase tracking-wider', getActionBadge(log.action))}>
                          {log.action.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <div className="w-6 h-6 rounded-full bg-gray-200 text-gray-700 text-[10px] font-bold flex items-center justify-center">
                            {(log.Performer?.username || 'U')[0].toUpperCase()}
                          </div>
                          <div>
                            <p className="font-bold text-gray-800">{log.Performer?.username || 'Unknown'}</p>
                            <p className="text-[10px] text-gray-400 capitalize">{log.Performer?.role || 'Staff'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        {log.Authorizer ? (
                          <div className="flex items-center gap-1.5 bg-emerald-50 border border-emerald-200/60 px-2 py-1 rounded-lg w-fit">
                            <ShieldCheck size={12} className="text-emerald-600" />
                            <span className="font-bold text-emerald-800 text-[11px]">{log.Authorizer.username}</span>
                            <span className="text-[9px] text-emerald-600 font-semibold uppercase">({log.Authorizer.role})</span>
                          </div>
                        ) : (
                          <span className="text-gray-400 text-[11px]">Direct action</span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 max-w-[220px]">
                        <p className="text-gray-700 font-medium truncate" title={log.reason || ''}>
                          {log.reason || '—'}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 max-w-[240px]">
                        <div className="text-[11px] text-gray-500 truncate">
                          {log.action === 'ITEM_VOID' && log.details?.productName && (
                            <span>Voided: <b>{log.details.quantity}x {log.details.productName}</b></span>
                          )}
                          {log.action === 'PRICE_OVERRIDE' && log.details?.newPrice && (
                            <span>{log.details.productName}: <b>{formatCurrency(Number(log.details.originalPrice))} ➔ {formatCurrency(Number(log.details.newPrice))}</b></span>
                          )}
                          {log.action === 'MANUAL_DISCOUNT' && (
                            <span>Discount: <b>{log.details?.discountType === 'percentage' ? `${log.details.discountValue}%` : formatCurrency(Number(log.details?.discountAmount ?? log.details?.discountValue))}</b></span>
                          )}
                          {log.action === 'CART_CLEAR' && (
                            <span>Cleared: <b>{log.details?.cartItemCount ?? 0} item lines</b></span>
                          )}
                          {log.action === 'NO_SALE_DRAWER_OPEN' && (
                            <span className="text-purple-700 font-medium">Physical cash drawer unlocked</span>
                          )}
                          {!['ITEM_VOID', 'PRICE_OVERRIDE', 'MANUAL_DISCOUNT', 'CART_CLEAR', 'NO_SALE_DRAWER_OPEN'].includes(log.action) && (
                            <span>{JSON.stringify(log.details || {})}</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedLog(log)}
                          className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-[10px] transition-colors cursor-pointer"
                        >
                          View JSON
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination Footer */}
        {totalPages > 1 && (
          <div className="px-5 py-3 border-t border-gray-100 flex items-center justify-between bg-gray-50/50">
            <span className="text-xs text-gray-500 font-medium">
              Page {page} of {totalPages} ({totalCount} total entries)
            </span>
            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage(p => Math.max(1, p - 1))}
                className="px-3 py-1 bg-white border border-gray-200 rounded-lg text-xs font-bold disabled:opacity-40"
              >
                Previous
              </button>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage(p => p + 1)}
                className="px-3 py-1 bg-white border border-gray-200 rounded-lg text-xs font-bold disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </Card>

      {/* Log Details Modal */}
      {selectedLog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 w-full max-w-lg shadow-2xl border border-gray-100 flex flex-col gap-4 animate-in zoom-in-95 duration-200 max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-gray-100 text-gray-700 flex items-center justify-center">
                  <ShieldAlert size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black text-gray-900">Audit Log Event</h3>
                  <p className="text-xs text-gray-400 font-mono">{selectedLog.id}</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedLog(null)}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center"
              >
                <X size={15} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-gray-50 p-3 rounded-xl">
                <span className="text-[10px] text-gray-400 uppercase font-bold block">Action</span>
                <span className="font-bold text-gray-900">{selectedLog.action}</span>
              </div>
              <div className="bg-gray-50 p-3 rounded-xl">
                <span className="text-[10px] text-gray-400 uppercase font-bold block">Severity</span>
                <span className="font-bold text-gray-900 uppercase">{selectedLog.severity}</span>
              </div>
              <div className="bg-gray-50 p-3 rounded-xl">
                <span className="text-[10px] text-gray-400 uppercase font-bold block">Cashier / Performer</span>
                <span className="font-bold text-gray-900">{selectedLog.Performer?.username} ({selectedLog.Performer?.role})</span>
              </div>
              <div className="bg-gray-50 p-3 rounded-xl">
                <span className="text-[10px] text-gray-400 uppercase font-bold block">Authorized By</span>
                <span className="font-bold text-emerald-700">{selectedLog.Authorizer ? `${selectedLog.Authorizer.username} (${selectedLog.Authorizer.role})` : 'N/A'}</span>
              </div>
              <div className="col-span-2 bg-gray-50 p-3 rounded-xl">
                <span className="text-[10px] text-gray-400 uppercase font-bold block">Reason Given</span>
                <span className="font-medium text-gray-800">{selectedLog.reason || 'None specified'}</span>
              </div>
            </div>

            <div>
              <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-1.5">
                Raw Event Payload (JSON)
              </span>
              <pre className="bg-gray-950 text-emerald-400 p-4 rounded-2xl text-xs font-mono overflow-x-auto max-h-48 scrollbar-hide">
                {JSON.stringify(selectedLog.details, null, 2)}
              </pre>
            </div>

            <div className="flex justify-end pt-1">
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="px-4 py-2 bg-gray-900 hover:bg-black text-white text-xs font-bold rounded-xl"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ─── Terminal Section ─────────────────────────────────────────────────────────
function TerminalSection() {
  return (
    <div className="space-y-4">
      <SectionHeader title="Terminal Configuration" desc="Hardware and POS terminal settings" />
      <Card>
        <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">Terminal Info</p>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Terminal ID"><input type="text" defaultValue="REG-01" className={inputCls} /></Field>
          <Field label="Terminal Name"><input type="text" defaultValue="Main Counter" className={inputCls} /></Field>
          <Field label="Printer IP"><input type="text" defaultValue="192.168.1.100" className={inputCls} /></Field>
          <Field label="Barcode Scanner">
            <select defaultValue="usb" className={inputCls}>
              <option value="usb">USB Scanner</option>
              <option value="bluetooth">Bluetooth Scanner</option>
              <option value="camera">Camera</option>
            </select>
          </Field>
        </div>
      </Card>
      <Card>
        <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">Display Options</p>
        <div className="space-y-3">
          <ToggleRow label="Show product images in POS"     defaultChecked={true}  />
          <ToggleRow label="Auto-print receipt on checkout" defaultChecked={false} />
          <ToggleRow label="Sound on item scan"             defaultChecked={true}  />
          <ToggleRow label="Show stock count on POS grid"   defaultChecked={true}  />
        </div>
      </Card>
    </div>
  )
}

// ─── Notifications Section ────────────────────────────────────────────────────
function NotificationsSection() {
  return (
    <div className="space-y-4">
      <SectionHeader title="Notifications" desc="Configure alerts and system notifications" />
      <Card>
        <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">Stock Alerts</p>
        <div className="space-y-3">
          <ToggleRow label="Notify when product reaches low stock" defaultChecked={true}  />
          <ToggleRow label="Notify when product is out of stock"   defaultChecked={true}  />
          <ToggleRow label="Daily inventory summary email"         defaultChecked={false} />
        </div>
      </Card>
      <Card>
        <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">Sales Alerts</p>
        <div className="space-y-3">
          <ToggleRow label="End-of-day sales summary"               defaultChecked={true}  />
          <ToggleRow label="Alert on large transactions (> Ksh 5,000)" defaultChecked={true}  />
          <ToggleRow label="Refund notifications"                   defaultChecked={true}  />
          <ToggleRow label="Weekly performance report email"        defaultChecked={false} />
        </div>
      </Card>
    </div>
  )
}
