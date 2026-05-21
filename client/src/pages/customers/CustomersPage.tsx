import { useState, useMemo, useEffect, useCallback } from 'react'
import {
  Search, UserPlus, Mail, Phone, Trophy,
  ShoppingBag, X, Star, Users, TrendingUp,
  Edit2, Trash2, Check, ChevronRight, Loader2,
} from 'lucide-react'
import { cn, formatCurrency, formatDate } from '@/lib/utils'
import type { Customer } from '@/types'
import api from '@/lib/api'

function getTier(spent: number): { label: string; color: string; next: number; pct: number } {
  if (spent >= 50000) return { label: 'Platinum', color: 'text-purple-600', next: 50000, pct: 100 }
  if (spent >= 20000) return { label: 'Gold',     color: 'text-yellow-600', next: 50000, pct: Math.round((spent / 50000) * 100) }
  if (spent >= 5000)  return { label: 'Silver',   color: 'text-gray-500',   next: 20000, pct: Math.round((spent / 20000) * 100) }
  return               { label: 'Bronze',  color: 'text-orange-700', next: 5000,  pct: Math.round((spent / 5000)  * 100) }
}

const EMPTY_FORM = { name: '', email: '', phone: '' }
type FormState = typeof EMPTY_FORM

export default function CustomersPage() {
  const [customers, setCustomers]   = useState<Customer[]>([])
  const [loading, setLoading]       = useState(true)
  const [search, setSearch]         = useState('')
  const [selected, setSelected]     = useState<Customer | null>(null)
  const [modal, setModal]           = useState<'add' | 'edit' | 'delete' | null>(null)
  const [target, setTarget]         = useState<Customer | null>(null)
  const [form, setForm]             = useState<FormState>(EMPTY_FORM)
  const [errors, setErrors]         = useState<Partial<FormState>>({})
  const [saving, setSaving]         = useState(false)

  const fetchCustomers = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/customers', { params: { limit: 500 } })
      setCustomers(data.customers)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchCustomers() }, [fetchCustomers])

  const filtered = useMemo(() =>
    customers.filter(c =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.email?.toLowerCase().includes(search.toLowerCase()) ||
      c.phone?.includes(search)
    ),
    [customers, search]
  )

  const stats = useMemo(() => ({
    total:   customers.length,
    active:  customers.filter(c => c.totalOrders > 0).length,
    revenue: customers.reduce((s, c) => s + Number(c.totalSpent), 0),
  }), [customers])

  const openAdd    = () => { setForm(EMPTY_FORM); setErrors({}); setTarget(null); setModal('add') }
  const openEdit   = (c: Customer) => { setForm({ name: c.name, email: c.email ?? '', phone: c.phone ?? '' }); setErrors({}); setTarget(c); setModal('edit') }
  const openDelete = (c: Customer) => { setTarget(c); setModal('delete') }
  const closeModal = () => { setModal(null); setTarget(null) }

  const validate = () => {
    const e: Partial<FormState> = {}
    if (!form.name.trim()) e.name = 'Required'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const handleSave = async () => {
    if (!validate()) return
    setSaving(true)
    const payload = { name: form.name.trim(), email: form.email.trim() || undefined, phone: form.phone.trim() || undefined }
    try {
      if (modal === 'add') {
        await api.post('/customers', payload)
      } else if (modal === 'edit' && target) {
        await api.put(`/customers/${target.id}`, payload)
      }
      await fetchCustomers()
      closeModal()
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
      setErrors(e => ({ ...e, name: msg ?? 'Save failed' }))
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!target) return
    setSaving(true)
    try {
      await api.delete(`/customers/${target.id}`)
      if (selected?.id === target.id) setSelected(null)
      await fetchCustomers()
      closeModal()
    } catch (err) {
      console.error(err)
    } finally {
      setSaving(false)
    }
  }

  const setField = (k: keyof FormState, v: string) => {
    setForm(f => ({ ...f, [k]: v }))
    setErrors(e => ({ ...e, [k]: undefined }))
  }

  return (
    <>
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-[var(--sf-text)]">Customers</h1>
            <p className="text-xs text-gray-400 mt-0.5">Manage customer profiles and loyalty</p>
          </div>
          <button onClick={openAdd} className="flex items-center gap-2 bg-[var(--sf-orange)] hover:bg-[#d95316] text-white font-semibold px-4 py-2.5 rounded-xl shadow-md shadow-orange-200 transition-all text-sm">
            <UserPlus size={16} /> Add Customer
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {[
            { label: 'Total Customers',  value: String(stats.total),           icon: Users,      iconBg: 'bg-blue-50',  iconColor: 'text-blue-600'  },
            { label: 'Active Customers', value: String(stats.active),          icon: Star,       iconBg: 'bg-amber-50', iconColor: 'text-amber-600' },
            { label: 'Total Revenue',    value: formatCurrency(stats.revenue), icon: TrendingUp, iconBg: 'bg-green-50', iconColor: 'text-green-600' },
          ].map(s => (
            <div key={s.label} className="bg-white rounded-xl px-4 py-3.5 flex items-center gap-3 border border-gray-100">
              <div className={cn('w-9 h-9 rounded-lg flex items-center justify-center shrink-0', s.iconBg)}>
                <s.icon size={18} className={s.iconColor} />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider truncate">{s.label}</p>
                <p className="text-lg font-black text-[var(--sf-text)] leading-tight">{s.value}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="flex gap-4 items-start">
          <div className="flex-1 min-w-0 bg-white rounded-xl border border-gray-100 overflow-hidden flex flex-col">
            <div className="px-4 py-3 border-b border-gray-100">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={16} />
                <input type="text" placeholder="Search by name, email, or phone…" value={search} onChange={e => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-gray-50 rounded-lg border border-transparent focus:border-[var(--sf-orange)] focus:ring-2 focus:ring-[var(--sf-orange)]/20 outline-none text-sm transition" />
              </div>
            </div>

            {loading ? (
              <div className="py-16 flex items-center justify-center gap-3 text-gray-400">
                <Loader2 size={22} className="animate-spin" /><span className="text-sm">Loading customers…</span>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-gray-50 border-b border-gray-100">
                    <tr>
                      {['Customer', 'Contact', 'Orders', 'Total Spent', 'Tier', 'Joined', ''].map(h => (
                        <th key={h} className="px-5 py-3.5 text-[10px] font-bold text-gray-400 uppercase tracking-widest whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {filtered.map(c => {
                      const tier       = getTier(Number(c.totalSpent))
                      const isSelected = selected?.id === c.id
                      return (
                        <tr key={c.id} onClick={() => setSelected(isSelected ? null : c)}
                          className={cn('group cursor-pointer transition-colors', isSelected ? 'bg-[var(--sf-orange)]/5' : 'hover:bg-gray-50/80')}>
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-xl bg-[var(--sf-blue)] flex items-center justify-center text-white font-bold text-sm shrink-0">{c.name[0]}</div>
                              <span className={cn('font-semibold text-sm transition-colors', isSelected ? 'text-[var(--sf-orange)]' : 'text-[var(--sf-text)] group-hover:text-[var(--sf-orange)]')}>{c.name}</span>
                            </div>
                          </td>
                          <td className="px-5 py-4">
                            <div className="space-y-0.5">
                              {c.email && <p className="text-xs text-gray-500 flex items-center gap-1.5"><Mail size={11} className="text-gray-300" />{c.email}</p>}
                              {c.phone && <p className="text-xs text-gray-500 flex items-center gap-1.5"><Phone size={11} className="text-gray-300" />{c.phone}</p>}
                            </div>
                          </td>
                          <td className="px-5 py-4 text-sm font-semibold text-[var(--sf-text)]">{c.totalOrders}</td>
                          <td className="px-5 py-4 font-bold text-[var(--sf-text)]">{formatCurrency(Number(c.totalSpent))}</td>
                          <td className="px-5 py-4">
                            <span className={cn('text-xs font-bold flex items-center gap-1', tier.color)}>
                              <Star size={11} fill="currentColor" />{tier.label}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-xs text-gray-400">{c.createdAt ? formatDate(c.createdAt) : '—'}</td>
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button onClick={e => { e.stopPropagation(); openEdit(c) }} className="p-1.5 rounded-lg text-gray-400 hover:text-[var(--sf-blue)] hover:bg-blue-50 transition-colors"><Edit2 size={14} /></button>
                              <button onClick={e => { e.stopPropagation(); openDelete(c) }} className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors"><Trash2 size={14} /></button>
                              <ChevronRight size={14} className={cn('text-gray-300 transition-transform', isSelected && 'rotate-90 text-[var(--sf-orange)]')} />
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
                {filtered.length === 0 && (
                  <div className="py-16 flex flex-col items-center justify-center text-gray-300 gap-3">
                    <Users size={40} strokeWidth={1.2} /><p className="text-sm">No customers found</p>
                  </div>
                )}
              </div>
            )}
            <div className="px-5 py-3 border-t border-gray-100 text-xs text-gray-400 font-medium">{filtered.length} of {customers.length} customers</div>
          </div>

          <div className={cn('shrink-0 bg-white rounded-xl border border-gray-100 overflow-hidden transition-all duration-300 flex flex-col', selected ? 'w-[320px] xl:w-[360px]' : 'w-0')}>
            {selected && <CustomerDetail customer={selected} onClose={() => setSelected(null)} onEdit={openEdit} />}
          </div>
        </div>
      </div>

      {(modal === 'add' || modal === 'edit') && (
        <ModalOverlay onClose={closeModal}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden">
            <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100">
              <h2 className="font-bold text-[var(--sf-text)]">{modal === 'add' ? 'Add Customer' : 'Edit Customer'}</h2>
              <button onClick={closeModal} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 transition-colors"><X size={18} /></button>
            </div>
            <div className="p-6 space-y-4">
              <Field label="Full Name" error={errors.name}>
                <input type="text" placeholder="e.g. Juan dela Cruz" value={form.name} onChange={e => setField('name', e.target.value)} className={inputCls(!!errors.name)} />
              </Field>
              <Field label="Email (optional)">
                <input type="email" placeholder="email@example.com" value={form.email} onChange={e => setField('email', e.target.value)} className={inputCls(false)} />
              </Field>
              <Field label="Phone (optional)">
                <input type="tel" placeholder="07XX-XXX-XXXX" value={form.phone} onChange={e => setField('phone', e.target.value)} className={inputCls(false)} />
              </Field>
            </div>
            <div className="px-6 pb-6 flex gap-3">
              <button onClick={closeModal} className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">Cancel</button>
              <button onClick={handleSave} disabled={saving} className="flex-1 py-3 rounded-xl bg-[var(--sf-orange)] hover:bg-[#d95316] text-white text-sm font-bold transition-colors flex items-center justify-center gap-2 disabled:opacity-60">
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={16} />}
                {modal === 'add' ? 'Add Customer' : 'Save Changes'}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}

      {modal === 'delete' && target && (
        <ModalOverlay onClose={closeModal}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 space-y-5">
            <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mx-auto"><Trash2 size={22} className="text-red-500" /></div>
            <div className="text-center">
              <h2 className="font-bold text-[var(--sf-text)] mb-1">Remove Customer?</h2>
              <p className="text-sm text-gray-500"><span className="font-semibold text-[var(--sf-text)]">{target.name}</span> and all their data will be permanently removed.</p>
            </div>
            <div className="flex gap-3">
              <button onClick={closeModal} className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">Cancel</button>
              <button onClick={handleDelete} disabled={saving} className="flex-1 py-3 rounded-xl bg-red-500 hover:bg-red-600 text-white text-sm font-bold transition-colors flex items-center justify-center gap-2 disabled:opacity-60">
                {saving ? <Loader2 size={14} className="animate-spin" /> : 'Remove'}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}
    </>
  )
}

function CustomerDetail({ customer, onClose, onEdit }: { customer: Customer; onClose: () => void; onEdit: (c: Customer) => void }) {
  const tier     = getTier(Number(customer.totalSpent))
  const avgOrder = customer.totalOrders > 0 ? Number(customer.totalSpent) / customer.totalOrders : 0

  return (
    <>
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between shrink-0">
        <p className="font-bold text-[var(--sf-text)] text-sm">Customer Profile</p>
        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 transition-colors"><X size={16} /></button>
      </div>
      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        <div className="text-center pt-2">
          <div className="w-16 h-16 rounded-2xl bg-[var(--sf-blue)] mx-auto flex items-center justify-center text-white font-black text-2xl mb-3">{customer.name[0]}</div>
          <p className="font-bold text-[var(--sf-text)]">{customer.name}</p>
          <p className={cn('text-xs font-bold flex items-center justify-center gap-1 mt-1', tier.color)}>
            <Star size={11} fill="currentColor" />{tier.label} Member
          </p>
        </div>
        <div className="space-y-2">
          {customer.email && (
            <div className="flex items-center gap-2.5 text-sm text-gray-600 bg-gray-50 rounded-lg px-3 py-2.5">
              <Mail size={14} className="text-gray-400 shrink-0" /><span className="truncate text-xs">{customer.email}</span>
            </div>
          )}
          {customer.phone && (
            <div className="flex items-center gap-2.5 text-sm text-gray-600 bg-gray-50 rounded-lg px-3 py-2.5">
              <Phone size={14} className="text-gray-400 shrink-0" /><span className="text-xs">{customer.phone}</span>
            </div>
          )}
        </div>
        <div className="bg-[var(--sf-blue)] rounded-2xl p-4 text-white relative overflow-hidden">
          <div className="absolute -right-3 -bottom-3 opacity-10"><Trophy size={80} /></div>
          <div className="flex items-center gap-2 mb-3">
            <Trophy size={16} className="text-[var(--sf-orange)]" />
            <span className="text-xs font-bold uppercase tracking-wider opacity-60">Loyalty</span>
          </div>
          <p className="text-2xl font-black mb-3">{Math.floor(Number(customer.totalSpent) / 10).toLocaleString()} pts</p>
          <div className="space-y-1.5">
            <div className="flex justify-between text-[10px] font-semibold opacity-60">
              <span>{tier.label}</span><span>{tier.pct}% to next tier</span>
            </div>
            <div className="h-1.5 bg-white/10 rounded-full overflow-hidden">
              <div className="h-full bg-[var(--sf-orange)] rounded-full transition-all" style={{ width: `${tier.pct}%` }} />
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-gray-50 rounded-xl p-3">
            <div className="flex items-center gap-1.5 mb-1"><ShoppingBag size={13} className="text-blue-500" /><p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Orders</p></div>
            <p className="text-lg font-black text-[var(--sf-text)]">{customer.totalOrders}</p>
          </div>
          <div className="bg-gray-50 rounded-xl p-3">
            <div className="flex items-center gap-1.5 mb-1"><TrendingUp size={13} className="text-green-500" /><p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Avg Order</p></div>
            <p className="text-lg font-black text-[var(--sf-text)]">{formatCurrency(avgOrder)}</p>
          </div>
          <div className="bg-gray-50 rounded-xl p-3 col-span-2">
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-1">Total Spent</p>
            <p className="text-xl font-black text-[var(--sf-orange)]">{formatCurrency(Number(customer.totalSpent))}</p>
          </div>
        </div>
      </div>
      <div className="px-5 py-4 border-t border-gray-100 grid grid-cols-2 gap-2 shrink-0">
        <button onClick={() => onEdit(customer)} className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors">
          <Edit2 size={14} /> Edit
        </button>
        <button className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[var(--sf-blue)] hover:bg-[#1a1e4a] text-white text-xs font-semibold transition-colors">
          <ShoppingBag size={14} /> New Order
        </button>
      </div>
    </>
  )
}

function ModalOverlay({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      {children}
    </div>
  )
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">{label}</label>
      {children}
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  )
}

const inputCls = (hasError: boolean) =>
  cn('w-full px-3 py-2.5 text-sm rounded-lg border outline-none transition',
    hasError ? 'border-red-400 focus:ring-2 focus:ring-red-400/20' : 'border-gray-200 focus:border-[var(--sf-orange)] focus:ring-2 focus:ring-[var(--sf-orange)]/20')
