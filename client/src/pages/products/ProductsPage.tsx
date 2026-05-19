import { useState, useMemo } from 'react'
import { 
  Search, 
  Plus, 
  Filter, 
  MoreVertical, 
  Edit, 
  Trash2, 
  AlertTriangle,
  ArrowUpRight,
  Layers,
  Archive,
  CheckCircle2
} from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'
import type { Product } from '@/types'

// Mock Data
const MOCK_PRODUCTS: Product[] = [
  { id: '1', name: 'Fresh Milk 1L', price: 155, category: 'Dairy', stock: 24 },
  { id: '2', name: 'Whole Wheat Bread', price: 65, category: 'Bakery', stock: 5 },
  { id: '3', name: 'Organic Eggs (12pcs)', price: 210, category: 'Dairy', stock: 0 },
  { id: '4', name: 'Cooking Oil 2L', price: 450, category: 'Pantry', stock: 8 },
  { id: '5', name: 'Arabica Coffee 500g', price: 850, category: 'Beverages', stock: 15 },
  { id: '6', name: 'Premium Rice 5kg', price: 320, category: 'Pantry', stock: 30 },
  { id: '7', name: 'Canned Tuna 180g', price: 45, category: 'Canned Goods', stock: 50 },
  { id: '8', name: 'Apple Juice 1.5L', price: 125, category: 'Beverages', stock: 2 },
]

export default function ProductsPage() {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')

  const categories = ['All', ...Array.from(new Set(MOCK_PRODUCTS.map(p => p.category)))]

  const filteredProducts = useMemo(() => {
    return MOCK_PRODUCTS.filter(p => {
      const matchesSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase())
      const matchesCategory = selectedCategory === 'All' || p.category === selectedCategory
      return matchesSearch && matchesCategory
    })
  }, [searchQuery, selectedCategory])

  const stats = useMemo(() => {
    return {
      total: MOCK_PRODUCTS.length,
      lowStock: MOCK_PRODUCTS.filter(p => p.stock > 0 && p.stock <= 10).length,
      outOfStock: MOCK_PRODUCTS.filter(p => p.stock === 0).length,
      totalValue: MOCK_PRODUCTS.reduce((acc, p) => acc + (p.price * p.stock), 0)
    }
  }, [])

  return (
    <div className="p-4 lg:p-8 space-y-8 bg-[var(--sf-bg)] min-h-full">
      {/* Header */}
      <div className="flex flex-col lg:flex-row gap-4 justify-between items-start lg:items-center">
        <div>
          <h1 className="text-3xl font-black text-[var(--sf-blue)] tracking-tight">Inventory Management</h1>
          <p className="text-sm text-gray-500 font-medium">Manage and track your product stock levels</p>
        </div>
        <button className="flex items-center gap-2 bg-[var(--sf-orange)] hover:bg-[#d95316] text-white font-bold px-6 py-3 rounded-2xl shadow-lg shadow-orange-500/20 transition-all">
          <Plus size={20} />
          Add New Product
        </button>
      </div>

      {/* Stats Dashboard */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          { label: 'Total Products', value: stats.total, icon: Layers, color: 'text-blue-600', bg: 'bg-blue-50' },
          { label: 'Low Stock', value: stats.lowStock, icon: AlertTriangle, color: 'text-orange-600', bg: 'bg-orange-50' },
          { label: 'Out of Stock', value: stats.outOfStock, icon: Archive, color: 'text-red-600', bg: 'bg-red-50' },
          { label: 'Inventory Value', value: formatCurrency(stats.totalValue), icon: CheckCircle2, color: 'text-green-600', bg: 'bg-green-50' }
        ].map((stat, i) => (
          <div key={i} className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 flex items-center justify-between group hover:shadow-md transition-all">
            <div className="space-y-1">
              <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">{stat.label}</p>
              <p className="text-2xl font-black text-[var(--sf-blue)]">{stat.value}</p>
            </div>
            <div className={cn("p-3 rounded-2xl transition-transform group-hover:scale-110", stat.bg, stat.color)}>
              <stat.icon size={24} />
            </div>
          </div>
        ))}
      </div>

      {/* Main Table Area */}
      <div className="bg-white rounded-[2.5rem] shadow-sm border border-gray-100 overflow-hidden flex flex-col">
        {/* Controls */}
        <div className="p-6 border-b flex flex-col md:flex-row gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
            <input
              type="text"
              placeholder="Search products..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-[var(--sf-orange)]/20 outline-none"
            />
          </div>
          <div className="flex gap-2 overflow-x-auto pb-2 md:pb-0 scrollbar-hide">
            {categories.map(cat => (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={cn(
                  "px-6 py-2.5 rounded-xl text-sm font-bold transition-all whitespace-nowrap",
                  selectedCategory === cat
                    ? "bg-[var(--sf-blue)] text-white"
                    : "bg-gray-50 text-gray-400 hover:bg-gray-100"
                )}
              >
                {cat}
              </button>
            ))}
            <button className="p-3 bg-gray-50 text-gray-400 rounded-xl hover:bg-gray-100 transition-all">
              <Filter size={20} />
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead className="bg-gray-50/50">
              <tr>
                <th className="px-8 py-5 text-xs font-bold text-gray-400 uppercase tracking-widest">Product Information</th>
                <th className="px-8 py-5 text-xs font-bold text-gray-400 uppercase tracking-widest">Category</th>
                <th className="px-8 py-5 text-xs font-bold text-gray-400 uppercase tracking-widest">Price</th>
                <th className="px-8 py-5 text-xs font-bold text-gray-400 uppercase tracking-widest">Stock Level</th>
                <th className="px-8 py-5 text-xs font-bold text-gray-400 uppercase tracking-widest">Status</th>
                <th className="px-8 py-5 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filteredProducts.map(product => {
                const isOut = product.stock === 0
                const isLow = product.stock > 0 && product.stock <= 10
                
                return (
                  <tr key={product.id} className="group hover:bg-gray-50/50 transition-all">
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-2xl bg-gray-100 flex items-center justify-center text-[var(--sf-blue)] font-bold shadow-inner">
                          {product.name[0]}
                        </div>
                        <div>
                          <p className="font-bold text-[var(--sf-blue)] group-hover:text-[var(--sf-orange)] transition-colors">{product.name}</p>
                          <p className="text-xs text-gray-400 font-medium">SKU: INT-{product.id}000</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <span className="text-sm font-semibold text-gray-600 px-3 py-1 bg-gray-100 rounded-lg">
                        {product.category}
                      </span>
                    </td>
                    <td className="px-8 py-6 font-black text-[var(--sf-blue)]">
                      {formatCurrency(product.price)}
                    </td>
                    <td className="px-8 py-6">
                      <div className="space-y-2">
                        <div className="flex justify-between text-[10px] font-black uppercase tracking-widest mb-1">
                          <span className={cn(isOut ? "text-red-600" : isLow ? "text-orange-600" : "text-green-600")}>
                            {product.stock} units
                          </span>
                        </div>
                        <div className="w-32 h-2 bg-gray-100 rounded-full overflow-hidden">
                          <div 
                            className={cn(
                              "h-full rounded-full transition-all duration-500",
                              isOut ? "bg-red-500 w-0" : isLow ? "bg-orange-500 w-1/3" : "bg-green-500 w-full"
                            )}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <span className={cn(
                        "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-wider shadow-sm",
                        isOut ? "bg-red-100 text-red-700" : 
                        isLow ? "bg-orange-100 text-orange-700" : 
                        "bg-green-100 text-green-700"
                      )}>
                        {isOut ? "Out of Stock" : isLow ? "Low Stock" : "In Stock"}
                      </span>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex items-center justify-center gap-2">
                        <button className="p-2 text-gray-400 hover:text-[var(--sf-blue)] hover:bg-blue-50 rounded-xl transition-all">
                          <Edit size={18} />
                        </button>
                        <button className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all">
                          <Trash2 size={18} />
                        </button>
                        <button className="p-2 text-gray-400 hover:text-[var(--sf-orange)] hover:bg-orange-50 rounded-xl transition-all">
                          <MoreVertical size={18} />
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        
        <div className="p-6 bg-gray-50 border-t flex justify-between items-center">
          <p className="text-sm font-bold text-gray-400">
            Showing <span className="text-[var(--sf-blue)]">{filteredProducts.length}</span> of {MOCK_PRODUCTS.length} products
          </p>
          <div className="flex gap-3">
            <button className="flex items-center gap-2 bg-white text-gray-600 font-bold px-4 py-2 rounded-xl border border-gray-200 hover:bg-gray-50 transition-all text-xs">
              Inventory Report
              <ArrowUpRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
