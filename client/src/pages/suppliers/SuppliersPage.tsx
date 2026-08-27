import { useState, useMemo, useEffect, useCallback } from 'react'
import {
  Search, Plus, Truck, X, Check, Edit2, Trash2,
  Phone, Mail, Package, ClipboardList, CheckCircle2,
  AlertCircle, ChevronRight, Loader2,
} from 'lucide-react'
import { cn, formatCurrency, formatDate } from '@/lib/utils'
import type { Supplier, PurchaseOrder } from '@/types'
import api from '@/lib/api'

type POStatus = 'draft' | 'sent' | 'partial' | 'received' | 'cancelled'

const PO_STATUS: Record<POStatus, { label: string; badge: string; icon: React.ElementType }> = {
  draft:     { label: 'Draft',     badge: 'bg-gray-100  text-gray-500',  icon: ClipboardList },
  sent:      { label: 'Sent',      badge: 'bg-blue-50   text-blue-700',  icon: Truck         },
  partial:   { label: 'Partial',   badge: 'bg-amber-50  text-amber-700', icon: AlertCircle   },
  received:  { label: 'Received',  badge: 'bg-green-50  text-green-700', icon: CheckCircle2  },
  cancelled: { label: 'Cancelled', badge: 'bg-red-50    text-red-600',   icon: X             },
}

const EMPTY_FORM = { name: '', contact: '', email: '', phone: '', category: '' }

export default function SuppliersPage() {
  const [suppliers, setSuppliers]   = useState<Supplier[]>([])
  const [loading, setLoading]       = useState(true)
  const [search, setSearch]         = useState('')
  const [selected, setSelected]     = useState<Supplier | null>(null)
  const [supplierPOs, setSupplierPOs] = useState<PurchaseOrder[]>([])
  const [modal, setModal]           = useState<'add' | 'edit' | 'delete' | null>(null)
  const [target, setTarget]         = useState<Supplier | null>(null)
  const [form, setForm]             = useState(EMPTY_FORM)
  const [errors, setErrors]         = useState<Partial<typeof EMPTY_FORM>>({})
  const [saving, setSaving]         = useState(false)
  const [activeTab, setActiveTab]   = useState<'orders' | 'info'>('orders')

  const fetchSuppliers = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/suppliers')
      setSuppliers(data)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchSuppliers() }, [fetchSuppliers])

  useEffect(() => {
    if (!selected) { setSupplierPOs([]); return }
    api.get('/suppliers/purchase-orders', { params: { supplierId: selected.id } })
      .then(({ data }) => setSupplierPOs(data))
      .catch(console.error)
  }, [selected])

  const filtered = useMemo(() =>
    suppliers.filter(s =>
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.category.toLowerCase().includes(search.toLowerCase())
    ),
    [suppliers, search]
  )

  const stats = useMemo(() => ({
    total:       suppliers.length,
    outstanding: suppliers.filter(s => Number(s.outstandingBalance) > 0).length,
    balance:     suppliers.reduce((s, x) => s + Number(x.outstandingBalance), 0),
  }), [suppliers])

  const openAdd    = () => { setForm(EMPTY_FORM); setErrors({}); setTarget(null); setModal('add') }
  const openEdit   = (s: Supplier) => { setForm({ name: s.name, contact: s.contact, email: s.email || '', phone: s.phone, category: s.category }); setErrors({}); setTarget(s); setModal('edit') }
  const openDelete = (s: Supplier) => { setTarget(s); setModal('delete') }
  const closeModal = () => { setModal(null); setTarget(null) }

  const validate = () => {
    const e: Partial<typeof EMPTY_FORM> = {}
    if (!form.name.trim())    e.name    = 'Required'
    if (!form.contact.trim()) e.contact = 'Required'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const handleSave = async () => {
    if (!validate()) return
    setSaving(true)
    try {
      if (modal === 'add') {
        await api.post('/suppliers', form)
      } else if (modal === 'edit' && target) {
        await api.put(`/suppliers/${target.id}`, form)
      }
      await fetchSuppliers()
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
      await api.delete(`/suppliers/${target.id}`)
      if (selected?.id === target.id) setSelected(null)
      await fetchSuppliers()
      closeModal()
    } catch (err) {
      console.error(err)
    } finally {
      setSaving(false)
    }
  }

  const setField = (k: keyof typeof EMPTY_FORM, v: string) => {
    setForm(f => ({ ...f, [k]: v }))
    setErrors(e => ({ ...e, [k]: undefined }))
  }

  return (
    <>
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-[var(--sf-text)]">Suppliers</h1>
            <p className="text-xs text-gray-400 mt-0.5">Manage purchase orders and delivery tracking</p>
          </div>
          <button onClick={openAdd} className="flex items-center gap-2 bg-[var(--sf-orange)] hover:bg-[#d95316] text-white font-semibold px-4 py-2.5 rounded-xl shadow-md shadow-orange-200 transition-all text-sm">
            <Plus size={16} /> Add Supplier
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {[
            { label: 'Total Suppliers',   value: String(stats.total),              icon: Truck,       bg: 'bg-blue-50',  color: 'text-blue-600'  },
            { label: 'With Balance Due',  value: String(stats.outstanding),        icon: AlertCircle, bg: 'bg-amber-50', color: 'text-amber-600' },
            { label: 'Total Outstanding', value: formatCurrency(stats.balance),    icon: Package,     bg: 'bg-red-50',   color: 'text-red-500'   },
          ].map(s => (
            <div key={s.label} className="bg-white rounded-xl px-4 py-3.5 flex items-center gap-3 border border-gray-100">
              <div className={cn('w-9 h-9 rounded-lg flex items-center justify-center shrink-0', s.bg)}>
                <s.icon size={18} className={s.color} />
              </div>
              <div className="min-w-0">
                <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider truncate">{s.label}</p>
                <p className="text-lg font-black text-[var(--sf-text)] leading-tight">{s.value}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="flex gap-4 items-start">
          <div className="flex-1 min-w-0 bg-white rounded-xl border border-gray-100 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={16} />
                <input type="text" placeholder="Search by name or category…" value={search} onChange={e => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-gray-50 rounded-lg border border-transparent focus:border-[var(--sf-orange)] focus:ring-2 focus:ring-[var(--sf-orange)]/20 outline-none text-sm transition" />
              </div>
            </div>

            {loading ? (
              <div className="py-16 flex items-center justify-center gap-3 text-gray-400">
                <Loader2 size={22} className="animate-spin" /><span className="text-sm">Loading suppliers…</span>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-gray-50 border-b border-gray-100">
                    <tr>
                      {['Supplier', 'Category', 'Contact', 'Orders', 'Outstanding', ''].map(h => (
                        <th key={h} className="px-5 py-3.5 text-[10px] font-bold text-gray-400 uppercase tracking-widest whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {filtered.map(s => {
                      const isSelected = selected?.id === s.id
                      return (
                        <tr key={s.id} onClick={() => setSelected(isSelected ? null : s)}
                          className={cn('group cursor-pointer transition-colors', isSelected ? 'bg-[var(--sf-orange)]/5' : 'hover:bg-gray-50/80')}>
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-xl bg-[var(--sf-blue)]/10 flex items-center justify-center shrink-0">
                                <Truck size={16} className="text-[var(--sf-blue)]" />
                              </div>
                              <p className={cn('font-semibold text-sm transition-colors', isSelected ? 'text-[var(--sf-orange)]' : 'text-[var(--sf-text)] group-hover:text-[var(--sf-orange)]')}>{s.name}</p>
                            </div>
                          </td>
                          <td className="px-5 py-4"><span className="text-xs font-semibold text-gray-600 bg-gray-100 px-2.5 py-1 rounded-lg">{s.category}</span></td>
                          <td className="px-5 py-4 text-sm text-gray-500">{s.contact}</td>
                          <td className="px-5 py-4 text-sm font-semibold text-[var(--sf-text)]">{s.totalOrders}</td>
                          <td className="px-5 py-4">
                            <span className={cn('text-sm font-bold', Number(s.outstandingBalance) > 0 ? 'text-red-500' : 'text-green-600')}>
                              {Number(s.outstandingBalance) > 0 ? formatCurrency(Number(s.outstandingBalance)) : 'Settled'}
                            </span>
                          </td>
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button onClick={e => { e.stopPropagation(); openEdit(s) }} className="p-1.5 rounded-lg text-gray-400 hover:text-[var(--sf-blue)] hover:bg-blue-50 transition-colors"><Edit2 size={14} /></button>
                              <button onClick={e => { e.stopPropagation(); openDelete(s) }} className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors"><Trash2 size={14} /></button>
                              <ChevronRight size={14} className={cn('transition-transform', isSelected && 'rotate-90 text-[var(--sf-orange)]')} />
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
                {filtered.length === 0 && (
                  <div className="py-16 flex flex-col items-center justify-center text-gray-300 gap-3">
                    <Truck size={40} strokeWidth={1.2} /><p className="text-sm">No suppliers found</p>
                  </div>
                )}
              </div>
            )}
            <div className="px-5 py-3 border-t border-gray-100 text-xs text-gray-400 font-medium">{filtered.length} of {suppliers.length} suppliers</div>
          </div>

          <div className={cn('shrink-0 bg-white rounded-xl border border-gray-100 overflow-hidden transition-all duration-300 flex flex-col', selected ? 'w-[340px]' : 'w-0')}>
            {selected && <SupplierDetail supplier={selected} orders={supplierPOs} activeTab={activeTab} setActiveTab={setActiveTab} onClose={() => setSelected(null)} onEdit={openEdit} />}
          </div>
        </div>
      </div>

      {(modal === 'add' || modal === 'edit') && (
        <ModalOverlay onClose={closeModal}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden">
            <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100">
              <h2 className="font-bold text-[var(--sf-text)]">{modal === 'add' ? 'Add Supplier' : 'Edit Supplier'}</h2>
              <button onClick={closeModal} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400"><X size={18} /></button>
            </div>
            <div className="p-6 space-y-4">
              {([['name', 'Company Name', 'e.g. FreshFarm Distributors'], ['contact', 'Contact Person', 'e.g. Maria Santos'], ['email', 'Email', 'supplier@email.com'], ['phone', 'Phone', '07XX-XXX-XXXX'], ['category', 'Category', 'e.g. Dairy & Produce']] as const).map(([key, label, placeholder]) => (
                <div key={key} className="space-y-1.5">
                  <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">{label}</label>
                  <input type="text" placeholder={placeholder} value={form[key]} onChange={e => setField(key, e.target.value)}
                    className={cn('w-full px-3 py-2.5 text-sm rounded-lg border outline-none transition', errors[key] ? 'border-red-400 focus:ring-2 focus:ring-red-400/20' : 'border-gray-200 focus:border-[var(--sf-orange)] focus:ring-2 focus:ring-[var(--sf-orange)]/20')} />
                  {errors[key] && <p className="text-xs text-red-500">{errors[key]}</p>}
                </div>
              ))}
            </div>
            <div className="px-6 pb-6 flex gap-3">
              <button onClick={closeModal} className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">Cancel</button>
              <button onClick={handleSave} disabled={saving} className="flex-1 py-3 rounded-xl bg-[var(--sf-orange)] hover:bg-[#d95316] text-white text-sm font-bold transition-colors flex items-center justify-center gap-2 disabled:opacity-60">
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={16} />}
                {modal === 'add' ? 'Add Supplier' : 'Save Changes'}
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
              <h2 className="font-bold text-[var(--sf-text)] mb-1">Remove Supplier?</h2>
              <p className="text-sm text-gray-500"><span className="font-semibold text-[var(--sf-text)]">{target.name}</span> and all related records will be removed.</p>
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

function SupplierDetail({ supplier: s, orders, activeTab, setActiveTab, onClose, onEdit }: {
  supplier: Supplier; orders: PurchaseOrder[]
  activeTab: 'orders' | 'info'; setActiveTab: (t: 'orders' | 'info') => void
  onClose: () => void; onEdit: (s: Supplier) => void
}) {
  return (
    <>
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between shrink-0">
        <p className="font-bold text-[var(--sf-text)] text-sm truncate">{s.name}</p>
        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 shrink-0"><X size={16} /></button>
      </div>
      <div className="flex border-b border-gray-100 px-5 shrink-0">
        {(['orders', 'info'] as const).map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className={cn('py-3 px-1 mr-4 text-xs font-semibold capitalize border-b-2 transition-colors', activeTab === tab ? 'border-[var(--sf-orange)] text-[var(--sf-orange)]' : 'border-transparent text-gray-400 hover:text-gray-600')}>
            {tab === 'orders' ? 'Purchase Orders' : 'Supplier Info'}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto p-5 space-y-3">
        {activeTab === 'info' && (
          <>
            <div className="space-y-2">
              {[{ icon: Mail, label: s.email }, { icon: Phone, label: s.phone }].map((row, i) => (
                <div key={i} className="flex items-center gap-2.5 bg-gray-50 rounded-lg px-3 py-2.5">
                  <row.icon size={14} className="text-gray-400 shrink-0" />
                  <span className="text-xs text-gray-600 truncate">{row.label}</span>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="bg-gray-50 rounded-xl p-3">
                <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-1">Total Orders</p>
                <p className="text-lg font-black text-[var(--sf-text)]">{s.totalOrders}</p>
              </div>
              <div className="bg-gray-50 rounded-xl p-3">
                <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-1">Outstanding</p>
                <p className={cn('text-lg font-black', Number(s.outstandingBalance) > 0 ? 'text-red-500' : 'text-green-600')}>
                  {Number(s.outstandingBalance) > 0 ? formatCurrency(Number(s.outstandingBalance)) : 'Settled'}
                </p>
              </div>
            </div>
          </>
        )}
        {activeTab === 'orders' && (
          orders.length === 0
            ? <div className="py-10 flex flex-col items-center text-gray-300 gap-2"><ClipboardList size={32} strokeWidth={1.2} /><p className="text-sm">No purchase orders</p></div>
            : orders.map(po => {
                const st = PO_STATUS[po.status as POStatus] ?? PO_STATUS.draft
                const StatusIcon = st.icon
                return (
                  <div key={po.id} className="bg-gray-50 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm text-[var(--sf-text)]">{po.poNumber}</span>
                      <span className={cn('inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider', st.badge)}>
                        <StatusIcon size={10} />{st.label}
                      </span>
                    </div>
                    <div className="space-y-1">
                      {(po.PurchaseOrderItems ?? []).map((item, i) => (
                        <div key={i} className="flex justify-between text-xs text-gray-500">
                          <span className="truncate">{item.productName} ×{item.quantity}</span>
                          <span className="font-semibold text-[var(--sf-text)] shrink-0 ml-2">{formatCurrency(Number(item.totalCost))}</span>
                        </div>
                      ))}
                    </div>
                    <div className="flex justify-between items-center pt-2 border-t border-gray-200">
                      <div>
                        <p className="text-[10px] text-gray-400">Expected</p>
                        <p className="text-xs font-semibold text-[var(--sf-text)]">{formatDate(po.expectedAt)}</p>
                      </div>
                      <p className="font-black text-[var(--sf-orange)]">{formatCurrency(Number(po.totalAmount))}</p>
                    </div>
                  </div>
                )
              })
        )}
      </div>
      <div className="px-5 py-4 border-t border-gray-100 shrink-0">
        <button onClick={() => onEdit(s)} className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors">
          <Edit2 size={14} /> Edit Supplier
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
