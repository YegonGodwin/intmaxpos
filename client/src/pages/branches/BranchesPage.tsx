import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Building2, Check, Edit2, Loader2, Mail, MapPin,
  Phone, Plus, Search, Store, Trash2, Users, X,
  ToggleLeft, ToggleRight, UserPlus, UserMinus,
  Package, TrendingUp, AlertTriangle, ShoppingBag,
  ChevronDown, DollarSign,
} from 'lucide-react'
import { cn, formatCurrency, formatDate } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'
import type { Branch, BranchStaff, BranchStats } from '@/types'
import api from '@/lib/api'

type BranchStatus = 'active' | 'inactive'
type Modal = 'add' | 'edit' | 'delete' | null

const EMPTY_FORM = {
  name: '',
  code: '',
  managerId: '',
  managerName: '',
  phone: '',
  email: '',
  address: '',
  city: '',
  registerCount: 1,
  status: 'active' as BranchStatus,
  notes: '',
}

const STATUS_BADGE: Record<BranchStatus, string> = {
  active:   'bg-green-50 text-green-700',
  inactive: 'bg-gray-100 text-gray-500',
}

const ROLE_BADGE: Record<string, string> = {
  admin:   'bg-purple-50 text-purple-700',
  manager: 'bg-blue-50 text-blue-700',
  cashier: 'bg-gray-100 text-gray-600',
}

export default function BranchesPage() {
  const { user } = useAuthStore()
  const isAdmin = user?.role === 'admin'
  const isManager = user?.role === 'manager'
  const isCashier = user?.role === 'cashier'

  const [branches, setBranches]       = useState<Branch[]>([])
  const [allUsers, setAllUsers]       = useState<BranchStaff[]>([])
  const [loading, setLoading]         = useState(true)
  const [search, setSearch]           = useState('')
  const [statusFilter, setStatusFilter] = useState<BranchStatus | 'all'>('all')
  const [selected, setSelected]       = useState<Branch | null>(null)
  const [modal, setModal]             = useState<Modal>(null)
  const [target, setTarget]           = useState<Branch | null>(null)
  const [form, setForm]               = useState(EMPTY_FORM)
  const [errors, setErrors]           = useState<Partial<Record<keyof typeof EMPTY_FORM, string>>>({})
  const [saving, setSaving]           = useState(false)
  const [toggling, setToggling]       = useState<string | null>(null)

  const fetchBranches = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/branches', { params: { status: 'all' } })
      setBranches(data)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchAllUsers = useCallback(async () => {
    if (isCashier) return
    try {
      const { data } = await api.get('/users')
      setAllUsers(data)
    } catch (err) {
      console.error(err)
    }
  }, [isCashier])

  useEffect(() => {
    void fetchBranches()
    void fetchAllUsers()
  }, [fetchBranches, fetchAllUsers])

  // Keep selected branch in sync after refetch
  useEffect(() => {
    if (selected) {
      const updated = branches.find(b => b.id === selected.id)
      if (updated) setSelected(updated)
    }
  }, [branches]) // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = useMemo(() =>
    branches.filter(b => {
      const q = search.toLowerCase()
      const matchesSearch = b.name.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        (b.city ?? '').toLowerCase().includes(q)
      const matchesStatus = statusFilter === 'all' || b.status === statusFilter
      return matchesSearch && matchesStatus
    }),
    [branches, search, statusFilter]
  )

  const stats = useMemo(() => ({
    total:     branches.length,
    active:    branches.filter(b => b.status === 'active').length,
    registers: branches.reduce((sum, b) => sum + Number(b.registerCount ?? 0), 0),
  }), [branches])

  const openAdd = () => {
    setForm(EMPTY_FORM)
    setErrors({})
    setTarget(null)
    setModal('add')
  }

  const openEdit = (branch: Branch) => {
    setForm({
      name:          branch.name,
      code:          branch.code,
      managerId:     branch.managerId ?? '',
      managerName:   branch.managerName ?? '',
      phone:         branch.phone ?? '',
      email:         branch.email ?? '',
      address:       branch.address ?? '',
      city:          branch.city ?? '',
      registerCount: branch.registerCount ?? 1,
      status:        branch.status,
      notes:         branch.notes ?? '',
    })
    setErrors({})
    setTarget(branch)
    setModal('edit')
  }

  const openDelete = (branch: Branch) => { setTarget(branch); setModal('delete') }
  const closeModal = () => { setModal(null); setTarget(null) }

  const setField = (key: keyof typeof EMPTY_FORM, value: string | number) => {
    setForm(prev => ({ ...prev, [key]: value }))
    setErrors(prev => ({ ...prev, [key]: undefined }))
  }

  const validate = () => {
    const next: Partial<Record<keyof typeof EMPTY_FORM, string>> = {}
    if (!form.name.trim())                          next.name          = 'Required'
    if (!form.code.trim())                          next.code          = 'Required'
    if (Number(form.registerCount) < 0)             next.registerCount = 'Cannot be negative'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const saveBranch = async () => {
    if (!validate()) return
    setSaving(true)
    try {
      const payload = {
        ...form,
        code:          form.code.trim().toUpperCase(),
        registerCount: Number(form.registerCount),
        managerId:     form.managerId || null,
      }
      if (modal === 'add') {
        await api.post('/branches', payload)
      } else if (modal === 'edit' && target) {
        await api.put(`/branches/${target.id}`, payload)
      }
      await fetchBranches()
      closeModal()
    } catch (err: unknown) {
      const message = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
      setErrors(prev => ({ ...prev, name: message ?? 'Save failed' }))
    } finally {
      setSaving(false)
    }
  }

  const deactivateBranch = async () => {
    if (!target) return
    setSaving(true)
    try {
      await api.delete(`/branches/${target.id}`)
      if (selected?.id === target.id) setSelected(null)
      await fetchBranches()
      closeModal()
    } catch (err) {
      console.error(err)
    } finally {
      setSaving(false)
    }
  }

  const handleToggleStatus = async (branch: Branch, e: React.MouseEvent) => {
    e.stopPropagation()
    setToggling(branch.id)
    try {
      await api.patch(`/branches/${branch.id}/toggle-status`)
      await fetchBranches()
    } catch (err) {
      console.error(err)
    } finally {
      setToggling(null)
    }
  }

  // Manager options: users with manager role not yet assigned elsewhere (or assigned to this branch)
  const managerOptions = useMemo(() =>
    allUsers.filter(u => u.role === 'manager' && (u.branchId == null || u.branchId === target?.id || u.branchId === selected?.id)),
    [allUsers, target, selected]
  )

  return (
    <>
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold text-[var(--sf-text)]">Branches</h1>
            <p className="text-xs text-gray-400 mt-0.5">Manage operating locations, staff assignments, and inventory snapshots</p>
          </div>
          {isAdmin && (
            <button onClick={openAdd} className="flex items-center gap-2 bg-[var(--sf-orange)] hover:bg-[#d95316] text-white font-semibold px-4 py-2.5 rounded-xl shadow-md shadow-orange-200 transition-all text-sm">
              <Plus size={16} /> Add Branch
            </button>
          )}
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {[
            { label: 'Total Branches',  value: stats.total,     icon: Building2, bg: 'bg-blue-50',  color: 'text-blue-600'  },
            { label: 'Active Branches', value: stats.active,    icon: Store,     bg: 'bg-green-50', color: 'text-green-600' },
            { label: 'POS Registers',   value: stats.registers, icon: Users,     bg: 'bg-amber-50', color: 'text-amber-600' },
          ].map(s => (
            <div key={s.label} className="bg-white rounded-xl px-4 py-3.5 flex items-center gap-3 border border-gray-100">
              <div className={cn('w-9 h-9 rounded-lg flex items-center justify-center shrink-0', s.bg)}>
                <s.icon size={18} className={s.color} />
              </div>
              <div>
                <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">{s.label}</p>
                <p className="text-xl font-black text-[var(--sf-text)]">{s.value}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-col lg:flex-row gap-4 items-start">
          {/* Branch list */}
          <div className="flex-1 min-w-0 bg-white rounded-xl border border-gray-100 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 flex flex-col md:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={16} />
                <input type="text" placeholder="Search by branch, code, or city..." value={search}
                  onChange={e => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 bg-gray-50 rounded-lg border border-transparent focus:border-[var(--sf-orange)] focus:ring-2 focus:ring-[var(--sf-orange)]/20 outline-none text-sm transition" />
              </div>
              <div className="flex gap-1.5">
                {(['all', 'active', 'inactive'] as const).map(s => (
                  <button key={s} onClick={() => setStatusFilter(s)}
                    className={cn('px-3 py-2 rounded-lg text-xs font-semibold capitalize transition-all border',
                      statusFilter === s
                        ? 'bg-[var(--sf-blue)] text-white border-[var(--sf-blue)]'
                        : 'bg-white text-gray-500 border-gray-200 hover:border-[var(--sf-blue)] hover:text-[var(--sf-blue)]'
                    )}>
                    {s}
                  </button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="py-16 flex items-center justify-center gap-3 text-gray-400">
                <Loader2 size={22} className="animate-spin" /><span className="text-sm">Loading branches...</span>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-gray-50 border-b border-gray-100">
                    <tr>
                      {['Branch', 'City', 'Manager', 'Registers', 'Status', ''].map(h => (
                        <th key={h} className="px-5 py-3.5 text-[10px] font-bold text-gray-400 uppercase tracking-widest whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {filtered.map(branch => {
                      const isSelected = selected?.id === branch.id
                      const isToggling = toggling === branch.id
                      return (
                        <tr key={branch.id} onClick={() => setSelected(isSelected ? null : branch)}
                          className={cn('group cursor-pointer transition-colors', isSelected ? 'bg-[var(--sf-orange)]/5' : 'hover:bg-gray-50/80')}>
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-xl bg-[var(--sf-blue)]/10 flex items-center justify-center shrink-0">
                                <Building2 size={16} className="text-[var(--sf-blue)]" />
                              </div>
                              <div className="min-w-0">
                                <p className={cn('font-semibold text-sm transition-colors truncate', isSelected ? 'text-[var(--sf-orange)]' : 'text-[var(--sf-text)] group-hover:text-[var(--sf-orange)]')}>{branch.name}</p>
                                <p className="text-[10px] font-mono text-gray-400">{branch.code}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-4 text-sm text-gray-500">{branch.city || '-'}</td>
                          <td className="px-5 py-4 text-sm text-gray-500">{branch.managerName || '-'}</td>
                          <td className="px-5 py-4 text-sm font-semibold text-[var(--sf-text)]">{branch.registerCount}</td>
                          <td className="px-5 py-4">
                            <span className={cn('text-xs font-bold px-2.5 py-1 rounded-full capitalize', STATUS_BADGE[branch.status])}>{branch.status}</span>
                          </td>
                          <td className="px-5 py-4">
                            {!isCashier && (
                              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                {/* Activate / Deactivate toggle */}
                                {isAdmin && (
                                  <button
                                    onClick={e => handleToggleStatus(branch, e)}
                                    disabled={isToggling}
                                    title={branch.status === 'active' ? 'Deactivate' : 'Activate'}
                                    className={cn(
                                      'p-1.5 rounded-lg transition-colors',
                                      branch.status === 'active'
                                        ? 'text-green-500 hover:text-amber-500 hover:bg-amber-50'
                                        : 'text-gray-400 hover:text-green-500 hover:bg-green-50'
                                    )}
                                  >
                                    {isToggling
                                      ? <Loader2 size={14} className="animate-spin" />
                                      : branch.status === 'active'
                                        ? <ToggleRight size={16} />
                                        : <ToggleLeft size={16} />
                                    }
                                  </button>
                                )}
                                <button onClick={e => { e.stopPropagation(); openEdit(branch) }} className="p-1.5 rounded-lg text-gray-400 hover:text-[var(--sf-blue)] hover:bg-blue-50 transition-colors"><Edit2 size={14} /></button>
                                {isAdmin && <button onClick={e => { e.stopPropagation(); openDelete(branch) }} className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors"><Trash2 size={14} /></button>}
                              </div>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
                {filtered.length === 0 && (
                  <div className="py-16 flex flex-col items-center justify-center text-gray-300 gap-3">
                    <Building2 size={40} strokeWidth={1.2} /><p className="text-sm">No branches found</p>
                  </div>
                )}
              </div>
            )}
            <div className="px-5 py-3 border-t border-gray-100 text-xs text-gray-400 font-medium">{filtered.length} of {branches.length} branches</div>
          </div>

          {/* Detail panel */}
          <div className={cn('shrink-0 bg-white rounded-xl border border-gray-100 overflow-hidden transition-all duration-300 flex flex-col', selected ? 'w-full lg:w-[380px]' : 'w-0 border-0')}>
            {selected && (
              <BranchDetail
                branch={selected}
                isAdmin={isAdmin}
                isManager={isManager}
                isCashier={isCashier}
                allUsers={allUsers}
                managerOptions={managerOptions}
                onClose={() => setSelected(null)}
                onEdit={openEdit}
                onStaffChange={async () => { await fetchBranches(); await fetchAllUsers() }}
              />
            )}
          </div>
        </div>
      </div>

      {/* Add / Edit modal */}
      {(modal === 'add' || modal === 'edit') && (
        <ModalOverlay onClose={closeModal}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100">
              <h2 className="font-bold text-[var(--sf-text)]">{modal === 'add' ? 'Add Branch' : 'Edit Branch'}</h2>
              <button onClick={closeModal} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400"><X size={18} /></button>
            </div>
            <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[70vh] overflow-y-auto">
              {isAdmin && (
                <>
                  <Field label="Branch Name" error={errors.name}>
                    <input value={form.name} onChange={e => setField('name', e.target.value)} placeholder="Branch 04 - Thika Road" className={inputCls(errors.name)} />
                  </Field>
                  <Field label="Branch Code" error={errors.code}>
                    <input value={form.code} onChange={e => setField('code', e.target.value)} placeholder="BR-004" className={inputCls(errors.code)} />
                  </Field>
                  <Field label="Assign Manager">
                    <select
                      value={form.managerId}
                      onChange={e => {
                        const u = allUsers.find(x => x.id === e.target.value)
                        setField('managerId', e.target.value)
                        setField('managerName', u?.username ?? '')
                      }}
                      className={inputCls()}
                    >
                      <option value="">— No manager assigned —</option>
                      {managerOptions.map(u => (
                        <option key={u.id} value={u.id}>{u.username}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="City">
                    <input value={form.city} onChange={e => setField('city', e.target.value)} placeholder="Nairobi" className={inputCls()} />
                  </Field>
                  <Field label="Registers" error={errors.registerCount}>
                    <input type="number" min="0" value={form.registerCount} onChange={e => setField('registerCount', Number(e.target.value))} className={inputCls(errors.registerCount)} />
                  </Field>
                  <Field label="Status">
                    <select value={form.status} onChange={e => setField('status', e.target.value as BranchStatus)} className={inputCls()}>
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </Field>
                </>
              )}
              
              <Field label="Phone">
                <input value={form.phone} onChange={e => setField('phone', e.target.value)} placeholder="+254 700 000 000" className={inputCls()} />
              </Field>
              <Field label="Email">
                <input value={form.email} onChange={e => setField('email', e.target.value)} placeholder="branch@intmax.com" className={inputCls()} />
              </Field>
              <div className="md:col-span-2">
                <Field label="Address">
                  <textarea rows={2} value={form.address} onChange={e => setField('address', e.target.value)} placeholder="Street address" className={cn(inputCls(), 'resize-none')} />
                </Field>
              </div>
              <div className="md:col-span-2">
                <Field label="Notes">
                  <textarea rows={2} value={form.notes} onChange={e => setField('notes', e.target.value)} placeholder="Operational notes" className={cn(inputCls(), 'resize-none')} />
                </Field>
              </div>
            </div>
            <div className="px-6 pb-6 flex gap-3">
              <button onClick={closeModal} className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">Cancel</button>
              <button onClick={saveBranch} disabled={saving} className="flex-1 py-3 rounded-xl bg-[var(--sf-orange)] hover:bg-[#d95316] text-white text-sm font-bold transition-colors flex items-center justify-center gap-2 disabled:opacity-60">
                {saving ? <Loader2 size={14} className="animate-spin" /> : <Check size={16} />}
                Save Branch
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}

      {/* Deactivate confirm */}
      {modal === 'delete' && target && (
        <ModalOverlay onClose={closeModal}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 space-y-5">
            <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mx-auto"><Trash2 size={22} className="text-red-500" /></div>
            <div className="text-center">
              <h2 className="font-bold text-[var(--sf-text)] mb-1">Deactivate Branch?</h2>
              <p className="text-sm text-gray-500"><span className="font-semibold text-[var(--sf-text)]">{target.name}</span> will no longer appear in new stock transfers.</p>
            </div>
            <div className="flex gap-3">
              <button onClick={closeModal} className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">Cancel</button>
              <button onClick={deactivateBranch} disabled={saving} className="flex-1 py-3 rounded-xl bg-red-500 hover:bg-red-600 text-white text-sm font-bold transition-colors flex items-center justify-center gap-2 disabled:opacity-60">
                {saving ? <Loader2 size={14} className="animate-spin" /> : 'Deactivate'}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}
    </>
  )
}

// ─── Branch Detail Panel ──────────────────────────────────────────────────────

interface BranchDetailProps {
  branch: Branch
  isAdmin: boolean
  isManager: boolean
  isCashier: boolean
  allUsers: BranchStaff[]
  managerOptions: BranchStaff[]
  onClose: () => void
  onEdit: (branch: Branch) => void
  onStaffChange: () => Promise<void>
}

type DetailTab = 'overview' | 'staff' | 'inventory'

function BranchDetail({ branch, isAdmin, isManager, isCashier, allUsers, onClose, onEdit, onStaffChange }: BranchDetailProps) {
  const [tab, setTab]           = useState<DetailTab>('overview')
  const [staff, setStaff]       = useState<BranchStaff[]>([])
  const [stats, setStats]       = useState<BranchStats | null>(null)
  const [loadingStaff, setLoadingStaff]   = useState(false)
  const [loadingStats, setLoadingStats]   = useState(false)
  const [assignSearch, setAssignSearch]   = useState('')
  const [showAssign, setShowAssign]       = useState(false)
  const [assigning, setAssigning]         = useState(false)
  const [unassigning, setUnassigning]     = useState<string | null>(null)

  useEffect(() => {
    setTab('overview')
    setShowAssign(false)
    setAssignSearch('')
  }, [branch.id])

  useEffect(() => {
    if (tab === 'staff') {
      setLoadingStaff(true)
      api.get(`/branches/${branch.id}/staff`)
        .then(({ data }) => setStaff(data))
        .catch(console.error)
        .finally(() => setLoadingStaff(false))
    }
    if (tab === 'inventory') {
      setLoadingStats(true)
      api.get(`/branches/${branch.id}/stats`)
        .then(({ data }) => setStats(data))
        .catch(console.error)
        .finally(() => setLoadingStats(false))
    }
  }, [tab, branch.id])

  const handleAssign = async (userId: string) => {
    setAssigning(true)
    try {
      await api.post(`/branches/${branch.id}/staff`, { userId })
      const { data } = await api.get(`/branches/${branch.id}/staff`)
      setStaff(data)
      await onStaffChange()
      setShowAssign(false)
      setAssignSearch('')
    } catch (err) {
      console.error(err)
    } finally {
      setAssigning(false)
    }
  }

  const handleUnassign = async (userId: string) => {
    setUnassigning(userId)
    try {
      await api.delete(`/branches/${branch.id}/staff/${userId}`)
      setStaff(prev => prev.filter(u => u.id !== userId))
      await onStaffChange()
    } catch (err) {
      console.error(err)
    } finally {
      setUnassigning(null)
    }
  }

  // Users not yet assigned to this branch (available to assign)
  const assignable = useMemo(() =>
    allUsers.filter(u =>
      u.role !== 'admin' &&
      u.branchId !== branch.id &&
      u.username.toLowerCase().includes(assignSearch.toLowerCase())
    ),
    [allUsers, branch.id, assignSearch]
  )

  const TABS: { id: DetailTab; label: string; icon: React.ElementType }[] = [
    { id: 'overview',  label: 'Overview',  icon: Building2   },
    { id: 'staff',     label: 'Staff',     icon: Users       },
    { id: 'inventory', label: 'Snapshot',  icon: Package     },
  ]

  return (
    <>
      {/* Header */}
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between shrink-0">
        <div className="min-w-0">
          <p className="font-bold text-[var(--sf-text)] text-sm truncate">{branch.name}</p>
          <p className="text-[10px] font-mono text-gray-400">{branch.code}</p>
        </div>
        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 shrink-0"><X size={16} /></button>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-gray-100 shrink-0">
        {TABS.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              'flex-1 flex items-center justify-center gap-1.5 py-2.5 text-xs font-semibold transition-colors border-b-2',
              tab === t.id
                ? 'border-[var(--sf-orange)] text-[var(--sf-orange)]'
                : 'border-transparent text-gray-400 hover:text-gray-600'
            )}
          >
            <t.icon size={13} />
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div className="flex-1 overflow-y-auto">

        {/* ── Overview tab ── */}
        {tab === 'overview' && (
          <div className="p-5 space-y-4">
            <div className="flex items-center gap-2">
              <span className={cn('text-xs font-bold px-2.5 py-1 rounded-full capitalize', STATUS_BADGE[branch.status])}>{branch.status}</span>
              <span className="text-xs text-gray-400">{branch.registerCount} register{branch.registerCount !== 1 ? 's' : ''}</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <InfoMetric label="Created"  value={formatDate(branch.createdAt)} />
              <InfoMetric label="Registers" value={String(branch.registerCount ?? 0)} />
            </div>
            <div className="space-y-2">
              <InfoRow icon={Users}  label={branch.managerName || 'No manager assigned'} />
              <InfoRow icon={MapPin} label={[branch.address, branch.city].filter(Boolean).join(', ') || 'No address'} />
              <InfoRow icon={Phone}  label={branch.phone || 'No phone'} />
              <InfoRow icon={Mail}   label={branch.email || 'No email'} />
            </div>
            {branch.notes && (
              <div className="bg-amber-50 border border-amber-100 rounded-xl px-4 py-3">
                <p className="text-[10px] text-amber-600 font-bold uppercase tracking-wider mb-1">Notes</p>
                <p className="text-sm text-amber-800">{branch.notes}</p>
              </div>
            )}
          </div>
        )}

        {/* ── Staff tab ── */}
        {tab === 'staff' && (
          <div className="p-5 space-y-3">
            {!isCashier && (
              <div className="relative">
                <button
                  onClick={() => setShowAssign(v => !v)}
                  className="w-full flex items-center justify-between px-4 py-2.5 bg-[var(--sf-orange)]/5 border border-[var(--sf-orange)]/20 rounded-xl text-xs font-semibold text-[var(--sf-orange)] hover:bg-[var(--sf-orange)]/10 transition-colors"
                >
                  <span className="flex items-center gap-2"><UserPlus size={14} /> Assign Staff Member</span>
                  <ChevronDown size={13} className={cn('transition-transform', showAssign && 'rotate-180')} />
                </button>

                {showAssign && (
                  <div className="mt-1 bg-white border border-gray-100 rounded-xl shadow-lg overflow-hidden z-10">
                    <div className="p-2 border-b border-gray-50">
                      <input
                        type="text"
                        placeholder="Search users..."
                        value={assignSearch}
                        onChange={e => setAssignSearch(e.target.value)}
                        autoFocus
                        className="w-full px-3 py-1.5 text-xs bg-gray-50 rounded-lg outline-none focus:ring-1 focus:ring-[var(--sf-orange)]"
                      />
                    </div>
                    <div className="max-h-44 overflow-y-auto">
                      {assignable.length === 0 ? (
                        <p className="text-xs text-gray-400 text-center py-4">No available users</p>
                      ) : (
                        assignable.map(u => (
                          <button
                            key={u.id}
                            onClick={() => handleAssign(u.id)}
                            disabled={assigning}
                            className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-orange-50 transition-colors border-b border-gray-50 last:border-0"
                          >
                            <div className="text-left">
                              <p className="text-xs font-semibold text-[var(--sf-text)]">{u.username}</p>
                              <p className="text-[10px] text-gray-400">{u.email}</p>
                            </div>
                            <span className={cn('text-[9px] font-bold px-1.5 py-0.5 rounded capitalize', ROLE_BADGE[u.role])}>{u.role}</span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {loadingStaff ? (
              <div className="py-8 flex items-center justify-center gap-2 text-gray-400">
                <Loader2 size={16} className="animate-spin" /><span className="text-xs">Loading staff...</span>
              </div>
            ) : staff.length === 0 ? (
              <div className="py-8 flex flex-col items-center justify-center text-gray-300 gap-2">
                <Users size={32} strokeWidth={1.2} />
                <p className="text-xs">No staff assigned to this branch</p>
              </div>
            ) : (
              <div className="space-y-2">
                {staff.map(u => (
                  <div key={u.id} className="flex items-center justify-between bg-gray-50 rounded-xl px-4 py-3 group">
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[var(--sf-blue)] flex items-center justify-center text-white font-bold text-xs shrink-0">
                        {u.username[0].toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--sf-text)] truncate">{u.username}</p>
                        <p className="text-[10px] text-gray-400 truncate">{u.email}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={cn('text-[9px] font-bold px-1.5 py-0.5 rounded capitalize', ROLE_BADGE[u.role])}>{u.role}</span>
                      {!isCashier && (
                        <button
                          onClick={() => handleUnassign(u.id)}
                          disabled={unassigning === u.id}
                          title="Unassign from branch"
                          className="p-1 rounded-lg text-gray-300 hover:text-red-500 hover:bg-red-50 transition-colors opacity-0 group-hover:opacity-100"
                        >
                          {unassigning === u.id ? <Loader2 size={12} className="animate-spin" /> : <UserMinus size={12} />}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ── Inventory snapshot tab ── */}
        {tab === 'inventory' && (
          <div className="p-5 space-y-4">
            {loadingStats ? (
              <div className="py-8 flex items-center justify-center gap-2 text-gray-400">
                <Loader2 size={16} className="animate-spin" /><span className="text-xs">Loading snapshot...</span>
              </div>
            ) : stats ? (
              <>
                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">Inventory</p>
                  <div className="grid grid-cols-2 gap-2">
                    <SnapCard icon={Package}       label="Total SKUs"    value={String(stats.inventory.totalSkus)}                color="text-blue-600"   bg="bg-blue-50" />
                    <SnapCard icon={DollarSign}    label="Stock Value"   value={formatCurrency(stats.inventory.inventoryValue)}   color="text-green-600"  bg="bg-green-50" />
                    <SnapCard icon={AlertTriangle} label="Low Stock"     value={String(stats.inventory.lowStockCount)}            color="text-amber-600"  bg="bg-amber-50" />
                    <SnapCard icon={ShoppingBag}   label="Out of Stock"  value={String(stats.inventory.outOfStockCount)}          color="text-red-500"    bg="bg-red-50" />
                  </div>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-2">Sales</p>
                  <div className="grid grid-cols-2 gap-2">
                    <SnapCard icon={TrendingUp}  label="Today Revenue"  value={formatCurrency(stats.sales.todayRevenue)}  color="text-[var(--sf-orange)]" bg="bg-orange-50" />
                    <SnapCard icon={ShoppingBag} label="Today Orders"   value={String(stats.sales.todayOrders)}           color="text-[var(--sf-orange)]" bg="bg-orange-50" />
                    <SnapCard icon={TrendingUp}  label="Month Revenue"  value={formatCurrency(stats.sales.monthRevenue)}  color="text-purple-600"         bg="bg-purple-50" />
                    <SnapCard icon={ShoppingBag} label="Month Orders"   value={String(stats.sales.monthOrders)}           color="text-purple-600"         bg="bg-purple-50" />
                  </div>
                </div>
              </>
            ) : (
              <div className="py-8 flex flex-col items-center justify-center text-gray-300 gap-2">
                <Package size={32} strokeWidth={1.2} />
                <p className="text-xs">No snapshot available</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer actions */}
      {!isCashier && (
        <div className="px-5 py-4 border-t border-gray-100 shrink-0">
          <button onClick={() => onEdit(branch)} className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-gray-200 text-xs font-semibold text-gray-600 hover:bg-gray-50 transition-colors">
            <Edit2 size={14} /> Edit Branch
          </button>
        </div>
      )}
    </>
  )
}

// ─── Small helpers ────────────────────────────────────────────────────────────

function SnapCard({ icon: Icon, label, value, color, bg }: { icon: React.ElementType; label: string; value: string; color: string; bg: string }) {
  return (
    <div className="bg-gray-50 rounded-xl p-3 flex items-center gap-2.5">
      <div className={cn('w-7 h-7 rounded-lg flex items-center justify-center shrink-0', bg)}>
        <Icon size={13} className={color} />
      </div>
      <div className="min-w-0">
        <p className="text-[9px] text-gray-400 font-bold uppercase tracking-wider truncate">{label}</p>
        <p className="text-xs font-bold text-[var(--sf-text)] truncate">{value}</p>
      </div>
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

function InfoMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-gray-50 rounded-xl p-3">
      <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-1">{label}</p>
      <p className="text-sm font-semibold text-[var(--sf-text)]">{value}</p>
    </div>
  )
}

function InfoRow({ icon: Icon, label }: { icon: React.ElementType; label: string }) {
  return (
    <div className="flex items-center gap-2.5 bg-gray-50 rounded-lg px-3 py-2.5">
      <Icon size={14} className="text-gray-400 shrink-0" />
      <span className="text-xs text-gray-600 truncate">{label}</span>
    </div>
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

const inputCls = (error?: string) =>
  cn('w-full px-3 py-2.5 text-sm rounded-lg border outline-none transition bg-white',
    error
      ? 'border-red-400 focus:ring-2 focus:ring-red-400/20'
      : 'border-gray-200 focus:border-[var(--sf-orange)] focus:ring-2 focus:ring-[var(--sf-orange)]/20'
  )
