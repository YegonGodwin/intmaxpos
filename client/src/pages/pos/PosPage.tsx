import { useState, useMemo } from 'react'
import { 
  Search, 
  Plus, 
  Minus, 
  Trash2, 
  CreditCard, 
  Banknote, 
  Smartphone,
  Tag,
  Hash,
  ShoppingBag
} from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'
import type { Product, OrderItem } from '@/types'

// Mock Data
const MOCK_PRODUCTS: Product[] = [
  { id: '1', name: 'Fresh Milk 1L', price: 155, category: 'Dairy', stock: 24 },
  { id: '2', name: 'Whole Wheat Bread', price: 65, category: 'Bakery', stock: 12 },
  { id: '3', name: 'Organic Eggs (12pcs)', price: 210, category: 'Dairy', stock: 18 },
  { id: '4', name: 'Cooking Oil 2L', price: 450, category: 'Pantry', stock: 8 },
  { id: '5', name: 'Arabica Coffee 500g', price: 850, category: 'Beverages', stock: 15 },
  { id: '6', name: 'Premium Rice 5kg', price: 320, category: 'Pantry', stock: 30 },
  { id: '7', name: 'Canned Tuna 180g', price: 45, category: 'Canned Goods', stock: 50 },
  { id: '8', name: 'Apple Juice 1.5L', price: 125, category: 'Beverages', stock: 20 },
]

const CATEGORIES = ['All', ...Array.from(new Set(MOCK_PRODUCTS.map(p => p.category)))]

export default function PosPage() {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [cart, setCart] = useState<OrderItem[]>([])
  const [discount /*, setDiscount */] = useState(0)

  // Filtered Products
  const filteredProducts = useMemo(() => {
    return MOCK_PRODUCTS.filter(product => {
      const matchesSearch = product.name.toLowerCase().includes(searchQuery.toLowerCase())
      const matchesCategory = selectedCategory === 'All' || product.category === selectedCategory
      return matchesSearch && matchesCategory
    })
  }, [searchQuery, selectedCategory])

  // Cart Totals
  const subtotal = useMemo(() => {
    return cart.reduce((acc, item) => acc + item.subtotal, 0)
  }, [cart])

  const tax = subtotal * 0.12 // 12% VAT
  const total = subtotal + tax - discount

  // Handlers
  const addToCart = (product: Product) => {
    setCart(prev => {
      const existing = prev.find(item => item.product.id === product.id)
      if (existing) {
        return prev.map(item => 
          item.product.id === product.id 
            ? { ...item, quantity: item.quantity + 1, subtotal: (item.quantity + 1) * product.price }
            : item
        )
      }
      return [...prev, { product, quantity: 1, subtotal: product.price }]
    })
  }

  const updateQuantity = (id: string, delta: number) => {
    setCart(prev => prev.map(item => {
      if (item.product.id === id) {
        const newQty = Math.max(0, item.quantity + delta)
        return { ...item, quantity: newQty, subtotal: newQty * item.product.price }
      }
      return item
    }).filter(item => item.quantity > 0))
  }

  /*
  const removeFromCart = (id: string) => {
    setCart(prev => prev.filter(item => item.product.id !== id))
  }
  */

  return (
    <div className="flex h-[calc(100vh-64px)] overflow-hidden bg-[var(--sf-bg)]">
      {/* Left: Product Selection */}
      <div className="flex-1 flex flex-col min-w-0 p-4 lg:p-6 gap-6 overflow-hidden">
        {/* Header & Search */}
        <div className="flex flex-col lg:flex-row gap-4 items-start lg:items-center">
          <div className="relative flex-1 w-full">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
            <input
              type="text"
              placeholder="Search products by name or barcode..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-3 bg-white border-none rounded-2xl shadow-sm focus:ring-2 focus:ring-[var(--sf-orange)]/20 outline-none"
            />
          </div>
          <div className="flex gap-2 overflow-x-auto w-full lg:w-auto pb-2 lg:pb-0 scrollbar-hide">
            {CATEGORIES.map(category => (
              <button
                key={category}
                onClick={() => setSelectedCategory(category)}
                className={cn(
                  "px-6 py-2.5 rounded-xl text-sm font-medium transition-all whitespace-nowrap shadow-sm",
                  selectedCategory === category
                    ? "bg-[var(--sf-orange)] text-white"
                    : "bg-white text-gray-600 hover:bg-gray-50"
                )}
              >
                {category}
              </button>
            ))}
          </div>
        </div>

        {/* Product Grid */}
        <div className="flex-1 overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-gray-200">
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-4">
            {filteredProducts.map(product => (
              <button
                key={product.id}
                onClick={() => addToCart(product)}
                className="flex flex-col text-left bg-white p-4 rounded-3xl shadow-sm hover:shadow-md hover:ring-2 hover:ring-[var(--sf-orange)]/50 transition-all group"
              >
                <div className="aspect-square bg-gray-50 rounded-2xl mb-4 flex items-center justify-center text-gray-300 overflow-hidden">
                  {product.image ? (
                    <img src={product.image} alt={product.name} className="w-full h-full object-cover" />
                  ) : (
                    <ShoppingBag size={48} className="group-hover:scale-110 transition-transform" />
                  )}
                </div>
                <h3 className="font-semibold text-[var(--sf-blue)] line-clamp-1">{product.name}</h3>
                <p className="text-xs text-gray-400 mb-2">{product.category}</p>
                <div className="mt-auto flex items-center justify-between">
                  <span className="font-bold text-[var(--sf-orange)]">{formatCurrency(product.price)}</span>
                  <span className={cn(
                    "text-[10px] px-2 py-0.5 rounded-full font-medium uppercase tracking-wider",
                    product.stock > 10 ? "bg-green-100 text-green-600" : "bg-red-100 text-red-600"
                  )}>
                    {product.stock} left
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right: Cart Management */}
      <aside className="w-full max-w-sm xl:max-w-md bg-white flex flex-col shadow-2xl z-10">
        <div className="p-6 border-b flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Hash className="text-[var(--sf-orange)]" size={20} />
            <h2 className="text-lg font-bold text-[var(--sf-blue)]">Current Order</h2>
          </div>
          <button 
            onClick={() => setCart([])}
            className="text-gray-400 hover:text-red-500 transition-colors p-2 hover:bg-red-50 rounded-lg"
          >
            <Trash2 size={20} />
          </button>
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-gray-400 gap-4 opacity-50">
              <ShoppingBag size={64} strokeWidth={1.5} />
              <p className="text-sm font-medium">Cart is empty</p>
            </div>
          ) : (
            cart.map(item => (
              <div key={item.product.id} className="flex gap-4 p-4 bg-gray-50 rounded-2xl group transition-all hover:bg-white hover:ring-1 hover:ring-gray-100">
                <div className="flex-1 min-w-0">
                  <h4 className="font-semibold text-sm text-[var(--sf-blue)] line-clamp-1">{item.product.name}</h4>
                  <p className="text-xs text-[var(--sf-orange)] font-bold mt-1">{formatCurrency(item.product.price)}</p>
                </div>
                <div className="flex flex-col items-end justify-between gap-2">
                  <div className="flex items-center bg-white rounded-xl border p-1">
                    <button 
                      onClick={() => updateQuantity(item.product.id, -1)}
                      className="p-1 hover:text-[var(--sf-orange)] transition-colors"
                    >
                      <Minus size={14} />
                    </button>
                    <span className="w-8 text-center text-xs font-bold">{item.quantity}</span>
                    <button 
                      onClick={() => updateQuantity(item.product.id, 1)}
                      className="p-1 hover:text-[var(--sf-orange)] transition-colors"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                  <span className="text-sm font-bold text-[var(--sf-blue)]">{formatCurrency(item.subtotal)}</span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Totals & Checkout */}
        <div className="p-6 bg-gray-50 border-t rounded-t-[40px] shadow-[0_-10px_40px_rgba(0,0,0,0.02)] space-y-6">
          <div className="space-y-3">
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">Subtotal</span>
              <span className="font-semibold text-[var(--sf-blue)]">{formatCurrency(subtotal)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-gray-500">VAT (12%)</span>
              <span className="font-semibold text-[var(--sf-blue)]">{formatCurrency(tax)}</span>
            </div>
            <div className="flex justify-between text-sm text-green-600">
              <div className="flex items-center gap-1 cursor-pointer hover:underline">
                <Tag size={14} />
                <span>Discount</span>
              </div>
              <span className="font-semibold">-{formatCurrency(discount)}</span>
            </div>
            <div className="pt-4 border-t flex justify-between items-end">
              <div>
                <p className="text-[10px] uppercase tracking-widest text-gray-400 font-bold">Payable Amount</p>
                <p className="text-3xl font-black text-[var(--sf-blue)]">{formatCurrency(total)}</p>
              </div>
              <div className="flex gap-1">
                <div className="w-2 h-2 rounded-full bg-green-500" />
                <div className="w-2 h-2 rounded-full bg-green-200" />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              { icon: Banknote, label: 'Cash', color: 'bg-green-600' },
              { icon: CreditCard, label: 'Card', color: 'bg-blue-600' },
              { icon: Smartphone, label: 'M-Pesa', color: 'bg-emerald-500' }
            ].map(method => (
              <button 
                key={method.label}
                className={cn(
                  "flex flex-col items-center gap-2 p-3 rounded-2xl transition-all hover:scale-[1.02] active:scale-95 text-white",
                  method.color
                )}
              >
                <method.icon size={20} />
                <span className="text-[10px] font-bold uppercase tracking-wider">{method.label}</span>
              </button>
            ))}
          </div>

          <button 
            disabled={cart.length === 0}
            className="w-full bg-[var(--sf-orange)] hover:bg-[#d95316] text-white font-black py-5 rounded-2xl shadow-xl shadow-orange-500/20 transition-all disabled:opacity-50 disabled:shadow-none uppercase tracking-widest text-sm flex items-center justify-center gap-3 group"
          >
            Complete Transaction
            <Plus size={20} className="group-hover:rotate-90 transition-transform" />
          </button>
        </div>
      </aside>
    </div>
  )
}
