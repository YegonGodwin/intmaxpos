import { useState, useMemo, useEffect, useCallback, useRef } from 'react'
import {
  ArrowLeftRight, Plus, Search, CheckCircle2,
  Clock, XCircle, Eye, X, Check, Truck,
  Package, AlertTriangle, Loader2, ChevronDown,
} from 'lucide-react'
import { cn, formatDate } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'
import type { Branch, StockTransfer } from '@/types'
import api from '@/lib/api'

type TransferStatus = 'pending' | 'approved' | 'in-transit' | 'completed' | 'rejected'

const STATUS_CONFIG: Record<TransferStatus, { label: string; badge: string; icon: React.ElementType }> = {
  pending:      { label: 'Pending',    badge: 'bg-amber-50  text-amber-700',  icon: Clock        },
  approved:     { label: 'Approved',   badge: 'bg-blue-50   text-blue-700',   icon: CheckCircle2 },
  'in-transit': { label: 'In Transit', badge: 'bg-purple-50 text-purple-700', icon: Truck        },
  completed:    { label: 'Completed',  badge: 'bg-green-50  text-green-700',  icon: CheckCircle2 },
  rejected:     { label: 'Rejected',   badge: 'bg-red-50    text-red-600',    icon: XCircle      },
}

// A product as returned by the branch-products endpoint
interface BranchProduct {
  id: string
  name: string
  sku: string
  unit: string
  stockQuantity: number
}

interface TransferLineItem {
  productId:   string
  productName: string
  sku:         string
  unit:        string
  available:   number   // stock in source branch
  quantity:    number
}

const EMPTY_LINE: TransferLineItem = {
  productId: '', productName: '', sku: '', unit: '', available: 0, quantity: 1
}

export default function StockTransferPage() {
  const { user, activeBranchId, activeBranchName } = useAuthStore()
  const isAdmin   = user?.role === 'admin'
  const isManager = user?.role === 'manager'
  const canApprove = isAdmin || isManager

  const [transfers, setTransfers]       = useState<StockTransfer[]>([])
  const [loading, setLoading]           = useState(true)
  const [search, setSearch]             = useState('')
  const [statusFilter, setStatusFilter] = useState<TransferStatus | 'all'>('all')
  const [selected, setSelected]         = useState<StockTransfer | null>(null)
  const [showNew, setShowNew]           = useState(false)
  const [submitting, setSubmitting]     = useState(false)
  const [submitError, setSubmitError]   = useState<string | null>(null)
  const [updating, setUpdating]         = useState(false)
  const [branches, setBranches]         = useState<Branch[]>([])

  // New transfer form state
  const [fromBranch, setFromBranch] = useState('')
  const [toBranch,   setToBranch]   = useState('')
  const [notes,      setNotes]      = useState('')
  const [lines,      setLines]      = useState<TransferLineItem[]>([{ ...EMPTY_LINE }])

  const activeBranches = useMemo(() => branches.filter(b => b.status === 'active'), [branches])

  // For non-admins, fromBranch is always their assigned branch
  const fromBranchLocked = !isAdmin && !!activeBranchId

  const fetchTransfers = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/stock-transfers')
      setTransfers(data)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void fetchTransfers()
    api.get('/branches', { params: { status: 'active' } })
      .then(({ data }) => setBranches(data))
      .catch(console.error)
  }, [fetchTransfers])

  const openNew = () => {
    const defaultFrom = fromBranchLocked
      ? (activeBranches.find(b => b.id === activeBranchId)?.name ?? '')
      : (activeBranches[0]?.name ?? '')
    const defaultTo = activeBranches.find(b => b.name !== defaultFrom)?.name ?? ''
    setFromBranch(defaultFrom)
    setToBranch(defaultTo)
    setNotes('')
    setLines([{ ...EMPTY_LINE }])
    setSubmitError(null)
    setShowNew(true)
  }

  const filtered = useMemo(() =>
    transfers.filter(t => {
      const matchSearch = t.transferNumber.toLowerCase().includes(search.toLowerCase()) ||
                          t.fromBranch.toLowerCase().includes(search.toLowerCase()) ||
                          t.toBranch.toLowerCase().includes(search.toLowerCase())
      const matchStatus = statusFilter === 'all' || t.status === statusFilter
      return matchSearch && matchStatus
    }),
    [transfers, search, statusFilter]
  )

  const stats = useMemo(() => ({
    pending:   transfers.filter(t => t.status === 'pending').length,
    inTransit: transfers.filter(t => t.status === 'in-transit').length,
    completed: transfers.filter(t => t.status === 'completed').length,
  }), [transfers])

  const handleStatusUpdate = async (id: string, status: string) => {
    setUpdating(true)
    try {
      const { data } = await api.patch(`/stock-transfers/${id}/status`, { status })
      setSelected(data)
      await fetchTransfers()
    } catch (err: unknown) {
      console.error(err)
    } finally {
      setUpdating(false)
    }
  }

  const handleSubmit = async () => {
    setSubmitError(null)
    const validLines = lines.filter(l => l.productId)
    if (!fromBranch || !toBranch || fromBranch === toBranch || validLines.length === 0) return

    // Client-side quantity guard
    const overQty = validLines.find(l => l.quantity > l.available)
    if (overQty) {
      setSubmitError(`"${overQty.productName}": requested ${overQty.quantity} but only ${overQty.available} available`)
      return
    }

    setSubmitting(true)
    try {
      await api.post('/stock-transfers', {
        fromBranch,
        toBranch,
        notes: notes || undefined,
        items: validLines.map(l => ({
          productName: l.productName,
          sku:         l.sku,
          quantity:    l.quantity,
        })),
      })
      await fetchTransfers()
      setShowNew(false)
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string; errors?: string[] } } }
      const msg = e?.response?.data?.errors?.join('\n') ?? e?.response?.data?.message ?? 'Submission failed'
      setSubmitError(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const updateLine = (i: number, patch: Partial<TransferLineItem>) =>
    setLines(prev => prev.map((l, idx) => idx === i ? { ...l, ...patch } : l))

  const addLine    = () => setLines(prev => [...prev, { ...EMPTY_LINE }])
  const removeLine = (i: number) => setLines(prev => prev.filter((_, idx) => idx !== i))

  // Resolve the branchId for the currently selected fromBranch name
  const fromBranchId = useMemo(
    () => activeBranches.find(b => b.name === fromBranch)?.id ?? null,
    [activeBranches, fromBranch]
  )

  const sameBranch = fromBranch && toBranch && fromBranch === toBranch

  return (
    <>
      <div className="flex h-[calc(100vh-64px)] overflow-hidden">
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-[var(--sf-bg)]">
          <div className="px-6 pt-5 pb-4 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-xl font-bold text-[var(--sf-text)]">Stock Transfer</h1>
                <p className="text-xs text-gray-400 mt-0.5">Manage inventory movement between branches</p>
              </div>
              <button
                onClick={openNew}
                className="flex items-center gap-2 bg-[var(--sf-orange)] hover:bg-[#d95316] text-white font-semibold px-4 py-2.5 rounded-xl shadow-md shadow-orange-200 transition-all text-sm"
              >
                <Plus size={16} /> New Transfer
              </button>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: 'Pending Approval', value: stats.pending,   icon: Clock,        bg: 'bg-amber-50',  color: 'text-amber-600'  },
                { label: 'In Transit',        value: stats.inTransit, icon: Truck,        bg: 'bg-purple-50', color: 'text-purple-600' },
                { label: 'Completed',         value: stats.completed, icon: CheckCircle2, bg: 'bg-green-50',  color: 'text-green-600'  },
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

            {/* Search + filters */}
            <div className="flex gap-3 flex-wrap">
              <div className="relative flex-1 min-w-48">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={16} />
                <input
                  type="text" placeholder="Search by ID or branch…" value={search}
                  onChange={e => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 bg-white rounded-xl border border-gray-200 focus:border-[var(--sf-orange)] focus:ring-2 focus:ring-[var(--sf-orange)]/20 outline-none text-sm transition"
                />
              </div>
              <div className="flex gap-1.5 flex-wrap">
                {(['all', 'pending', 'approved', 'in-transit', 'completed', 'rejected'] as const).map(s => (
                  <button key={s} onClick={() => setStatusFilter(s)}
                    className={cn('px-3 py-2 rounded-xl text-xs font-semibold capitalize transition-all border whitespace-nowrap',
                      statusFilter === s
                        ? 'bg-[var(--sf-blue)] text-white border-[var(--sf-blue)]'
                        : 'bg-white text-gray-500 border-gray-200 hover:border-[var(--sf-blue)] hover:text-[var(--sf-blue)]'
                    )}>
                    {s === 'all' ? 'All' : s.replace('-', ' ')}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="flex-1 overflow-hidden mx-6 mb-6 bg-white rounded-2xl border border-gray-100 flex flex-col">
            {loading ? (
              <div className="flex-1 flex items-center justify-center gap-3 text-gray-400">
                <Loader2 size={24} className="animate-spin" /><span className="text-sm">Loading transfers…</span>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto">
                <table className="w-full text-left">
                  <thead className="sticky top-0 bg-gray-50 border-b border-gray-100 z-10">
                    <tr>
                      {['Transfer ID', 'From', 'To', 'Items', 'Requested By', 'Date', 'Status', ''].map(h => (
                        <th key={h} className="px-5 py-3.5 text-[10px] font-bold text-gray-400 uppercase tracking-widest whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-50">
                    {filtered.map(t => {
                      const s = STATUS_CONFIG[t.status as TransferStatus] ?? STATUS_CONFIG.pending
                      const StatusIcon = s.icon
                      const isSelected = selected?.id === t.id
                      return (
                        <tr key={t.id} onClick={() => setSelected(isSelected ? null : t)}
                          className={cn('group cursor-pointer transition-colors', isSelected ? 'bg-[var(--sf-orange)]/5' : 'hover:bg-gray-50/80')}>
                          <td className="px-5 py-4">
                            <span className={cn('font-bold text-sm transition-colors', isSelected ? 'text-[var(--sf-orange)]' : 'text-[var(--sf-blue)] group-hover:text-[var(--sf-orange)]')}>
                              {t.transferNumber}
                            </span>
                          </td>
                          <td className="px-5 py-4 text-sm text-gray-600">{t.fromBranch}</td>
                          <td className="px-5 py-4 text-sm text-gray-600">{t.toBranch}</td>
                          <td className="px-5 py-4 text-sm text-gray-500">{(t.StockTransferItems ?? []).length} item{(t.StockTransferItems ?? []).length !== 1 ? 's' : ''}</td>
                          <td className="px-5 py-4 text-sm text-gray-600">{t.Requester?.username ?? '—'}</td>
                          <td className="px-5 py-4 text-xs text-gray-400 whitespace-nowrap">{formatDate(t.createdAt)}</td>
                          <td className="px-5 py-4">
                            <span className={cn('inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider', s.badge)}>
                              <StatusIcon size={11} />{s.label}
                            </span>
                          </td>
                          <td className="px-5 py-4">
                            <Eye size={15} className={cn('transition-colors', isSelected ? 'text-[var(--sf-orange)]' : 'text-gray-300 group-hover:text-gray-400')} />
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
                {filtered.length === 0 && (
                  <div className="py-16 flex flex-col items-center justify-center text-gray-300 gap-3">
                    <ArrowLeftRight size={40} strokeWidth={1.2} /><p className="text-sm">No transfers found</p>
                  </div>
                )}
              </div>
            )}
            <div className="px-5 py-3 border-t border-gray-100 text-xs text-gray-400 font-medium">
              {filtered.length} of {transfers.length} transfers
            </div>
          </div>
        </div>

        {/* Detail panel */}
        <aside className={cn('shrink-0 bg-white border-l border-gray-100 flex flex-col transition-all duration-300 overflow-hidden', selected ? 'w-[360px]' : 'w-0')}>
          {selected && (
            <TransferDetail
              transfer={selected}
              canApprove={canApprove}
              onClose={() => setSelected(null)}
              onStatusUpdate={handleStatusUpdate}
              updating={updating}
            />
          )}
        </aside>
      </div>

      {/* New Transfer modal */}
      {showNew && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={e => { if (e.target === e.currentTarget) setShowNew(false) }}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 shrink-0">
              <h2 className="font-bold text-[var(--sf-text)]">New Stock Transfer</h2>
              <button onClick={() => setShowNew(false)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400"><X size={18} /></button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Branch selectors */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">From Branch</label>
                  {fromBranchLocked ? (
                    <div className="flex items-center gap-2 px-3 py-2.5 bg-orange-50 border border-orange-100 rounded-lg">
                      <span className="w-1.5 h-1.5 bg-[var(--sf-orange)] rounded-full" />
                      <span className="text-sm font-semibold text-[var(--sf-orange)]">{activeBranchName}</span>
                    </div>
                  ) : (
                    <select value={fromBranch} onChange={e => { setFromBranch(e.target.value); setLines([{ ...EMPTY_LINE }]) }} className={selectCls}>
                      {activeBranches.map(b => <option key={b.id} value={b.name}>{b.name}</option>)}
                    </select>
                  )}
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">To Branch</label>
                  <select value={toBranch} onChange={e => setToBranch(e.target.value)} className={selectCls}>
                    <option value="">— Select destination —</option>
                    {activeBranches.filter(b => b.name !== fromBranch).map(b => (
                      <option key={b.id} value={b.name}>{b.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {sameBranch && (
                <p className="text-xs text-red-500 flex items-center gap-1.5 bg-red-50 px-3 py-2 rounded-lg border border-red-100">
                  <AlertTriangle size={13} /> Source and destination cannot be the same branch.
                </p>
              )}

              {/* Items */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Items to Transfer</label>
                  <button onClick={addLine} disabled={!fromBranchId} className="text-xs text-[var(--sf-orange)] font-semibold flex items-center gap-1 hover:underline disabled:opacity-40 disabled:cursor-not-allowed">
                    <Plus size={12} /> Add Item
                  </button>
                </div>

                {!fromBranchId ? (
                  <p className="text-xs text-gray-400 bg-gray-50 rounded-lg px-4 py-3 text-center">Select a source branch to pick products</p>
                ) : (
                  <div className="space-y-2">
                    {lines.map((line, i) => (
                      <ProductLineRow
                        key={i}
                        line={line}
                        fromBranchId={fromBranchId}
                        onUpdate={patch => updateLine(i, patch)}
                        onRemove={lines.length > 1 ? () => removeLine(i) : undefined}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Notes */}
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Notes (optional)</label>
                <textarea rows={2} placeholder="Reason for transfer…" value={notes}
                  onChange={e => setNotes(e.target.value)}
                  className={cn(inputCls, 'resize-none')} />
              </div>

              {submitError && (
                <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-3">
                  <p className="text-xs font-bold text-red-600 mb-1 flex items-center gap-1.5"><AlertTriangle size={13} /> Transfer Error</p>
                  <p className="text-xs text-red-500 whitespace-pre-line">{submitError}</p>
                </div>
              )}
            </div>

            <div className="px-6 pb-6 pt-4 border-t border-gray-100 flex gap-3 shrink-0">
              <button onClick={() => setShowNew(false)} className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">Cancel</button>
              <button
                onClick={handleSubmit}
                disabled={!fromBranch || !toBranch || !!sameBranch || lines.filter(l => l.productId).length === 0 || submitting}
                className="flex-1 py-3 rounded-xl bg-[var(--sf-orange)] hover:bg-[#d95316] text-white text-sm font-bold transition-colors flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {submitting ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
                Submit Transfer
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

// ─── Product line row with live product picker ────────────────────────────────

interface ProductLineRowProps {
  line:          TransferLineItem
  fromBranchId:  string
  onUpdate:      (patch: Partial<TransferLineItem>) => void
  onRemove?:     () => void
}

function ProductLineRow({ line, fromBranchId, onUpdate, onRemove }: ProductLineRowProps) {
  const [query,    setQuery]    = useState(line.productName)
  const [results,  setResults]  = useState<BranchProduct[]>([])
  const [open,     setOpen]     = useState(false)
  const [fetching, setFetching] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const wrapRef     = useRef<HTMLDivElement>(null)

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const search = useCallback((q: string) => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(async () => {
      if (!q.trim()) { setResults([]); return }
      setFetching(true)
      try {
        const { data } = await api.get('/stock-transfers/branch-products', {
          params: { branchId: fromBranchId, search: q }
        })
        setResults(data)
        setOpen(true)
      } catch {
        setResults([])
      } finally {
        setFetching(false)
      }
    }, 280)
  }, [fromBranchId])

  const handleQueryChange = (val: string) => {
    setQuery(val)
    if (!val) {
      onUpdate({ productId: '', productName: '', sku: '', unit: '', available: 0 })
      setOpen(false)
    } else {
      search(val)
    }
  }

  const selectProduct = (p: BranchProduct) => {
    setQuery(p.name)
    setOpen(false)
    setResults([])
    onUpdate({ productId: p.id, productName: p.name, sku: p.sku, unit: p.unit, available: p.stockQuantity, quantity: 1 })
  }

  const overQty = line.productId && line.quantity > line.available

  return (
    <div className="bg-gray-50 rounded-xl p-3 space-y-2">
      <div className="flex items-start gap-2">
        {/* Product search */}
        <div className="flex-1 relative" ref={wrapRef}>
          <div className="relative">
            <input
              type="text"
              placeholder="Search product by name or SKU…"
              value={query}
              onChange={e => handleQueryChange(e.target.value)}
              onFocus={() => { if (results.length > 0) setOpen(true) }}
              className={cn(inputCls, 'pr-8')}
            />
            {fetching
              ? <Loader2 size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 animate-spin" />
              : <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
            }
          </div>

          {open && results.length > 0 && (
            <div className="absolute top-full left-0 right-0 mt-1 z-20 bg-white border border-gray-100 rounded-xl shadow-xl overflow-hidden">
              <div className="max-h-48 overflow-y-auto divide-y divide-gray-50">
                {results.map(p => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => selectProduct(p)}
                    className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-orange-50 transition-colors text-left"
                  >
                    <div>
                      <p className="text-xs font-semibold text-[var(--sf-text)]">{p.name}</p>
                      <p className="text-[10px] font-mono text-gray-400">{p.sku}</p>
                    </div>
                    <span className={cn(
                      'text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ml-2',
                      p.stockQuantity <= 5 ? 'bg-amber-50 text-amber-600' : 'bg-green-50 text-green-600'
                    )}>
                      {p.stockQuantity} {p.unit}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Quantity */}
        <div className="w-24 shrink-0">
          <input
            type="number"
            min={1}
            max={line.available || undefined}
            value={line.quantity}
            onChange={e => onUpdate({ quantity: Math.max(1, Number(e.target.value)) })}
            disabled={!line.productId}
            className={cn(inputCls, 'text-center', overQty && 'border-red-400 focus:ring-red-400/20')}
          />
        </div>

        {onRemove && (
          <button type="button" onClick={onRemove} className="p-2 text-gray-400 hover:text-red-500 transition-colors mt-0.5 shrink-0">
            <X size={15} />
          </button>
        )}
      </div>

      {/* Stock availability indicator */}
      {line.productId && (
        <div className={cn(
          'flex items-center gap-1.5 text-[10px] font-semibold px-2 py-1 rounded-lg',
          overQty ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-600'
        )}>
          {overQty
            ? <><AlertTriangle size={11} /> Exceeds available stock ({line.available} {line.unit} in source branch)</>
            : <><CheckCircle2 size={11} /> {line.available} {line.unit} available in source branch</>
          }
        </div>
      )}
    </div>
  )
}

// ─── Transfer detail panel ────────────────────────────────────────────────────

function TransferDetail({ transfer: t, canApprove, onClose, onStatusUpdate, updating }: {
  transfer:       StockTransfer
  canApprove:     boolean
  onClose:        () => void
  onStatusUpdate: (id: string, status: string) => void
  updating:       boolean
}) {
  const s = STATUS_CONFIG[t.status as TransferStatus] ?? STATUS_CONFIG.pending
  const StatusIcon  = s.icon
  const totalItems  = (t.StockTransferItems ?? []).reduce((sum, i) => sum + i.quantity, 0)

  return (
    <>
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between shrink-0">
        <div>
          <p className="font-bold text-[var(--sf-text)]">{t.transferNumber}</p>
          <p className="text-xs text-gray-400 mt-0.5">{formatDate(t.createdAt)}</p>
        </div>
        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 transition-colors"><X size={18} /></button>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        <span className={cn('inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider', s.badge)}>
          <StatusIcon size={13} />{s.label}
        </span>

        {/* Route */}
        <div className="bg-gray-50 rounded-xl p-4 flex items-center gap-3">
          <div className="flex-1 min-w-0">
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-0.5">From</p>
            <p className="text-sm font-semibold text-[var(--sf-text)] truncate">{t.fromBranch}</p>
          </div>
          <ArrowLeftRight size={16} className="text-[var(--sf-orange)] shrink-0" />
          <div className="flex-1 min-w-0 text-right">
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-0.5">To</p>
            <p className="text-sm font-semibold text-[var(--sf-text)] truncate">{t.toBranch}</p>
          </div>
        </div>

        {/* Meta */}
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-gray-50 rounded-xl p-3">
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-1">Requested By</p>
            <p className="text-sm font-semibold text-[var(--sf-text)]">{t.Requester?.username ?? '—'}</p>
          </div>
          <div className="bg-gray-50 rounded-xl p-3">
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-1">Total Units</p>
            <p className="text-sm font-semibold text-[var(--sf-text)]">{totalItems} units</p>
          </div>
        </div>

        {/* Items */}
        <div>
          <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-3">Items</p>
          <div className="space-y-2">
            {(t.StockTransferItems ?? []).map((item, i) => (
              <div key={i} className="flex items-center gap-3 bg-gray-50 rounded-xl px-4 py-3">
                <div className="w-8 h-8 rounded-lg bg-[var(--sf-blue)]/10 flex items-center justify-center shrink-0">
                  <Package size={14} className="text-[var(--sf-blue)]" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-[var(--sf-text)] truncate">{item.productName}</p>
                  <p className="text-[10px] text-gray-400 font-mono">{item.sku}</p>
                </div>
                <span className="text-sm font-bold text-[var(--sf-orange)] shrink-0">×{item.quantity}</span>
              </div>
            ))}
          </div>
        </div>

        {t.notes && (
          <div className="bg-amber-50 border border-amber-100 rounded-xl px-4 py-3">
            <p className="text-[10px] text-amber-600 font-bold uppercase tracking-wider mb-1">Notes</p>
            <p className="text-sm text-amber-800">{t.notes}</p>
          </div>
        )}
      </div>

      {/* Action buttons — only shown to roles that can act on the current status */}
      {t.status === 'pending' && canApprove && (
        <div className="px-5 py-4 border-t border-gray-100 grid grid-cols-2 gap-2 shrink-0">
          <button onClick={() => onStatusUpdate(t.id, 'rejected')} disabled={updating}
            className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50 transition-colors disabled:opacity-50">
            {updating ? <Loader2 size={13} className="animate-spin" /> : <XCircle size={14} />} Reject
          </button>
          <button onClick={() => onStatusUpdate(t.id, 'approved')} disabled={updating}
            className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[var(--sf-blue)] hover:bg-[#1a1e4a] text-white text-xs font-semibold transition-colors disabled:opacity-50">
            {updating ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={14} />} Approve
          </button>
        </div>
      )}
      {t.status === 'approved' && canApprove && (
        <div className="px-5 py-4 border-t border-gray-100 shrink-0">
          <button onClick={() => onStatusUpdate(t.id, 'in-transit')} disabled={updating}
            className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold transition-colors disabled:opacity-50">
            {updating ? <Loader2 size={13} className="animate-spin" /> : <Truck size={14} />} Mark In Transit
          </button>
        </div>
      )}
      {t.status === 'in-transit' && canApprove && (
        <div className="px-5 py-4 border-t border-gray-100 shrink-0">
          <button onClick={() => onStatusUpdate(t.id, 'completed')} disabled={updating}
            className="w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-semibold transition-colors disabled:opacity-50">
            {updating ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={14} />} Mark Completed
          </button>
        </div>
      )}
    </>
  )
}

// ─── Shared styles ────────────────────────────────────────────────────────────

const inputCls  = 'w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:border-[var(--sf-orange)] focus:ring-2 focus:ring-[var(--sf-orange)]/20 outline-none transition bg-white'
const selectCls = 'w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:border-[var(--sf-orange)] outline-none transition bg-white'
