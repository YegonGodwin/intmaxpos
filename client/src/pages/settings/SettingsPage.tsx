import { useState } from 'react'
import {
  Store, Users, Monitor, ShieldCheck, Bell,
  Receipt, Save, Trash2, Plus, Check,
  Eye, EyeOff, ToggleLeft, ToggleRight,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type Section = 'business' | 'users' | 'terminal' | 'security' | 'notifications'

type Role = 'Admin' | 'Manager' | 'Cashier'
interface StaffUser { id: string; name: string; email: string; role: Role; active: boolean }

const INITIAL_USERS: StaffUser[] = [
  { id: '1', name: 'John Doe',   email: 'john@intmax.com',  role: 'Admin',   active: true  },
  { id: '2', name: 'Jane Smith', email: 'jane@intmax.com',  role: 'Manager', active: true  },
  { id: '3', name: 'Mike Ross',  email: 'mike@intmax.com',  role: 'Cashier', active: false },
]

const ROLE_COLORS: Record<Role, string> = {
  Admin:   'bg-purple-50 text-purple-700',
  Manager: 'bg-blue-50   text-blue-700',
  Cashier: 'bg-gray-100  text-gray-600',
}

const inputCls = 'w-full px-3 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-lg focus:border-[var(--sf-orange)] focus:ring-2 focus:ring-[var(--sf-orange)]/20 outline-none transition'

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
  const [saved, setSaved] = useState(false)
  const save = () => { setSaved(true); setTimeout(() => setSaved(false), 2000) }

  return (
    <div className="space-y-4">
      <SectionHeader
        title="Business Profile"
        desc="Configure your store identity and receipt details"
        action={
          <button onClick={save} className={cn('flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all', saved ? 'bg-green-500 text-white' : 'bg-[var(--sf-blue)] hover:bg-[#1a1e4a] text-white')}>
            {saved ? <Check size={15} /> : <Save size={15} />}
            {saved ? 'Saved!' : 'Save Changes'}
          </button>
        }
      />
      <Card>
        <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">Store Information</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Store Name">
            <input type="text" defaultValue="IntMax Supermarket - Branch 01" className={inputCls} />
          </Field>
          <Field label="Contact Number">
            <input type="text" defaultValue="+63 912 345 6789" className={inputCls} />
          </Field>
          <Field label="Email Address">
            <input type="email" defaultValue="branch01@intmax.com" className={inputCls} />
          </Field>
          <Field label="Tax Identification (TIN)">
            <input type="text" defaultValue="000-123-456-789" className={inputCls} />
          </Field>
          <div className="md:col-span-2">
            <Field label="Store Address">
              <textarea defaultValue="123 Business Avenue, Suite 100, Metro Manila, Philippines" rows={2} className={cn(inputCls, 'resize-none')} />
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
            <input type="text" defaultValue="IntMax Supermarket" className={inputCls} />
          </Field>
          <Field label="Receipt Footer">
            <input type="text" defaultValue="Thank you for shopping with us!" className={inputCls} />
          </Field>
          <Field label="VAT Rate (%)">
            <input type="number" defaultValue="12" className={inputCls} />
          </Field>
          <Field label="Currency">
            <select defaultValue="PHP" className={inputCls}>
              <option value="PHP">PHP — Philippine Peso</option>
              <option value="USD">USD — US Dollar</option>
            </select>
          </Field>
        </div>
      </Card>
    </div>
  )
}

// ─── Users Section ────────────────────────────────────────────────────────────
function UsersSection() {
  const [users, setUsers]     = useState<StaffUser[]>(INITIAL_USERS)
  const [showAdd, setShowAdd] = useState(false)
  const [showPw, setShowPw]   = useState(false)
  const [form, setForm]       = useState({ name: '', email: '', role: 'Cashier' as Role, password: '' })

  const toggleActive = (id: string) =>
    setUsers(u => u.map(x => x.id === id ? { ...x, active: !x.active } : x))

  const deleteUser = (id: string) => setUsers(u => u.filter(x => x.id !== id))

  const addUser = () => {
    if (!form.name || !form.email) return
    setUsers(u => [...u, { id: String(Date.now()), ...form, active: true }])
    setForm({ name: '', email: '', role: 'Cashier', password: '' })
    setShowAdd(false)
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

      {showAdd && (
        <Card>
          <p className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-4">New User</p>
          <div className="grid grid-cols-2 gap-3 mb-3">
            <Field label="Full Name">
              <input type="text" placeholder="Juan dela Cruz" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} className={inputCls} />
            </Field>
            <Field label="Email">
              <input type="email" placeholder="user@intmax.com" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} className={inputCls} />
            </Field>
            <Field label="Role">
              <select value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value as Role }))} className={inputCls}>
                <option>Admin</option><option>Manager</option><option>Cashier</option>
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
          </div>
          <div className="flex gap-2 justify-end">
            <button onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-lg border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">Cancel</button>
            <button onClick={addUser} className="px-4 py-2 rounded-lg bg-[var(--sf-orange)] text-white text-sm font-semibold hover:bg-[#d95316] transition-colors flex items-center gap-1.5">
              <Check size={14} /> Add User
            </button>
          </div>
        </Card>
      )}

      <Card className="p-0 overflow-hidden">
        <table className="w-full text-left">
          <thead className="bg-gray-50 border-b border-gray-100">
            <tr>
              {['Employee', 'Role', 'Status', ''].map(h => (
                <th key={h} className="px-5 py-3.5 text-[10px] font-bold text-gray-400 uppercase tracking-widest">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-50">
            {users.map(u => (
              <tr key={u.id} className="group hover:bg-gray-50/60 transition-colors">
                <td className="px-5 py-4">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-[var(--sf-blue)] text-white flex items-center justify-center text-xs font-bold shrink-0">{u.name[0]}</div>
                    <div>
                      <p className="text-sm font-semibold text-[var(--sf-text)]">{u.name}</p>
                      <p className="text-xs text-gray-400">{u.email}</p>
                    </div>
                  </div>
                </td>
                <td className="px-5 py-4">
                  <span className={cn('text-xs font-bold px-2.5 py-1 rounded-full', ROLE_COLORS[u.role])}>{u.role}</span>
                </td>
                <td className="px-5 py-4">
                  <button onClick={() => toggleActive(u.id)} className="flex items-center gap-2 text-xs font-semibold">
                    {u.active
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
          <ToggleRow label="Alert on large transactions (> ₱5,000)" defaultChecked={true}  />
          <ToggleRow label="Refund notifications"                   defaultChecked={true}  />
          <ToggleRow label="Weekly performance report email"        defaultChecked={false} />
        </div>
      </Card>
    </div>
  )
}
