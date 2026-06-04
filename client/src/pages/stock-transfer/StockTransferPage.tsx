import { useState, useMemo, useEffect, useCallback, useRef } from 'react'
import {
  ArrowLeftRight, Plus, Search, CheckCircle2, Clock, XCircle, X, Check,
  Truck, Package, AlertTriangle, Loader2, ChevronDown, Ban, ArrowRight,
  User as UserIcon, CalendarDays, FileText, Info,
} from 'lucide-react'
import { cn, formatDate } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'
import type { Branch, StockTransfer } from '@/types'
import api from '@/lib/api'

// ─── Types ────────────────────────────────────────────────────────────────────

type TransferStatus = 'pending' | 'approved' | 'in-transit' | 'completed' | 'rejected' | 'cancelled'

interface BranchProduct {
  id: string; name: string; sku: string; unit: string; stockQuantity: number
}
interface TransferLineItem {
  productId: string; productName: string; sku: string; unit: string; available: number; quantity: number
}
const EMPTY_LINE: TransferLineItem = { productId: '', productName: '', sku: '', unit: '', available: 0, quantity: 1 }

// ─── Status config ────────────────────────────────────────────────────────────

const STATUS_CONFIG: Record<TransferStatus, { label: string; badge: string; dot: string; icon: React.ElementType }> = {
  pending:    { label: 'Pending',     badge: 'bg-amber-50  text-amber-700  border-amber-200',  dot: 'bg-amber-400',  icon: Clock        },
  approved:   { label: 'Approved',    badge: 'bg-blue-50   text-blue-700   border-blue-200',   dot: 'bg-blue-500',   icon: CheckCircle2 },
  'in-transit':{ label: 'In Transit', badge: 'bg-purple-50 text-purple-700 border-purple-200', dot: 'bg-purple-500', icon: Truck        },
  completed:  { label: 'Completed',   badge: 'bg-green-50  text-green-700  border-green-200',  dot: 'bg-green-500',  icon: CheckCircle2 },
  rejected:   { label: 'Rejected',    badge: 'bg-red-50    text-red-600    border-red-200',    dot: 'bg-red-500',    icon: XCircle      },
  cancelled:  { label: 'Cancelled',   badge: 'bg-gray-50   text-gray-500   border-gray-200',   dot: 'bg-gray-400',   icon: Ban          },
}

// ─── Workflow pipeline steps ──────────────────────────────────────────────────

const PIPELINE: { status: TransferStatus; label: string }[] = [
  { status: 'pending',    label: 'Requested'  },
  { status: 'approved',   label: 'Approved'   },
  { status: 'in-transit', label: 'Dispatched' },
  { status: 'completed',  label: 'Received'   },
]

// ─── Shared input styles ──────────────────────────────────────────────────────

export const inputCls  = 'w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:border-[var(--sf-orange)] focus:ring-2 focus:ring-[var(--sf-orange)]/20 outline-none transition bg-white'
export const selectCls = 'w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:border-[var(--sf-orange)] outline-none transition bg-white'


// ─── Main page component ──────────────────────────────────────────────────────

export default function StockTransferPage() {
  const { user, activeBranchName } = useAuthStore()
  const isAdmin   = user?.role === 'admin'
  const isManager = user?.role === 'manager'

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

  // New transfer form
  const [transferType, setTransferType] = useState<'request' | 'send' | 'admin'>(isAdmin ? 'admin' : 'request')
  const [fromBranch, setFromBranch]     = useState('')
  const [toBranch, setToBranch]         = useState('')
  const [notes, setNotes]               = useState('')
  const [lines, setLines]               = useState<TransferLineItem[]>([{ ...EMPTY_LINE }])

  const activeBranches = useMemo(() => branches.filter(b => b.status === 'active'), [branches])

  const fetchTransfers = useCallback(async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/stock-transfers')
      setTransfers(data)
    } catch (err) { console.error(err) }
    finally { setLoading(false) }
  }, [])

  useEffect(() => {
    void fetchTransfers()
    api.get('/branches', { params: { status: 'active' } })
      .then(({ data }) => setBranches(data))
      .catch(console.error)
  }, [fetchTransfers])

  const openNew = () => {
    let mode: 'request' | 'send' | 'admin' = isAdmin ? 'admin' : 'request'
    setTransferType(mode)
    setNotes(''); setLines([{ ...EMPTY_LINE }]); setSubmitError(null)
    if (mode === 'request') {
      setToBranch(activeBranchName ?? '')
      setFromBranch(activeBranches.find(b => b.name !== activeBranchName)?.name ?? '')
    } else if ((mode as string) === 'send') {
      setFromBranch(activeBranchName ?? '')
      setToBranch(activeBranches.find(b => b.name !== activeBranchName)?.name ?? '')
    } else {
      setFromBranch(activeBranches[0]?.name ?? '')
      setToBranch(activeBranches[1]?.name ?? '')
    }
    setShowNew(true)
  }

  useEffect(() => {
    if (!showNew) return
    if (transferType === 'request') {
      setToBranch(activeBranchName ?? '')
      setFromBranch(prev => prev === activeBranchName ? (activeBranches.find(b => b.name !== activeBranchName)?.name ?? '') : prev)
    } else if (transferType === 'send') {
      setFromBranch(activeBranchName ?? '')
      setToBranch(prev => prev === activeBranchName ? (activeBranches.find(b => b.name !== activeBranchName)?.name ?? '') : prev)
    }
  }, [transferType, activeBranchName, activeBranches, showNew])

  const filtered = useMemo(() =>
    transfers.filter(t => {
      const q = search.toLowerCase()
      const matchSearch = t.transferNumber.toLowerCase().includes(q) ||
        t.fromBranch?.toLowerCase().includes(q) || t.toBranch.toLowerCase().includes(q)
      return matchSearch && (statusFilter === 'all' || t.status === statusFilter)
    }), [transfers, search, statusFilter])

  const stats = useMemo(() => ({
    pending:   transfers.filter(t => t.status === 'pending').length,
    inTransit: transfers.filter(t => t.status === 'in-transit').length,
    completed: transfers.filter(t => t.status === 'completed').length,
    rejected:  transfers.filter(t => t.status === 'rejected' || t.status === 'cancelled').length,
  }), [transfers])

  const handleStatusUpdate = async (id: string, status: string, payload?: Record<string, string>) => {
    setUpdating(true)
    try {
      const { data } = await api.patch(`/stock-transfers/${id}/status`, { status, ...payload })
      setSelected(data)
      await fetchTransfers()
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string; errors?: string[] } } }
      const msg = e?.response?.data?.errors?.join('\n') ?? e?.response?.data?.message ?? 'Update failed'
      alert(msg)
    } finally {
      setUpdating(false)
    }
  }

  const fromBranchId = useMemo(
    () => activeBranches.find(b => b.name === fromBranch)?.id ?? null,
    [activeBranches, fromBranch]
  )
  const sameBranch = fromBranch && toBranch && fromBranch === toBranch

  const handleSubmit = async () => {
    setSubmitError(null)
    const validLines = lines.filter(l => l.productId)
    const isRequest = transferType === 'request' && !isAdmin
    if ((!fromBranch && !isRequest) || !toBranch || sameBranch || validLines.length === 0) return
    const overQty = validLines.find(l => l.available !== Infinity && l.quantity > (l.available ?? 0))
    if (overQty) {
      setSubmitError(`"${overQty.productName}": requested ${overQty.quantity} but only ${overQty.available ?? 0} available`)
      return
    }
    setSubmitting(true)
    try {
      await api.post('/stock-transfers', {
        fromBranch: fromBranch || null, toBranch,
        notes: notes || undefined,
        items: validLines.map(l => ({ productName: l.productName, sku: l.sku, quantity: l.quantity })),
      })
      await fetchTransfers()
      setShowNew(false)
    } catch (err: unknown) {
      const e = err as { response?: { data?: { message?: string; errors?: string[] } } }
      setSubmitError(e?.response?.data?.errors?.join('\n') ?? e?.response?.data?.message ?? 'Submission failed')
    } finally {
      setSubmitting(false)
    }
  }

  const updateLine = (i: number, patch: Partial<TransferLineItem>) =>
    setLines(prev => prev.map((l, idx) => idx === i ? { ...l, ...patch } : l))
  const addLine    = () => setLines(prev => [...prev, { ...EMPTY_LINE }])
  const removeLine = (i: number) => setLines(prev => prev.filter((_, idx) => idx !== i))

  return (
    <>
      <div className="flex h-[calc(100vh-64px)] overflow-hidden">
        {/* ── Left: list ── */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-[var(--sf-bg)]">

          {/* Header */}
          <div className="px-6 pt-5 pb-4 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-xl font-bold text-[var(--sf-text)]">Stock Transfers</h1>
                <p className="text-xs text-gray-400 mt-0.5">Manage inventory movement between branches</p>
              </div>
              <button onClick={openNew}
                className="flex items-center gap-2 bg-[var(--sf-orange)] hover:bg-[#d95316] text-white font-semibold px-4 py-2.5 rounded-xl shadow-md shadow-orange-200 transition-all text-sm">
                <Plus size={16} /> New Transfer
              </button>
            </div>

            {/* Stats bar */}
            <div className="grid grid-cols-4 gap-3">
              {[
                { label: 'Pending',    value: stats.pending,   icon: Clock,        bg: 'bg-amber-50',  color: 'text-amber-500',  filter: 'pending'    },
                { label: 'In Transit', value: stats.inTransit, icon: Truck,        bg: 'bg-purple-50', color: 'text-purple-500', filter: 'in-transit' },
                { label: 'Completed',  value: stats.completed, icon: CheckCircle2, bg: 'bg-green-50',  color: 'text-green-500',  filter: 'completed'  },
                { label: 'Rejected',   value: stats.rejected,  icon: XCircle,      bg: 'bg-red-50',    color: 'text-red-400',    filter: 'rejected'   },
              ].map(s => (
                <button key={s.label} onClick={() => setStatusFilter(prev => prev === s.filter ? 'all' : s.filter as TransferStatus)}
                  className={cn('bg-white rounded-xl px-4 py-3 flex items-center gap-3 border transition-all text-left',
                    statusFilter === s.filter ? 'border-[var(--sf-orange)] shadow-sm' : 'border-gray-100 hover:border-gray-200')}>
                  <div className={cn('w-9 h-9 rounded-lg flex items-center justify-center shrink-0', s.bg)}>
                    <s.icon size={17} className={s.color} />
                  </div>
                  <div>
                    <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider">{s.label}</p>
                    <p className="text-xl font-black text-[var(--sf-text)]">{s.value}</p>
                  </div>
                </button>
              ))}
            </div>

            {/* Search + filters */}
            <div className="flex gap-3 flex-wrap">
              <div className="relative flex-1 min-w-48">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={15} />
                <input type="text" placeholder="Search by ID, branch…" value={search}
                  onChange={e => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 bg-white rounded-xl border border-gray-200 focus:border-[var(--sf-orange)] focus:ring-2 focus:ring-[var(--sf-orange)]/20 outline-none text-sm transition" />
              </div>
              <div className="flex gap-1.5 flex-wrap">
                {(['all', 'pending', 'approved', 'in-transit', 'completed', 'rejected', 'cancelled'] as const).map(s => (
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
                <Loader2 size={22} className="animate-spin" /><span className="text-sm">Loading…</span>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto">
                <table className="w-full text-left">
                  <thead className="sticky top-0 bg-gray-50 border-b border-gray-100 z-10">
                    <tr>
                      {['Transfer', 'Route', 'Items', 'Requested By', 'Date', 'Status', ''].map(h => (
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
                          className={cn('group cursor-pointer transition-colors', isSelected ? 'bg-orange-50/60' : 'hover:bg-gray-50/80')}>
                          <td className="px-5 py-3.5">
                            <span className={cn('font-bold text-sm', isSelected ? 'text-[var(--sf-orange)]' : 'text-[var(--sf-blue)] group-hover:text-[var(--sf-orange)] transition-colors')}>
                              {t.transferNumber}
                            </span>
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center gap-1.5 text-sm text-gray-600">
                              <span className="font-medium truncate max-w-[90px]">{t.fromBranch || <span className="italic text-gray-300 text-xs">Unassigned</span>}</span>
                              <ArrowRight size={12} className="text-gray-300 shrink-0" />
                              <span className="font-medium truncate max-w-[90px]">{t.toBranch}</span>
                            </div>
                          </td>
                          <td className="px-5 py-3.5 text-sm text-gray-500">
                            {(t.StockTransferItems ?? []).length} item{(t.StockTransferItems ?? []).length !== 1 ? 's' : ''}
                          </td>
                          <td className="px-5 py-3.5 text-sm text-gray-600">{t.Requester?.username ?? '—'}</td>
                          <td className="px-5 py-3.5 text-xs text-gray-400 whitespace-nowrap">{formatDate(t.createdAt)}</td>
                          <td className="px-5 py-3.5">
                            <span className={cn('inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider border', s.badge)}>
                              <StatusIcon size={10} />{s.label}
                            </span>
                          </td>
                          <td className="px-5 py-3.5">
                            <div className={cn('w-5 h-5 rounded-full border-2 transition-all flex items-center justify-center shrink-0',
                              isSelected ? 'border-[var(--sf-orange)] bg-[var(--sf-orange)]' : 'border-gray-200 group-hover:border-gray-300')}>
                              {isSelected && <Check size={11} className="text-white" />}
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
                {filtered.length === 0 && (
                  <div className="py-16 flex flex-col items-center justify-center text-gray-300 gap-3">
                    <ArrowLeftRight size={40} strokeWidth={1.2} />
                    <p className="text-sm">No transfers found</p>
                  </div>
                )}
              </div>
            )}
            <div className="px-5 py-3 border-t border-gray-100 text-xs text-gray-400 font-medium">
              {filtered.length} of {transfers.length} transfers
            </div>
          </div>
        </div>

        {/* ── Right: detail panel ── */}
        <aside className={cn('shrink-0 bg-white border-l border-gray-100 flex flex-col transition-all duration-300 overflow-hidden', selected ? 'w-[380px]' : 'w-0')}>
          {selected && (
            <TransferDetail
              transfer={selected}
              isAdmin={isAdmin}
              isManager={isManager}
              activeBranchName={activeBranchName}
              activeBranches={activeBranches}
              currentUserId={user?.id ?? ''}
              onClose={() => setSelected(null)}
              onStatusUpdate={handleStatusUpdate}
              updating={updating}
            />
          )}
        </aside>
      </div>

      {/* New Transfer modal */}
      {showNew && (
        <NewTransferModal
          isAdmin={isAdmin}
          activeBranchName={activeBranchName}
          activeBranches={activeBranches}
          transferType={transferType}
          setTransferType={setTransferType}
          fromBranch={fromBranch}
          setFromBranch={(v) => { setFromBranch(v); setLines([{ ...EMPTY_LINE }]) }}
          toBranch={toBranch}
          setToBranch={setToBranch}
          notes={notes}
          setNotes={setNotes}
          lines={lines}
          fromBranchId={fromBranchId}
          sameBranch={!!sameBranch}
          submitError={submitError}
          submitting={submitting}
          updateLine={updateLine}
          addLine={addLine}
          removeLine={removeLine}
          onClose={() => setShowNew(false)}
          onSubmit={handleSubmit}
        />
      )}
    </>
  )
}


// ─── New Transfer Modal ───────────────────────────────────────────────────────

function NewTransferModal({
  isAdmin, activeBranchName, activeBranches,
  transferType, setTransferType, fromBranch, setFromBranch, toBranch, setToBranch,
  notes, setNotes, lines, fromBranchId, sameBranch,
  submitError, submitting, updateLine, addLine, removeLine, onClose, onSubmit
}: {
  isAdmin: boolean; activeBranchName: string | null; activeBranches: Branch[]
  transferType: 'request' | 'send' | 'admin'; setTransferType: (v: 'request' | 'send' | 'admin') => void
  fromBranch: string; setFromBranch: (v: string) => void
  toBranch: string; setToBranch: (v: string) => void
  notes: string; setNotes: (v: string) => void
  lines: TransferLineItem[]; fromBranchId: string | null; sameBranch: boolean
  submitError: string | null; submitting: boolean
  updateLine: (i: number, p: Partial<TransferLineItem>) => void
  addLine: () => void; removeLine: (i: number) => void
  onClose: () => void; onSubmit: () => void
}) {
  const isRequest = transferType === 'request' && !isAdmin
  const canAddItems = !!fromBranchId || isRequest
  const validLines = lines.filter(l => l.productId)
  const canSubmit = (fromBranch || isRequest) && toBranch && !sameBranch && validLines.length > 0 && !submitting

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]">

        {/* Modal header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 shrink-0">
          <div>
            <h2 className="font-bold text-[var(--sf-text)]">New Stock Transfer</h2>
            <p className="text-xs text-gray-400 mt-0.5">Fill in the details to initiate a stock transfer request</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 transition-colors"><X size={18} /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">

          {/* Mode selector for non-admins */}
          {!isAdmin && (
            <div>
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Transfer Type</p>
              <div className="flex bg-gray-100 p-1 rounded-xl gap-1">
                <ModeButton active={transferType === 'request'} onClick={() => setTransferType('request')}
                  label="Request Stock" sub="Ask another branch to send stock to you" />
                <ModeButton active={transferType === 'send'} onClick={() => setTransferType('send')}
                  label="Send Stock" sub="Dispatch stock from your branch to another" />
              </div>
            </div>
          )}

          {/* Branch route */}
          <div>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Transfer Route</p>
            <div className="flex items-center gap-3">
              {/* From */}
              <div className="flex-1 space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">From Branch</label>
                {isRequest ? (
                  <div className="px-3 py-2.5 bg-gray-50 border border-dashed border-gray-200 rounded-lg text-xs text-gray-400 italic">
                    Assigned by admin on approval
                  </div>
                ) : transferType === 'send' && !isAdmin ? (
                  <LockedBranchPill name={activeBranchName ?? ''} />
                ) : (
                  <select value={fromBranch} onChange={e => setFromBranch(e.target.value)} className={selectCls}>
                    <option value="">— Select source —</option>
                    {activeBranches.map(b => <option key={b.id} value={b.name}>{b.name}</option>)}
                  </select>
                )}
              </div>

              <div className="shrink-0 mt-4">
                <ArrowRight size={18} className="text-gray-300" />
              </div>

              {/* To */}
              <div className="flex-1 space-y-1">
                <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">To Branch</label>
                {isRequest ? (
                  <LockedBranchPill name={activeBranchName ?? ''} />
                ) : (
                  <select value={toBranch} onChange={e => setToBranch(e.target.value)} className={selectCls}>
                    <option value="">— Select destination —</option>
                    {activeBranches.filter(b => b.name !== fromBranch).map(b => <option key={b.id} value={b.name}>{b.name}</option>)}
                  </select>
                )}
              </div>
            </div>
            {sameBranch && (
              <p className="mt-2 text-xs text-red-500 flex items-center gap-1.5 bg-red-50 px-3 py-2 rounded-lg border border-red-100">
                <AlertTriangle size={12} /> Source and destination cannot be the same branch.
              </p>
            )}
          </div>

          {/* Items */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Items to Transfer</p>
              <button onClick={addLine} disabled={!canAddItems}
                className="text-xs text-[var(--sf-orange)] font-semibold flex items-center gap-1 hover:underline disabled:opacity-30 disabled:cursor-not-allowed">
                <Plus size={11} /> Add Row
              </button>
            </div>

            {!canAddItems ? (
              <div className="flex items-center gap-2 text-xs text-gray-400 bg-gray-50 rounded-xl px-4 py-3.5 border border-dashed border-gray-200">
                <Info size={14} className="shrink-0 text-gray-300" />
                Select a source branch above to choose products
              </div>
            ) : (
              <div className="space-y-2">
                {lines.map((line, i) => (
                  <ProductLineRow key={i} line={line} fromBranchId={fromBranchId}
                    onUpdate={p => updateLine(i, p)}
                    onRemove={lines.length > 1 ? () => removeLine(i) : undefined} />
                ))}
              </div>
            )}
          </div>

          {/* Notes */}
          <div>
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider block mb-1.5">Notes (optional)</label>
            <textarea rows={2} placeholder="Reason or additional context…" value={notes}
              onChange={e => setNotes(e.target.value)} className={cn(inputCls, 'resize-none')} />
          </div>

          {submitError && (
            <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-3">
              <p className="text-xs font-bold text-red-600 mb-1 flex items-center gap-1.5"><AlertTriangle size={12} /> Error</p>
              <p className="text-xs text-red-500 whitespace-pre-line">{submitError}</p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 pb-6 pt-4 border-t border-gray-100 flex gap-3 shrink-0">
          <button onClick={onClose} className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">
            Cancel
          </button>
          <button onClick={onSubmit} disabled={!canSubmit}
            className="flex-1 py-3 rounded-xl bg-[var(--sf-orange)] hover:bg-[#d95316] text-white text-sm font-bold transition-colors flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed">
            {submitting ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
            Submit Transfer
          </button>
        </div>
      </div>
    </div>
  )
}

function ModeButton({ active, onClick, label, sub }: { active: boolean; onClick: () => void; label: string; sub: string }) {
  return (
    <button onClick={onClick} className={cn('flex-1 px-3 py-2.5 rounded-lg text-left transition-all',
      active ? 'bg-white shadow text-[var(--sf-orange)]' : 'text-gray-500 hover:text-gray-700')}>
      <p className="text-xs font-bold">{label}</p>
      <p className="text-[10px] text-gray-400 mt-0.5 leading-tight">{sub}</p>
    </button>
  )
}

function LockedBranchPill({ name }: { name: string }) {
  return (
    <div className="flex items-center gap-2 px-3 py-2.5 bg-orange-50 border border-orange-100 rounded-lg">
      <span className="w-1.5 h-1.5 rounded-full bg-[var(--sf-orange)] shrink-0" />
      <span className="text-sm font-semibold text-[var(--sf-orange)] truncate">{name}</span>
    </div>
  )
}


// ─── Product line row ─────────────────────────────────────────────────────────

function ProductLineRow({ line, fromBranchId, onUpdate, onRemove }: {
  line: TransferLineItem; fromBranchId: string | null
  onUpdate: (p: Partial<TransferLineItem>) => void; onRemove?: () => void
}) {
  const [query,    setQuery]    = useState(line.productName)
  const [results,  setResults]  = useState<BranchProduct[]>([])
  const [open,     setOpen]     = useState(false)
  const [fetching, setFetching] = useState(false)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const wrapRef     = useRef<HTMLDivElement>(null)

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
          params: { branchId: fromBranchId || 'all', search: q }
        })
        const formatted = data.map((p: any) => ({
          ...p,
          stockQuantity: p.stockQuantity === null ? Infinity : p.stockQuantity
        }))
        setResults(formatted); setOpen(true)
      } catch { setResults([]) }
      finally { setFetching(false) }
    }, 280)
  }, [fromBranchId])

  const handleQueryChange = (val: string) => {
    setQuery(val)
    if (!val) { onUpdate({ productId: '', productName: '', sku: '', unit: '', available: 0 }); setOpen(false) }
    else search(val)
  }

  const selectProduct = (p: BranchProduct) => {
    setQuery(p.name); setOpen(false); setResults([])
    onUpdate({ productId: p.id, productName: p.name, sku: p.sku, unit: p.unit, available: p.stockQuantity, quantity: 1 })
  }

  const overQty = line.productId && line.available !== Infinity && line.quantity > line.available

  return (
    <div className="bg-gray-50 rounded-xl p-3 space-y-2">
      <div className="flex items-start gap-2">
        <div className="flex-1 relative" ref={wrapRef}>
          <div className="relative">
            <input type="text" placeholder="Search product by name or SKU…"
              value={query} onChange={e => handleQueryChange(e.target.value)}
              onFocus={() => { if (results.length > 0) setOpen(true) }}
              className={cn(inputCls, 'pr-8')} />
            {fetching
              ? <Loader2 size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 animate-spin" />
              : <ChevronDown size={13} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
            }
          </div>
          {open && results.length > 0 && (
            <div className="absolute top-full left-0 right-0 mt-1 z-20 bg-white border border-gray-100 rounded-xl shadow-xl overflow-hidden">
              <div className="max-h-48 overflow-y-auto divide-y divide-gray-50">
                {results.map(p => (
                  <button key={p.id} type="button" onClick={() => selectProduct(p)}
                    className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-orange-50 transition-colors text-left">
                    <div>
                      <p className="text-xs font-semibold text-[var(--sf-text)]">{p.name}</p>
                      <p className="text-[10px] font-mono text-gray-400">{p.sku}</p>
                    </div>
                    <span className={cn('text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ml-2',
                      p.stockQuantity === Infinity ? 'bg-gray-100 text-gray-500' :
                      p.stockQuantity <= 5 ? 'bg-amber-50 text-amber-600' : 'bg-green-50 text-green-600')}>
                      {p.stockQuantity === Infinity ? '∞' : p.stockQuantity} {p.unit}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="w-24 shrink-0">
          <input type="number" min={1} value={line.quantity}
            onChange={e => onUpdate({ quantity: Math.max(1, Number(e.target.value)) })}
            disabled={!line.productId}
            className={cn(inputCls, 'text-center', overQty && 'border-red-400 focus:ring-red-400/20')} />
        </div>
        {onRemove && (
          <button type="button" onClick={onRemove} className="p-2 text-gray-300 hover:text-red-500 transition-colors mt-0.5">
            <X size={15} />
          </button>
        )}
      </div>
      {line.productId && line.available !== Infinity && (
        <p className={cn('text-[10px] font-semibold px-2 py-1 rounded-lg flex items-center gap-1.5',
          overQty ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-600')}>
          {overQty
            ? <><AlertTriangle size={10} /> Exceeds available stock ({line.available} {line.unit})</>
            : <><CheckCircle2 size={10} /> {line.available} {line.unit} available</>}
        </p>
      )}
    </div>
  )
}


// ─── Transfer detail panel ────────────────────────────────────────────────────

function TransferDetail({ transfer: t, isAdmin, isManager, activeBranchName, activeBranches, currentUserId, onClose, onStatusUpdate, updating }: {
  transfer: StockTransfer; isAdmin: boolean; isManager: boolean
  activeBranchName: string | null; activeBranches: Branch[]; currentUserId: string
  onClose: () => void
  onStatusUpdate: (id: string, status: string, payload?: Record<string, string>) => void
  updating: boolean
}) {
  const [assignedSource,   setAssignedSource]   = useState('')
  const [rejectionReason,  setRejectionReason]  = useState('')
  const [showRejectForm,   setShowRejectForm]   = useState(false)

  const s = STATUS_CONFIG[t.status as TransferStatus] ?? STATUS_CONFIG.pending
  const StatusIcon  = s.icon
  const totalUnits  = (t.StockTransferItems ?? []).reduce((sum, i) => sum + i.quantity, 0)
  const isRequester = t.requestedBy === currentUserId

  // Determine current pipeline step index
  const pipelineIdx = PIPELINE.findIndex(p => p.status === t.status)
  const isDone = t.status === 'completed'
  const isBad  = t.status === 'rejected' || t.status === 'cancelled'

  return (
    <>
      {/* Panel header */}
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between shrink-0">
        <div>
          <p className="font-bold text-[var(--sf-text)]">{t.transferNumber}</p>
          <p className="text-xs text-gray-400 mt-0.5">{formatDate(t.createdAt)}</p>
        </div>
        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 transition-colors"><X size={18} /></button>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-5">

        {/* Status badge */}
        <div className="flex items-center justify-between">
          <span className={cn('inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider border', s.badge)}>
            <StatusIcon size={12} />{s.label}
          </span>
          {/* Requester can cancel if still pending */}
          {t.status === 'pending' && (isAdmin || isRequester) && (
            <button onClick={() => onStatusUpdate(t.id, 'cancelled')} disabled={updating}
              className="text-xs text-gray-400 hover:text-red-500 flex items-center gap-1 transition-colors disabled:opacity-40">
              <Ban size={12} /> Cancel
            </button>
          )}
        </div>

        {/* Workflow pipeline */}
        {!isBad && (
          <div className="bg-gray-50 rounded-xl p-4">
            <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider mb-3">Workflow Progress</p>
            <div className="flex items-center gap-0">
              {PIPELINE.map((step, idx) => {
                const isActive   = idx === pipelineIdx
                const isPast     = isDone || idx < pipelineIdx
                const isComplete = isDone && idx === PIPELINE.length - 1
                return (
                  <div key={step.status} className="flex items-center flex-1 last:flex-none">
                    <div className="flex flex-col items-center gap-1">
                      <div className={cn('w-7 h-7 rounded-full flex items-center justify-center border-2 transition-all',
                        isComplete || isPast ? 'bg-green-500 border-green-500' :
                        isActive ? 'bg-[var(--sf-orange)] border-[var(--sf-orange)]' :
                        'bg-white border-gray-200')}>
                        {(isComplete || isPast)
                          ? <Check size={13} className="text-white" />
                          : isActive
                            ? <span className="w-2 h-2 rounded-full bg-white" />
                            : <span className="w-2 h-2 rounded-full bg-gray-200" />
                        }
                      </div>
                      <span className={cn('text-[9px] font-bold uppercase tracking-wide whitespace-nowrap',
                        isActive ? 'text-[var(--sf-orange)]' : isPast || isComplete ? 'text-green-600' : 'text-gray-300')}>
                        {step.label}
                      </span>
                    </div>
                    {idx < PIPELINE.length - 1 && (
                      <div className={cn('flex-1 h-0.5 mx-1 mb-3.5 rounded-full transition-all',
                        isPast || isComplete ? 'bg-green-400' : 'bg-gray-200')} />
                    )}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Route */}
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 bg-gray-50 rounded-xl p-4">
          <div>
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-0.5">From</p>
            <p className="text-sm font-semibold text-[var(--sf-text)]">
              {t.fromBranch || <span className="italic text-gray-300 text-xs font-normal">Pending Assignment</span>}
            </p>
          </div>
          <ArrowRight size={16} className="text-[var(--sf-orange)]" />
          <div className="text-right">
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider mb-0.5">To</p>
            <p className="text-sm font-semibold text-[var(--sf-text)]">{t.toBranch}</p>
          </div>
        </div>

        {/* Audit info */}
        <div className="space-y-2">
          <AuditRow icon={UserIcon}    label="Requested by" value={t.Requester?.username} date={t.createdAt} />
          {t.approvedAt  && <AuditRow icon={CheckCircle2} label="Approved by"   value={t.Approver?.username}  date={t.approvedAt}  />}
          {t.dispatchedAt && <AuditRow icon={Truck}        label="Dispatched"    value="—"                     date={t.dispatchedAt} />}
          {t.completedAt && <AuditRow icon={CheckCircle2} label="Received by"   value={t.Completer?.username} date={t.completedAt} />}
          {t.rejectedAt  && <AuditRow icon={XCircle}      label="Rejected by"   value={t.Rejecter?.username}  date={t.rejectedAt}  colorClass="text-red-500" />}
        </div>

        {/* Items */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">Items</p>
            <span className="text-[10px] text-gray-400">{totalUnits} units total</span>
          </div>
          <div className="space-y-2">
            {(t.StockTransferItems ?? []).map((item, i) => (
              <div key={i} className="flex items-center gap-3 bg-gray-50 rounded-xl px-4 py-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center shrink-0">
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

        {/* Notes / rejection reason */}
        {t.notes && (
          <div className="bg-amber-50 border border-amber-100 rounded-xl px-4 py-3">
            <p className="text-[10px] text-amber-600 font-bold uppercase tracking-wider mb-1 flex items-center gap-1"><FileText size={10} /> Notes</p>
            <p className="text-xs text-amber-800">{t.notes}</p>
          </div>
        )}
        {t.rejectionReason && (
          <div className="bg-red-50 border border-red-100 rounded-xl px-4 py-3">
            <p className="text-[10px] text-red-500 font-bold uppercase tracking-wider mb-1 flex items-center gap-1"><XCircle size={10} /> Rejection Reason</p>
            <p className="text-xs text-red-700">{t.rejectionReason}</p>
          </div>
        )}
      </div>

      {/* Action footer */}
      <ActionFooter
        transfer={t} isAdmin={isAdmin} isManager={isManager}
        activeBranchName={activeBranchName} activeBranches={activeBranches}
        assignedSource={assignedSource} setAssignedSource={setAssignedSource}
        rejectionReason={rejectionReason} setRejectionReason={setRejectionReason}
        showRejectForm={showRejectForm} setShowRejectForm={setShowRejectForm}
        onStatusUpdate={onStatusUpdate} updating={updating}
      />
    </>
  )
}

function AuditRow({ icon: Icon, label, value, date, colorClass }: {
  icon: React.ElementType; label: string; value?: string; date?: string; colorClass?: string
}) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <Icon size={12} className={cn('shrink-0', colorClass ?? 'text-gray-400')} />
      <span className="text-gray-400 min-w-[90px]">{label}</span>
      <span className="font-semibold text-[var(--sf-text)]">{value ?? '—'}</span>
      {date && <span className="text-gray-300 ml-auto whitespace-nowrap">{formatDate(date)}</span>}
    </div>
  )
}


// ─── Action footer (detail panel) ────────────────────────────────────────────

function ActionFooter({ transfer: t, isAdmin, isManager, activeBranchName, activeBranches,
  assignedSource, setAssignedSource, rejectionReason, setRejectionReason,
  showRejectForm, setShowRejectForm, onStatusUpdate, updating }: {
  transfer: StockTransfer; isAdmin: boolean; isManager: boolean
  activeBranchName: string | null; activeBranches: Branch[]
  assignedSource: string; setAssignedSource: (v: string) => void
  rejectionReason: string; setRejectionReason: (v: string) => void
  showRejectForm: boolean; setShowRejectForm: (v: boolean) => void
  onStatusUpdate: (id: string, status: string, payload?: Record<string, string>) => void
  updating: boolean
}) {
  const doApprove = () =>
    onStatusUpdate(t.id, 'approved', assignedSource ? { fromBranch: assignedSource } : undefined)
  const doReject = () =>
    onStatusUpdate(t.id, 'rejected', rejectionReason ? { rejectionReason } : undefined)
  const doDispatch  = () => onStatusUpdate(t.id, 'in-transit')
  const doComplete  = () => onStatusUpdate(t.id, 'completed')

  // Admin: approve / reject pending
  if (t.status === 'pending' && isAdmin) {
    return (
      <div className="px-5 py-4 border-t border-gray-100 shrink-0 space-y-3">
        {!t.fromBranch && (
          <div className="space-y-1.5">
            <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Assign Source Branch</label>
            <select value={assignedSource} onChange={e => setAssignedSource(e.target.value)} className={selectCls}>
              <option value="">— Select source branch —</option>
              {activeBranches.filter(b => b.name !== t.toBranch).map(b => <option key={b.id} value={b.name}>{b.name}</option>)}
            </select>
          </div>
        )}
        {showRejectForm ? (
          <div className="space-y-2">
            <textarea rows={2} placeholder="Reason for rejection (optional)…" value={rejectionReason}
              onChange={e => setRejectionReason(e.target.value)}
              className={cn(inputCls, 'resize-none text-xs')} />
            <div className="flex gap-2">
              <button onClick={() => setShowRejectForm(false)}
                className="flex-1 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-500 hover:bg-gray-50 transition-colors">
                Back
              </button>
              <button onClick={doReject} disabled={updating}
                className="flex-1 py-2 rounded-xl bg-red-500 hover:bg-red-600 text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5 disabled:opacity-50">
                {updating ? <Loader2 size={13} className="animate-spin" /> : <XCircle size={13} />} Confirm Reject
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => setShowRejectForm(true)} disabled={updating}
              className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50 transition-colors disabled:opacity-50">
              <XCircle size={13} /> Reject
            </button>
            <button onClick={doApprove} disabled={updating || (!t.fromBranch && !assignedSource)}
              className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[var(--sf-blue)] hover:bg-[#1a1e4a] text-white text-xs font-semibold transition-colors disabled:opacity-50">
              {updating ? <Loader2 size={13} className="animate-spin" /> : <CheckCircle2 size={13} />} Approve
            </button>
          </div>
        )}
      </div>
    )
  }

  // Admin: dispatch approved transfer
  if (t.status === 'approved' && isAdmin) {
    return (
      <div className="px-5 py-4 border-t border-gray-100 shrink-0 space-y-2">
        {showRejectForm ? (
          <div className="space-y-2">
            <textarea rows={2} placeholder="Reason for rejection…" value={rejectionReason}
              onChange={e => setRejectionReason(e.target.value)} className={cn(inputCls, 'resize-none text-xs')} />
            <div className="flex gap-2">
              <button onClick={() => setShowRejectForm(false)} className="flex-1 py-2 rounded-xl border border-gray-200 text-xs font-semibold text-gray-500 hover:bg-gray-50">Back</button>
              <button onClick={doReject} disabled={updating}
                className="flex-1 py-2 rounded-xl bg-red-500 hover:bg-red-600 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-50">
                {updating ? <Loader2 size={13} className="animate-spin" /> : <XCircle size={13} />} Confirm Reject
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <button onClick={doDispatch} disabled={updating}
              className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-semibold transition-colors disabled:opacity-50">
              {updating ? <Loader2 size={13} className="animate-spin" /> : <Truck size={13} />} Mark Dispatched
            </button>
            <button onClick={() => setShowRejectForm(true)} disabled={updating}
              className="px-3 py-2.5 rounded-xl border border-red-200 text-red-500 text-xs font-semibold hover:bg-red-50 transition-colors disabled:opacity-50">
              <XCircle size={13} />
            </button>
          </div>
        )}
      </div>
    )
  }

  // Admin or destination manager: receive in-transit transfer
  const canReceive = t.status === 'in-transit' && (isAdmin || (isManager && activeBranchName === t.toBranch))
  if (canReceive) {
    return (
      <div className="px-5 py-4 border-t border-gray-100 shrink-0">
        <p className="text-[10px] text-gray-400 mb-2.5 flex items-center gap-1.5">
          <CalendarDays size={11} /> Confirm all items have been physically received at <strong>{t.toBranch}</strong>
        </p>
        <button onClick={doComplete} disabled={updating}
          className="w-full flex items-center justify-center gap-1.5 py-3 rounded-xl bg-green-600 hover:bg-green-700 text-white text-sm font-bold transition-colors disabled:opacity-50">
          {updating ? <Loader2 size={15} className="animate-spin" /> : <CheckCircle2 size={15} />}
          Confirm Received
        </button>
      </div>
    )
  }

  return null
}
