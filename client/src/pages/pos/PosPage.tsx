import { useState, useMemo } from 'react'
import {
  Search,
  Plus,
  Minus,
  Trash2,
  ShoppingBag,
  Tag,
  Hash,
  ChevronDown,
  X,
} from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'
import { useCartStore } from '@/store/cartStore'
import type { Product } from '@/types'
import PaymentModal from './PaymentModal'

// ─── Mock Data ────────────────────────────────────────────────────────────────
const MOCK_PRODUCTS: Product[] = [
  { id: '1',  name: 'Fresh Milk 1L',        price: 155,  category: 'Dairy',       stock: 24 },
  { id: '2',  name: 'Whole Wheat Bread',    price: 65,   category: 'Bakery',      stock: 12 },
  { id: '3',  name: 'Organic Eggs (12pcs)', price: 210,  category: 'Dairy',       stock: 18 },
  { id: '4',  name: 'Cooking Oil 2L',       price: 450,  category: 'Pantry',      stock: 8  },
  { id: '5',  name: 'Arabica Coffee 500g',  price: 850,  category: 'Beverages',   stock: 15 },
  { id: '6',  name: 'Premium Rice 5kg',     price: 320,  category: 'Pantry',      stock: 30 },
  { id: '7',  name: 'Canned Tuna 180g',     price: 45,   category: 'Canned Goods',stock: 50 },
  { id: '8',  name: 'Apple Juice 1.5L',     price: 125,  category: 'Beverages',   stock: 20 },
  { id: '9',  name: 'Laundry Detergent',    price: 280,  category: 'Household',   stock: 35 },
  { id: '10', name: 'Shampoo 200ml',        price: 175,  category: 'Personal Care',stock: 22 },
  { id: '11', name: 'Instant Noodles x5',  price: 55,   category: 'Pantry',      stock: 60 },
  { id: '12', name: 'Mineral Water 6L',     price: 95,   category: 'Beverages',   stock: 40 },
]

const CATEGORIES = ['All', ...Array.from(new Set(MOCK_PRODUCTS.map(p => p.category)))]

// ─── Order number helper ──────────────────────────────────────────────────────
const generateOrderNo = () => `ORD-${Date.now().toString().slice(-6)}`

export default function PosPage() {
  const [search, setSearch]           = useState('')
  const [category, setCategory]       = useState('All')
  const [orderNo]                     = useState(generateOrderNo)
  const [showPayment, setShowPayment] = useState(false)
  const [discountInput, setDiscountInput] = useState('')
  const [showDiscount, setShowDiscount]   = useState(false)

  const { items, addItem, removeItem, updateQty, clearCart, setDiscount, discount, subtotal, tax, total } = useCartStore()

  const filtered = useMemo(() =>
    MOCK_PRODUCTS.filter(p => {
      const matchSearch   = p.name.toLowerCase().includes(search.toLowerCase())
      const matchCategory = category === 'All' || p.category === category
      return matchSearch && matchCategory
    }),
    [search, category]
  )

  const itemCount = items.reduce((s, i) => s + i.quantity, 0)

  const handleApplyDiscount = () => {
    const val = parseFloat(discountInput)
    if (!isNaN(val) && val >= 0) setDiscount(val)
    setShowDiscount(false)
  }

  const handleCheckout = () => {
    if (items.length === 0) return
    setShowPayment(true)
  }

  const handlePaymentComplete = () => {
    setShowPayment(false)
    clearCart()
    setDiscountInput('')
  }

  return (
    <>
      <div className="flex h-[calc(100vh-64px)] overflow-hidden">

        {/* ── Left: Product Panel ─────────────────────────────────────────── */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden bg-[var(--sf-bg)]">

          {/* Toolbar */}
          <div className="px-6 pt-5 pb-4 flex flex-col gap-3">
            {/* Search */}
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={18} />
              <input
                type="text"
                placeholder="Search products or scan barcode…"
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full pl-11 pr-4 py-3 bg-white rounded-xl shadow-sm border border-transparent focus:border-[var(--sf-orange)] focus:ring-2 focus:ring-[var(--sf-orange)]/20 outline-none text-sm transition"
              />
              {search && (
                <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  <X size={16} />
                </button>
              )}
            </div>

            {/* Category pills */}
            <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-0.5">
              {CATEGORIES.map(cat => (
                <button
                  key={cat}
                  onClick={() => setCategory(cat)}
                  className={cn(
                    'px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all border',
                    category === cat
                      ? 'bg-[var(--sf-orange)] text-white border-[var(--sf-orange)] shadow-sm'
                      : 'bg-white text-gray-500 border-gray-200 hover:border-[var(--sf-orange)] hover:text-[var(--sf-orange)]'
                  )}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Product Grid */}
          <div className="flex-1 overflow-y-auto px-6 pb-6">
            {filtered.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-gray-400 gap-3">
                <ShoppingBag size={48} strokeWidth={1.2} />
                <p className="text-sm">No products found</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
                {filtered.map(product => {
                  const inCart = items.find(i => i.product.id === product.id)
                  const outOfStock = product.stock === 0
                  return (
                    <button
                      key={product.id}
                      onClick={() => !outOfStock && addItem(product)}
                      disabled={outOfStock}
                      className={cn(
                        'relative flex flex-col text-left bg-white rounded-2xl p-4 transition-all group border-2',
                        outOfStock
                          ? 'opacity-50 cursor-not-allowed border-transparent'
                          : inCart
                            ? 'border-[var(--sf-orange)] shadow-md shadow-orange-100'
                            : 'border-transparent hover:border-[var(--sf-orange)]/40 hover:shadow-md'
                      )}
                    >
                      {/* Cart badge */}
                      {inCart && (
                        <span className="absolute top-3 right-3 w-5 h-5 rounded-full bg-[var(--sf-orange)] text-white text-[10px] font-bold flex items-center justify-center">
                          {inCart.quantity}
                        </span>
                      )}

                      {/* Product image placeholder */}
                      <div className="aspect-square bg-gray-50 rounded-xl mb-3 flex items-center justify-center text-gray-200 overflow-hidden">
                        {product.image
                          ? <img src={product.image} alt={product.name} className="w-full h-full object-cover" />
                          : <ShoppingBag size={36} strokeWidth={1} className="group-hover:scale-110 transition-transform text-gray-300" />
                        }
                      </div>

                      <p className="text-xs text-gray-400 mb-0.5">{product.category}</p>
                      <h3 className="font-semibold text-[var(--sf-text)] text-sm leading-tight line-clamp-2 mb-2">{product.name}</h3>

                      <div className="mt-auto flex items-center justify-between">
                        <span className="font-bold text-[var(--sf-orange)] text-sm">{formatCurrency(product.price)}</span>
                        <span className={cn(
                          'text-[10px] px-2 py-0.5 rounded-full font-semibold',
                          product.stock > 10 ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-500'
                        )}>
                          {product.stock}
                        </span>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>

        {/* ── Right: Cart Panel ───────────────────────────────────────────── */}
        <aside className="w-[360px] xl:w-[400px] shrink-0 bg-white flex flex-col border-l border-gray-100">

          {/* Cart header */}
          <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Hash size={16} className="text-[var(--sf-orange)]" />
              <span className="font-bold text-[var(--sf-text)] text-sm">{orderNo}</span>
            </div>
            <div className="flex items-center gap-2">
              {itemCount > 0 && (
                <span className="text-xs bg-[var(--sf-orange)]/10 text-[var(--sf-orange)] font-semibold px-2 py-0.5 rounded-full">
                  {itemCount} item{itemCount > 1 ? 's' : ''}
                </span>
              )}
              <button
                onClick={clearCart}
                disabled={items.length === 0}
                className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                aria-label="Clear cart"
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>

          {/* Cart items */}
          <div className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-2">
            {items.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-gray-300 gap-3 select-none">
                <ShoppingBag size={56} strokeWidth={1} />
                <p className="text-sm font-medium">Add items to get started</p>
              </div>
            ) : (
              items.map(item => (
                <div
                  key={item.product.id}
                  className="flex items-center gap-3 p-3 rounded-xl bg-gray-50 hover:bg-gray-100/80 transition-colors group"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-[var(--sf-text)] line-clamp-1">{item.product.name}</p>
                    <p className="text-xs text-[var(--sf-orange)] font-medium mt-0.5">{formatCurrency(item.product.price)} each</p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => updateQty(item.product.id, item.quantity - 1)}
                      className="w-7 h-7 rounded-lg bg-white border border-gray-200 flex items-center justify-center hover:border-[var(--sf-orange)] hover:text-[var(--sf-orange)] transition-colors"
                    >
                      <Minus size={12} />
                    </button>
                    <span className="w-7 text-center text-sm font-bold text-[var(--sf-text)]">{item.quantity}</span>
                    <button
                      onClick={() => updateQty(item.product.id, item.quantity + 1)}
                      className="w-7 h-7 rounded-lg bg-white border border-gray-200 flex items-center justify-center hover:border-[var(--sf-orange)] hover:text-[var(--sf-orange)] transition-colors"
                    >
                      <Plus size={12} />
                    </button>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <span className="text-sm font-bold text-[var(--sf-text)] w-20 text-right">{formatCurrency(item.subtotal)}</span>
                    <button
                      onClick={() => removeItem(item.product.id)}
                      className="opacity-0 group-hover:opacity-100 p-1 rounded text-gray-300 hover:text-red-500 transition-all"
                      aria-label="Remove item"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Totals & Checkout */}
          <div className="border-t border-gray-100 px-5 py-4 space-y-4">

            {/* Summary */}
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-gray-500">
                <span>Subtotal</span>
                <span className="font-medium text-[var(--sf-text)]">{formatCurrency(subtotal())}</span>
              </div>
              <div className="flex justify-between text-gray-500">
                <span>VAT (12%)</span>
                <span className="font-medium text-[var(--sf-text)]">{formatCurrency(tax())}</span>
              </div>

              {/* Discount row */}
              <div className="flex justify-between items-center">
                <button
                  onClick={() => setShowDiscount(v => !v)}
                  className="flex items-center gap-1 text-[var(--sf-orange)] hover:underline text-xs font-semibold"
                >
                  <Tag size={13} />
                  Discount
                  <ChevronDown size={13} className={cn('transition-transform', showDiscount && 'rotate-180')} />
                </button>
                <span className="font-medium text-green-600 text-sm">-{formatCurrency(discount)}</span>
              </div>

              {showDiscount && (
                <div className="flex gap-2 pt-1">
                  <input
                    type="number"
                    min="0"
                    placeholder="Enter amount"
                    value={discountInput}
                    onChange={e => setDiscountInput(e.target.value)}
                    className="flex-1 px-3 py-2 text-sm border border-gray-200 rounded-lg focus:border-[var(--sf-orange)] outline-none"
                  />
                  <button
                    onClick={handleApplyDiscount}
                    className="px-3 py-2 bg-[var(--sf-orange)] text-white text-xs font-bold rounded-lg hover:bg-[#d95316] transition-colors"
                  >
                    Apply
                  </button>
                </div>
              )}
            </div>

            {/* Total */}
            <div className="flex items-end justify-between pt-3 border-t border-gray-100">
              <div>
                <p className="text-[10px] uppercase tracking-widest text-gray-400 font-semibold mb-0.5">Total</p>
                <p className="text-3xl font-black text-[var(--sf-text)]">{formatCurrency(total())}</p>
              </div>
              <p className="text-xs text-gray-400 pb-1">incl. VAT</p>
            </div>

            {/* Checkout button */}
            <button
              onClick={handleCheckout}
              disabled={items.length === 0}
              className="w-full bg-[var(--sf-orange)] hover:bg-[#d95316] active:scale-[0.98] text-white font-bold py-4 rounded-xl shadow-lg shadow-orange-200 transition-all disabled:opacity-40 disabled:shadow-none disabled:cursor-not-allowed text-sm uppercase tracking-widest"
            >
              Proceed to Payment
            </button>
          </div>
        </aside>
      </div>

      {/* Payment Modal */}
      {showPayment && (
        <PaymentModal
          total={total()}
          onClose={() => setShowPayment(false)}
          onComplete={handlePaymentComplete}
        />
      )}
    </>
  )
}
