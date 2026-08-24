import { useState, useEffect, useCallback } from 'react'
import {
  Store, Users, Monitor, ShieldCheck, Bell,
  Receipt, Save, Trash2, Plus, Check,
  Eye, EyeOff, ToggleLeft, ToggleRight, Loader2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import type { Branch } from '@/types'
import { useTenantStore } from '@/store/tenantStore'
import api from '@/lib/api'

type Section = 'business' | 'users' | 'terminal' | 'security' | 'notifications'

type Role = 'superadmin' | 'admin' | 'manager' | 'cashier'
interface StaffUser { id: string; username: string; email: string; role: Role; isActive: boolean; branchId?: string; Branch?: { id: string; name: string } }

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

  const nav: { id: Section; label: string; icon: React.ElementType }[] = [
    { id: 'business',      label: 'Business Profile',  icon: Store       },
    { id: 'users',         label: 'User Management',   icon: Users       },
    { id: 'terminal',      label: 'Terminal Config',   icon: Monitor     },
    { id: 'security',      label: 'Security & Roles',  icon: ShieldCheck },
    { id: 'notifications', label: 'Notifications',     icon: Bell        },
  ]

  return (
    <div className="flex gap-5">
      {/* Sidebar */}
      <aside className="w-52 shrink-0 bg-white rounded-xl border border-gray-100 p-3 flex flex-col gap-1 self-start">
        {nav.map(n => (
          <button
            key={n.id}
            onClick={() => setSection(n.id)}
            className={cn(
              'flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-all text-left',
              section === n.id
                ? 'bg-[var(--sf-orange)] text-white'
                : 'text-gray-500 hover:bg-gray-50 hover:text-[var(--sf-text)]'
            )}
          >
            <n.icon size={16} className="shrink-0" />
            {n.label}
          </button>
        ))}
      </aside>

      {/* Content */}
      <div className="flex-1 min-w-0">
        {section === 'business'      && <BusinessSection />}
        {section === 'users'         && <UsersSection />}
        {section === 'terminal'      && <TerminalSection />}
        {section === 'security'      && <SecuritySection />}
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
      <button onClick={() => setOn(v => !v)} className="shrink-0 ml-4">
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
              'flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all disabled:opacity-60',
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
  const [form, setForm]       = useState({ username: '', email: '', role: 'cashier' as Role, password: '', branchId: '' })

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
      branchId: form.branchId || undefined
    }

    setError('')
    setSuccess('')

    if (!payload.username || !payload.email || !payload.password) {
      setError('Username, email, and password are required')
      return
    }

    setSaving(true)
    try {
      await api.post('/auth/register', payload)
      setForm({ username: '', email: '', role: 'cashier', password: '', branchId: '' })
      setShowAdd(false)
      await fetchUsers()
      setSuccess('User created successfully')
    } catch (err) {
      setError(getApiErrorMessage(err, 'Could not create user'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <SectionHeader
        title="User Management"
        desc="Manage employee access and permissions"
        action={
          <button onClick={() => setShowAdd(v => !v)} className="flex items-center gap-2 px-4 py-2 bg-[var(--sf-orange)] hover:bg-[#d95316] text-white rounded-xl text-sm font-semibold transition-colors">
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
            <div className="col-span-2">
              <Field label="Password">
                <div className="relative">
                  <input type={showPw ? 'text' : 'password'} placeholder="••••••••" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} className={cn(inputCls, 'pr-10')} />
                  <button type="button" onClick={() => setShowPw(v => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400">
                    {showPw ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
              </Field>
            </div>
          </div>
          <div className="flex gap-2 justify-end">
            <button onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-lg border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">Cancel</button>
            <button onClick={addUser} disabled={saving} className="px-4 py-2 rounded-lg bg-[var(--sf-orange)] text-white text-sm font-semibold hover:bg-[#d95316] transition-colors flex items-center gap-1.5 disabled:opacity-60">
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
                {['Employee', 'Role', 'Assigned Branch', 'Status', ''].map(h => (
                  <th key={h} className="px-5 py-3.5 text-[10px] font-bold text-gray-400 uppercase tracking-widest">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {users.map(u => (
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
                    <button onClick={() => toggleActive(u)} className="flex items-center gap-2 text-xs font-semibold">
                      {u.isActive
                        ? <><ToggleRight size={20} className="text-green-500" /><span className="text-green-600">Active</span></>
                        : <><ToggleLeft  size={20} className="text-gray-400"  /><span className="text-gray-400">Inactive</span></>
                      }
                    </button>
                  </td>
                  <td className="px-5 py-4">
                    <button onClick={() => deleteUser(u.id)} className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-all">
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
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

// ─── Security Section ─────────────────────────────────────────────────────────
function SecuritySection() {
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew]         = useState(false)

  return (
    <div className="space-y-4">
      <SectionHeader title="Security & Roles" desc="Password and access control settings" />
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
          <button className="flex items-center gap-2 px-4 py-2 bg-[var(--sf-blue)] hover:bg-[#1a1e4a] text-white rounded-xl text-sm font-semibold transition-colors mt-1">
            <Save size={14} /> Update Password
          </button>
        </div>
      </Card>
      <Card>
        <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">Access Control</p>
        <div className="space-y-3">
          <ToggleRow label="Require PIN for refunds"            defaultChecked={true}  />
          <ToggleRow label="Require PIN for discounts > 10%"   defaultChecked={true}  />
          <ToggleRow label="Allow cashier to delete cart items" defaultChecked={false} />
          <ToggleRow label="Auto-logout after 15 min idle"      defaultChecked={true}  />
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
