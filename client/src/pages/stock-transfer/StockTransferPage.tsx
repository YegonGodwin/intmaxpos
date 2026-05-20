import { useState, useMemo } from 'react'
import {
  ArrowLeftRight, Plus, Search, CheckCircle2,
  Clock, XCircle, Eye, X, Check, Truck,
  Package, AlertTriangle,
} from 'lucide-react'
import { cn, formatDate } from '@/lib/utils'

// ─── Types ────────────────────────────────────────────────────────────────────
type TransferStatus = 'pending' | 'approved' | 'in-transit' | 'completed' | 'rejected'

interface TransferItem {
  productName: string
  sku: string
  quantity: number
}

interface StockTransfer {
  id: string
  fromBranch: string
  toBranch: string
  items: TransferItem[]
  status: TransferStatus
  requestedBy: string
  createdAt: string
  notes?: string
}

// ─── Mock Data ────────────────────────────────────────────────────────────────
const BRANCHES = ['Main Warehouse', 'Branch 01 - Makati', 'Branch 02 - BGC', 'Branch 03 - Quezon City']

const MOCK_TRANSFERS: StockTransfer[] = [
  {
    id: 'TRF-0041', fromBranch: 'Main Warehouse', toBranch: 'Branch 01 - Makati',
    status: 'completed', requestedBy: 'Jane Smith', createdAt: '2026-05-18T09:00:00Z',
    notes: 'Monthly restock',
    items: [
      { productName: 'Fresh Milk 1L',       sku: 'DAI-001', quantity: 50 },
      { productName: 'Arabica Coffee 500g',  sku: 'BEV-001', quantity: 20 },
    ],
  },
  {
    id: 'TRF-0042', fromBranch: 'Main Warehouse', toBranch: 'Branch 02 - BGC',
    status: 'in-transit', requestedBy: 'John Doe', createdAt: '2026-05-19T08:30:00Z',
    items: [
      { productName: 'Cooking Oil 2L',       sku: 'PAN-001', quantity: 30 },
      { productName: 'Premium Rice 5kg',     sku: 'PAN-002', quantity: 40 },
      { productName: 'Canned Tuna 180g',     sku: 'CAN-001', quantity: 100 },
    ],
  },
  {
    id: 'TRF-0043', fromBranch: 'Branch 01 - Makati', toBranch: 'Branch 03 - Quezon City',
    status: 'pending', requestedBy: 'Jane Smith', createdAt: '2026-05-19T11:00:00Z',
    notes: 'Urgent — low stock at QC branch',
    items: [
      { productName: 'Organic Eggs (12pcs)', sku: 'DAI-002', quantity: 24 },
    ],
  },
  {
    id: 'TRF-0040', fromBranch: 'Main Warehouse', toBranch: 'Branch 03 - Quezon City',
    status: 'rejected', requestedBy: 'John Doe', createdAt: '2026-05-17T14:00:00Z',
    notes: 'Insufficient warehouse stock',
    items: [
      { productName: 'Shampoo 200ml',        sku: 'PER-001', quantity: 60 },
    ],
  },
  {
    id: 'TRF-0039', fromBranch: 'Main Warehouse', toBranch: 'Branch 01 - Makati',
    status: 'approved', requestedBy: 'Jane Smith', createdAt: '2026-05-19T13:00:00Z',
    items: [
      { productName: 'Mineral Water 6L',     sku: 'BEV-003', quantity: 80 },
      { productName: 'Laundry Detergent 1kg',sku: 'HOU-001', quantity: 35 },
    ],
  },
]

// ─── Status config ────────────────────────────────────────────────────────────
const STATUS_CONFIG: Record<TransferStatus, { label: string; badge: string; icon: React.ElementType }> = {
  pending:    { label: 'Pending',    badge: 'bg-amber-50  text-amber-700',  icon: Clock        },
  approved:   { label: 'Approved',   badge: 'bg-blue-50   text-blue-700',   icon: CheckCircle2 },
  'in-transit':{ label: 'In Transit', badge: 'bg-purple-50 text-purple-700', icon: Truck        },
  completed:  { label: 'Completed',  badge: 'bg-green-50  text-green-700',  icon: CheckCircle2 },
  rejected:   { label: 'Rejected',   badge: 'bg-red-50    text-red-600',    icon: XCircle      },
}

// ─── Empty form ───────────────────────────────────────────────────────────────
const EMPTY_ITEM: TransferItem = { productName: '', sku: '', quantity: 1 }

export default function StockTransferPage() {
  const [transfers, setTransfers]   = useState<StockTransfer[]>(MOCK_TRANSFERS)
  const [search, setSearch]         = useState('')
  const [statusFilter, setStatusFilter] = useState<TransferStatus | 'all'>('all')
  const [selected, setSelected]     = useState<StockTransfer | null>(null)
  const [showNew, setShowNew]       = useState(false)

  // New transfer form state
  const [form, setForm] = useState({
    fromBranch: BRANCHES[0],
    toBranch:   BRANCHES[1],
    notes:      '',
    items:      [{ ...EMPTY_ITEM }] as TransferItem[],
  })

  const filtered = useMemo(() =>
    transfers.filter(t => {
      const matchSearch = t.id.toLowerCase().includes(search.toLowerCase()) ||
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

  const handleApprove = (id: string) =>
    setTransfers(prev => prev.map(t => t.id === id ? { ...t, status: 'approved' } : t))

  const handleReject = (id: string) =>
    setTransfers(prev => prev.map(t => t.id === id ? { ...t, status: 'rejected' } : t))

  const handleSubmitTransfer = () => {
    if (!form.fromBranch || !form.toBranch || form.fromBranch === form.toBranch) return
    const newTransfer: StockTransfer = {
      id:          `TRF-${String(Date.now()).slice(-4)}`,
      fromBranch:  form.fromBranch,
      toBranch:    form.toBranch,
      items:       form.items.filter(i => i.productName.trim()),
      status:      'pending',
      requestedBy: 'John Doe',
      createdAt:   new Date().toISOString(),
      notes:       form.notes || undefined,
    }
    setTransfers(prev => [newTransfer, ...prev])
    setShowNew(false)
    setForm({ fromBranch: BRANCHES[0], toBranch: BRANCHES[1], notes: '', items: [{ ...EMPTY_ITEM }] })
  }

  const addItem    = () => setForm(f => ({ ...f, items: [...f.items, { ...EMPTY_ITEM }] }))
  const removeItem = (i: number) => setForm(f => ({ ...f, items: f.items.filter((_, idx) => idx !== i) }))
  const setItem    = (i: number, field: keyof TransferItem, val: string | number) =>
    setForm(f => ({ ...f, items: f.items.map((item, idx) => idx === i ? { ...item, [field]: val } : item) }))

  return (
    <>
      <div className="flex h-[calc(100vh-64px)] overflow-hidden">

        {/* ── Main panel ──────────────────────────────────────────────── */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-[var(--sf-bg)]">
          <div className="px-6 pt-5 pb-4 flex flex-col gap-4">

            {/* Header */}
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-xl font-bold text-[var(--sf-text)]">Stock Transfer</h1>
                <p className="text-xs text-gray-400 mt-0.5">Manage inventory movement between branches</p>
              </div>
              <button
                onClick={() => setShowNew(true)}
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

            {/* Search + filter */}
            <div className="flex gap-3">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={16} />
                <input
                  type="text"
                  placeholder="Search by ID or branch…"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2.5 bg-white rounded-xl border border-gray-200 focus:border-[var(--sf-orange)] focus:ring-2 focus:ring-[var(--sf-orange)]/20 outline-none text-sm transition"
                />
              </div>
              <div className="flex gap-1.5">
                {(['all', 'pending', 'approved', 'in-transit', 'completed', 'rejected'] as const).map(s => (
                  <button
                    key={s}
                    onClick={() => setStatusFilter(s)}
                    className={cn(
                      'px-3 py-2 rounded-xl text-xs font-semibold capitalize transition-all border whitespace-nowrap',
                      statusFilter === s
                        ? 'bg-[var(--sf-blue)] text-white border-[var(--sf-blue)]'
                        : 'bg-white text-gray-500 border-gray-200 hover:border-[var(--sf-blue)] hover:text-[var(--sf-blue)]'
                    )}
                  >
                    {s === 'all' ? 'All' : s.replace('-', ' ')}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="flex-1 overflow-hidden mx-6 mb-6 bg-white rounded-2xl border border-gray-100 flex flex-col">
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
                    const s = STATUS_CONFIG[t.status]
                    const StatusIcon = s.icon
                    const isSelected = selected?.id === t.id
                    return (
                      <tr
                        key={t.id}
                        onClick={() => setSelected(isSelected ? null : t)}
                        className={cn('group cursor-pointer transition-colors', isSelected ? 'bg-[var(--sf-orange)]/5' : 'hover:bg-gray-50/80')}
                      >
                        <td className="px-5 py-4">
                          <span className={cn('font-bold text-sm transition-colors', isSelected ? 'text-[var(--sf-orange)]' : 'text-[var(--sf-blue)] group-hover:text-[var(--sf-orange)]')}>
                            {t.id}
                          </span>
                        </td>
                        <td className="px-5 py-4 text-sm text-gray-600">{t.fromBranch}</td>
                        <td className="px-5 py-4 text-sm text-gray-600">{t.toBranch}</td>
                        <td className="px-5 py-4 text-sm text-gray-500">{t.items.length} item{t.items.length !== 1 ? 's' : ''}</td>
                        <td className="px-5 py-4 text-sm text-gray-600">{t.requestedBy}</td>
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
                  <ArrowLeftRight size={40} strokeWidth={1.2} />
                  <p className="text-sm">No transfers found</p>
                </div>
              )}
            </div>
            <div className="px-5 py-3 border-t border-gray-100 text-xs text-gray-400 font-medium">
              {filtered.length} of {transfers.length} transfers
            </div>
          </div>
        </div>

        {/* ── Detail panel ────────────────────────────────────────────── */}
        <aside className={cn(
          'shrink-0 bg-white border-l border-gray-100 flex flex-col transition-all duration-300 overflow-hidden',
          selected ? 'w-[360px]' : 'w-0'
        )}>
          {selected && (
            <TransferDetail
              transfer={selected}
              onClose={() => setSelected(null)}
              onApprove={handleApprove}
              onReject={handleReject}
            />
          )}
        </aside>
      </div>

      {/* ── New Transfer Modal ───────────────────────────────────────────── */}
      {showNew && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={e => { if (e.target === e.currentTarget) setShowNew(false) }}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden">
            <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100">
              <h2 className="font-bold text-[var(--sf-text)]">New Stock Transfer</h2>
              <button onClick={() => setShowNew(false)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400"><X size={18} /></button>
            </div>
            <div className="p-6 space-y-4 max-h-[70vh] overflow-y-auto">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">From Branch</label>
                  <select value={form.fromBranch} onChange={e => setForm(f => ({ ...f, fromBranch: e.target.value }))} className={selectCls}>
                    {BRANCHES.map(b => <option key={b}>{b}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">To Branch</label>
                  <select value={form.toBranch} onChange={e => setForm(f => ({ ...f, toBranch: e.target.value }))} className={selectCls}>
                    {BRANCHES.map(b => <option key={b}>{b}</option>)}
                  </select>
                </div>
              </div>
              {form.fromBranch === form.toBranch && (
                <p className="text-xs text-red-500 flex items-center gap-1"><AlertTriangle size={12} /> Source and destination cannot be the same branch.</p>
              )}

              {/* Items */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Items</label>
                  <button onClick={addItem} className="text-xs text-[var(--sf-orange)] font-semibold flex items-center gap-1 hover:underline"><Plus size={12} /> Add Item</button>
                </div>
                {form.items.map((item, i) => (
                  <div key={i} className="grid grid-cols-[1fr_auto_auto_auto] gap-2 items-center">
                    <input type="text" placeholder="Product name" value={item.productName} onChange={e => setItem(i, 'productName', e.target.value)} className={inputCls} />
                    <input type="text" placeholder="SKU" value={item.sku} onChange={e => setItem(i, 'sku', e.target.value)} className={cn(inputCls, 'w-24')} />
                    <input type="number" min="1" placeholder="Qty" value={item.quantity} onChange={e => setItem(i, 'quantity', Number(e.target.value))} className={cn(inputCls, 'w-16')} />
                    {form.items.length > 1 && (
                      <button onClick={() => removeItem(i)} className="p-1.5 text-gray-400 hover:text-red-500 transition-colors"><X size={14} /></button>
                    )}
                  </div>
                ))}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Notes (optional)</label>
                <textarea rows={2} placeholder="Reason for transfer…" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} className={cn(inputCls, 'resize-none')} />
              </div>
            </div>
            <div className="px-6 pb-6 flex gap-3">
              <button onClick={() => setShowNew(false)} className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">Cancel</button>
              <button
                onClick={handleSubmitTransfer}
                disabled={form.fromBranch === form.toBranch}
                className="flex-1 py-3 rounded-xl bg-[var(--sf-orange)] hover:bg-[#d95316] text-white text-sm font-bold transition-colors flex items-center justify-center gap-2 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Check size={15} /> Submit Transfer
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

// ─── Detail panel ─────────────────────────────────────────────────────────────
function TransferDetail({ transfer: t, onClose, onApprove, onReject }: {
  transfer: StockTransfer
  onClose: () => void
  onApprove: (id: string) => void
  onReject:  (id: string) => void
}) {
  const s = STATUS_CONFIG[t.status]
  const StatusIcon = s.icon
  const totalItems = t.items.reduce((sum, i) => sum + i.quantity, 0)

  return (
    <>
      <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between shrink-0">
        <div>
          <p className="font-bold text-[var(--sf-text)]">{t.id}</p>
          <p className="text-xs text-gray-400 mt-0.5">{formatDate(t.createdAt)}</p>
        </div>
        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 transition-colors"><X size={18} /></button>
      </div>

      <div className="flex-1 overflow-y-auto p-5 space-y-5">
        {/* Status */}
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
            <p className="text-sm font-semibold text-[var(--sf-text)]">{t.requestedBy}</p>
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
            {t.items.map((item, i) => (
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

      {/* Actions */}
      {t.status === 'pending' && (
        <div className="px-5 py-4 border-t border-gray-100 grid grid-cols-2 gap-2 shrink-0">
          <button onClick={() => onReject(t.id)} className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50 transition-colors">
            <XCircle size={14} /> Reject
          </button>
          <button onClick={() => onApprove(t.id)} className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[var(--sf-blue)] hover:bg-[#1a1e4a] text-white text-xs font-semibold transition-colors">
            <CheckCircle2 size={14} /> Approve
          </button>
        </div>
      )}
    </>
  )
}

const inputCls  = 'w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:border-[var(--sf-orange)] focus:ring-2 focus:ring-[var(--sf-orange)]/20 outline-none transition'
const selectCls = 'w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:border-[var(--sf-orange)] outline-none transition bg-white'
