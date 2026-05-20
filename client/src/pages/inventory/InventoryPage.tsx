import { useState, useMemo } from 'react'
import {
  Search, Plus, Edit2, Trash2, AlertTriangle,
  Archive, Layers, DollarSign, X, Check, Package,
} from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'
import type { Product } from '@/types'

// ─── Mock Data ────────────────────────────────────────────────────────────────
const INITIAL_PRODUCTS: Product[] = [
  { id: '1',  name: 'Fresh Milk 1L',         price: 155,  category: 'Dairy',        stock: 24, sku: 'DAI-001' },
  { id: '2',  name: 'Whole Wheat Bread',      price: 65,   category: 'Bakery',       stock: 5,  sku: 'BAK-001' },
  { id: '3',  name: 'Organic Eggs (12pcs)',   price: 210,  category: 'Dairy',        stock: 0,  sku: 'DAI-002' },
  { id: '4',  name: 'Cooking Oil 2L',         price: 450,  category: 'Pantry',       stock: 8,  sku: 'PAN-001' },
  { id: '5',  name: 'Arabica Coffee 500g',    price: 850,  category: 'Beverages',    stock: 15, sku: 'BEV-001' },
  { id: '6',  name: 'Premium Rice 5kg',       price: 320,  category: 'Pantry',       stock: 30, sku: 'PAN-002' },
  { id: '7',  name: 'Canned Tuna 180g',       price: 45,   category: 'Canned Goods', stock: 50, sku: 'CAN-001' },
  { id: '8',  name: 'Apple Juice 1.5L',       price: 125,  category: 'Beverages',    stock: 2,  sku: 'BEV-002' },
  { id: '9',  name: 'Laundry Detergent 1kg',  price: 280,  category: 'Household',    stock: 18, sku: 'HOU-001' },
  { id: '10', name: 'Shampoo 200ml',          price: 175,  category: 'Personal Care',stock: 22, sku: 'PER-001' },
  { id: '11', name: 'Instant Noodles x5',     price: 55,   category: 'Pantry',       stock: 60, sku: 'PAN-003' },
  { id: '12', name: 'Mineral Water 6L',       price: 95,   category: 'Beverages',    stock: 3,  sku: 'BEV-003' },
]

const LOW_STOCK_THRESHOLD = 10
const MAX_STOCK_DISPLAY    = 60

type StockStatus = 'in-stock' | 'low-stock' | 'out-of-stock'

function getStockStatus(stock: number): StockStatus {
  if (stock === 0) return 'out-of-stock'
  if (stock <= LOW_STOCK_THRESHOLD) return 'low-stock'
  return 'in-stock'
}

const STOCK_STYLE: Record<StockStatus, { badge: string; bar: string; label: string }> = {
  'in-stock':     { badge: 'bg-green-50 text-green-700',  bar: 'bg-green-500',  label: 'In Stock'     },
  'low-stock':    { badge: 'bg-amber-50 text-amber-700',  bar: 'bg-amber-500',  label: 'Low Stock'    },
  'out-of-stock': { badge: 'bg-red-50   text-red-600',    bar: 'bg-red-400',    label: 'Out of Stock' },
}

// ─── Empty form state ─────────────────────────────────────────────────────────
const EMPTY_FORM = { name: '', price: '', category: '', stock: '', sku: '' }
type FormState = typeof EMPTY_FORM

const ALL_CATEGORIES = Array.from(new Set(INITIAL_PRODUCTS.map(p => p.category)))

export default function ProductsPage() {
  const [products, setProducts]       = useState<Product[]>(INITIAL_PRODUCTS)
  const [search, setSearch]           = useState('')
  const [catFilter, setCatFilter]     = useState('All')
  const [stockFilter, setStockFilter] = useState<'all' | StockStatus>('all')
  const [modal, setModal]             = useState<'add' | 'edit' | 'delete' | null>(null)
  const [target, setTarget]           = useState<Product | null>(null)
  const [form, setForm]               = useState<FormState>(EMPTY_FORM)
  const [errors, setErrors]           = useState<Partial<FormState>>({})

  const categories = ['All', ...ALL_CATEGORIES]

  const filtered = useMemo(() =>
    products.filter(p => {
      const matchSearch = p.name.toLowerCase().includes(search.toLowerCase()) ||
                          (p.sku ?? '').toLowerCase().includes(search.toLowerCase())
      const matchCat    = catFilter === 'All' || p.category === catFilter
      const matchStock  = stockFilter === 'all' || getStockStatus(p.stock) === stockFilter
      return matchSearch && matchCat && matchStock
    }),
    [products, search, catFilter, stockFilter]
  )

  const stats = useMemo(() => ({
    total:     products.length,
    lowStock:  products.filter(p => getStockStatus(p.stock) === 'low-stock').length,
    outStock:  products.filter(p => getStockStatus(p.stock) === 'out-of-stock').length,
    value:     products.reduce((s, p) => s + p.price * p.stock, 0),
  }), [products])

  // ── Modal helpers ────────────────────────────────────────────────────────────
  const openAdd = () => {
    setForm(EMPTY_FORM)
    setErrors({})
    setTarget(null)
    setModal('add')
  }

  const openEdit = (p: Product) => {
    setForm({ name: p.name, price: String(p.price), category: p.category, stock: String(p.stock), sku: p.sku ?? '' })
    setErrors({})
    setTarget(p)
    setModal('edit')
  }

  const openDelete = (p: Product) => {
    setTarget(p)
    setModal('delete')
  }

  const closeModal = () => { setModal(null); setTarget(null) }

  // ── Validation ───────────────────────────────────────────────────────────────
  const validate = (): boolean => {
    const e: Partial<FormState> = {}
    if (!form.name.trim())                    e.name     = 'Required'
    if (!form.category.trim())                e.category = 'Required'
    if (isNaN(Number(form.price)) || Number(form.price) <= 0) e.price = 'Enter a valid price'
    if (isNaN(Number(form.stock)) || Number(form.stock) < 0)  e.stock = 'Enter a valid stock'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  // ── CRUD ─────────────────────────────────────────────────────────────────────
  const handleSave = () => {
    if (!validate()) return
    if (modal === 'add') {
      const newProduct: Product = {
        id:       String(Date.now()),
        name:     form.name.trim(),
        price:    Number(form.price),
        category: form.category.trim(),
        stock:    Number(form.stock),
        sku:      form.sku.trim() || `SKU-${Date.now().toString().slice(-4)}`,
      }
      setProducts(prev => [newProduct, ...prev])
    } else if (modal === 'edit' && target) {
      setProducts(prev => prev.map(p =>
        p.id === target.id
          ? { ...p, name: form.name.trim(), price: Number(form.price), category: form.category.trim(), stock: Number(form.stock), sku: form.sku.trim() }
          : p
      ))
    }
    closeModal()
  }

  const handleDelete = () => {
    if (target) setProducts(prev => prev.filter(p => p.id !== target.id))
    closeModal()
  }

  const setField = (k: keyof FormState, v: string) => {
    setForm(f => ({ ...f, [k]: v }))
    setErrors(e => ({ ...e, [k]: undefined }))
  }

  return (
    <div className="space-y-5">

      {/* ── Header ──────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-[var(--sf-text)]">Products</h1>
          <p className="text-xs text-gray-400 mt-0.5">Manage inventory and stock levels</p>
        </div>
        <button
          onClick={openAdd}
          className="flex items-center gap-2 bg-[var(--sf-orange)] hover:bg-[#d95316] text-white font-semibold px-4 py-2.5 rounded-xl shadow-md shadow-orange-200 transition-all text-sm"
        >
          <Plus size={16} />
          Add Product
        </button>
      </div>

      {/* ── Stat cards ──────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        {[
          { label: 'Total Products',   value: String(stats.total),          icon: Layers,        iconBg: 'bg-blue-50',   iconColor: 'text-blue-600'   },
          { label: 'Low Stock',        value: String(stats.lowStock),        icon: AlertTriangle, iconBg: 'bg-amber-50',  iconColor: 'text-amber-600'  },
          { label: 'Out of Stock',     value: String(stats.outStock),        icon: Archive,       iconBg: 'bg-red-50',    iconColor: 'text-red-600'    },
          { label: 'Inventory Value',  value: formatCurrency(stats.value),   icon: DollarSign,    iconBg: 'bg-green-50',  iconColor: 'text-green-600'  },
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

      {/* ── Filters ─────────────────────────────────────────────────────── */}
      <div className="bg-white rounded-xl border border-gray-100 px-4 py-3 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={16} />
          <input
            type="text"
            placeholder="Search by name or SKU…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-gray-50 rounded-lg border border-transparent focus:border-[var(--sf-orange)] focus:ring-2 focus:ring-[var(--sf-orange)]/20 outline-none text-sm transition"
          />
        </div>
        <div className="flex gap-2 flex-wrap">
          {categories.map(c => (
            <button
              key={c}
              onClick={() => setCatFilter(c)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border',
                catFilter === c
                  ? 'bg-[var(--sf-blue)] text-white border-[var(--sf-blue)]'
                  : 'bg-gray-50 text-gray-500 border-gray-200 hover:border-[var(--sf-blue)] hover:text-[var(--sf-blue)]'
              )}
            >
              {c}
            </button>
          ))}
          <div className="w-px bg-gray-200 self-stretch" />
          {(['all', 'in-stock', 'low-stock', 'out-of-stock'] as const).map(s => (
            <button
              key={s}
              onClick={() => setStockFilter(s)}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border capitalize',
                stockFilter === s
                  ? 'bg-[var(--sf-orange)] text-white border-[var(--sf-orange)]'
                  : 'bg-gray-50 text-gray-500 border-gray-200 hover:border-[var(--sf-orange)] hover:text-[var(--sf-orange)]'
              )}
            >
              {s === 'all' ? 'All Stock' : s.replace('-', ' ')}
            </button>
          ))}
        </div>
      </div>

      {/* ── Table ───────────────────────────────────────────────────────── */}
      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50 border-b border-gray-100">
              <tr>
                {['Product', 'SKU', 'Category', 'Price', 'Stock', 'Status', ''].map(h => (
                  <th key={h} className="px-5 py-3.5 text-[10px] font-bold text-gray-400 uppercase tracking-widest whitespace-nowrap">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.map(product => {
                const status = getStockStatus(product.stock)
                const style  = STOCK_STYLE[status]
                const pct    = Math.min(100, (product.stock / MAX_STOCK_DISPLAY) * 100)
                return (
                  <tr key={product.id} className="group hover:bg-gray-50/60 transition-colors">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-[var(--sf-blue)]/8 flex items-center justify-center shrink-0">
                          <Package size={16} className="text-[var(--sf-blue)]" />
                        </div>
                        <p className="font-semibold text-sm text-[var(--sf-text)] group-hover:text-[var(--sf-orange)] transition-colors">
                          {product.name}
                        </p>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <span className="text-xs font-mono text-gray-400 bg-gray-50 px-2 py-1 rounded-md">{product.sku}</span>
                    </td>
                    <td className="px-5 py-4">
                      <span className="text-xs font-semibold text-gray-600 bg-gray-100 px-2.5 py-1 rounded-lg">{product.category}</span>
                    </td>
                    <td className="px-5 py-4">
                      <span className="font-bold text-[var(--sf-text)]">{formatCurrency(product.price)}</span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="space-y-1.5 w-28">
                        <div className="flex justify-between text-xs">
                          <span className={cn('font-bold', style.bar.replace('bg-', 'text-'))}>{product.stock} units</span>
                        </div>
                        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                          <div
                            className={cn('h-full rounded-full transition-all duration-500', style.bar)}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <span className={cn('inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider', style.badge)}>
                        {style.label}
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                        <button
                          onClick={() => openEdit(product)}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-[var(--sf-blue)] hover:bg-blue-50 transition-colors"
                          aria-label="Edit product"
                        >
                          <Edit2 size={15} />
                        </button>
                        <button
                          onClick={() => openDelete(product)}
                          className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors"
                          aria-label="Delete product"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>

          {filtered.length === 0 && (
            <div className="py-16 flex flex-col items-center justify-center text-gray-300 gap-3">
              <Package size={40} strokeWidth={1.2} />
              <p className="text-sm">No products found</p>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-gray-100 flex justify-between items-center text-xs text-gray-400 font-medium">
          <span>{filtered.length} of {products.length} products</span>
        </div>
      </div>

      {/* ── Add / Edit Modal ─────────────────────────────────────────────── */}
      {(modal === 'add' || modal === 'edit') && (
        <ModalOverlay onClose={closeModal}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100">
              <h2 className="font-bold text-[var(--sf-text)]">{modal === 'add' ? 'Add Product' : 'Edit Product'}</h2>
              <button onClick={closeModal} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 transition-colors">
                <X size={18} />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <Field label="Product Name" error={errors.name}>
                <input
                  type="text"
                  placeholder="e.g. Fresh Milk 1L"
                  value={form.name}
                  onChange={e => setField('name', e.target.value)}
                  className={inputCls(!!errors.name)}
                />
              </Field>

              <div className="grid grid-cols-2 gap-4">
                <Field label="Price (Ksh)" error={errors.price}>
                  <input
                    type="number"
                    min="0"
                    placeholder="0.00"
                    value={form.price}
                    onChange={e => setField('price', e.target.value)}
                    className={inputCls(!!errors.price)}
                  />
                </Field>
                <Field label="Stock" error={errors.stock}>
                  <input
                    type="number"
                    min="0"
                    placeholder="0"
                    value={form.stock}
                    onChange={e => setField('stock', e.target.value)}
                    className={inputCls(!!errors.stock)}
                  />
                </Field>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Field label="Category" error={errors.category}>
                  <input
                    type="text"
                    placeholder="e.g. Dairy"
                    value={form.category}
                    onChange={e => setField('category', e.target.value)}
                    list="category-list"
                    className={inputCls(!!errors.category)}
                  />
                  <datalist id="category-list">
                    {ALL_CATEGORIES.map(c => <option key={c} value={c} />)}
                  </datalist>
                </Field>
                <Field label="SKU (optional)">
                  <input
                    type="text"
                    placeholder="e.g. DAI-001"
                    value={form.sku}
                    onChange={e => setField('sku', e.target.value)}
                    className={inputCls(false)}
                  />
                </Field>
              </div>
            </div>

            <div className="px-6 pb-6 flex gap-3">
              <button onClick={closeModal} className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">
                Cancel
              </button>
              <button
                onClick={handleSave}
                className="flex-1 py-3 rounded-xl bg-[var(--sf-orange)] hover:bg-[#d95316] text-white text-sm font-bold transition-colors flex items-center justify-center gap-2"
              >
                <Check size={16} />
                {modal === 'add' ? 'Add Product' : 'Save Changes'}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}

      {/* ── Delete Confirmation ──────────────────────────────────────────── */}
      {modal === 'delete' && target && (
        <ModalOverlay onClose={closeModal}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 space-y-5">
            <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mx-auto">
              <Trash2 size={22} className="text-red-500" />
            </div>
            <div className="text-center">
              <h2 className="font-bold text-[var(--sf-text)] mb-1">Delete Product?</h2>
              <p className="text-sm text-gray-500">
                <span className="font-semibold text-[var(--sf-text)]">{target.name}</span> will be permanently removed from inventory.
              </p>
            </div>
            <div className="flex gap-3">
              <button onClick={closeModal} className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">
                Cancel
              </button>
              <button onClick={handleDelete} className="flex-1 py-3 rounded-xl bg-red-500 hover:bg-red-600 text-white text-sm font-bold transition-colors">
                Delete
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}
    </div>
  )
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function ModalOverlay({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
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
  cn(
    'w-full px-3 py-2.5 text-sm rounded-lg border outline-none transition',
    hasError
      ? 'border-red-400 focus:ring-2 focus:ring-red-400/20'
      : 'border-gray-200 focus:border-[var(--sf-orange)] focus:ring-2 focus:ring-[var(--sf-orange)]/20'
  )
