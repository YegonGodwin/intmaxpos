import { useState, useMemo } from 'react'
import { 
  Search, 
  Plus, 
  UserPlus, 
  Mail, 
  Phone, 
  Trophy, 
  ShoppingBag, 
  ChevronRight,
  Filter,
  Star
} from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'
import type { Customer } from '@/types'

// Mock Data
const MOCK_CUSTOMERS: Customer[] = [
  { id: '1', name: 'Alice Johnson', email: 'alice@example.com', phone: '0912-345-6789', totalOrders: 12, totalSpent: 15450.50 },
  { id: '2', name: 'Bob Smith', email: 'bob.smith@gmail.com', phone: '0918-765-4321', totalOrders: 5, totalSpent: 4200.00 },
  { id: '3', name: 'Charlie Brown', email: 'charlie.b@outlook.com', phone: '0922-111-2222', totalOrders: 28, totalSpent: 45900.75 },
  { id: '4', name: 'Diana Prince', email: 'diana@themyscira.com', phone: '0999-888-7777', totalOrders: 2, totalSpent: 850.00 },
  { id: '5', name: 'Ethan Hunt', email: 'ethan.h@imf.gov', phone: '0900-007-1234', totalOrders: 15, totalSpent: 12200.25 },
]

export default function CustomersPage() {
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)

  const filteredCustomers = useMemo(() => {
    return MOCK_CUSTOMERS.filter(c => 
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.email?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.phone?.includes(searchQuery)
    )
  }, [searchQuery])

  return (
    <div className="flex h-[calc(100vh-64px)] overflow-hidden bg-[var(--sf-bg)]">
      {/* Left: Customer List */}
      <div className="flex-1 flex flex-col min-w-0 p-4 lg:p-6 gap-6 overflow-hidden">
        <div className="flex flex-col lg:flex-row gap-4 justify-between items-start lg:items-center">
          <div>
            <h1 className="text-2xl font-black text-[var(--sf-blue)] tracking-tight">Customer Directory</h1>
            <p className="text-xs text-gray-500 font-medium">Manage relationships and loyalty programs</p>
          </div>
          <button className="flex items-center gap-2 bg-[var(--sf-orange)] hover:bg-[#d95316] text-white font-bold px-5 py-2.5 rounded-xl shadow-lg shadow-orange-500/20 transition-all text-sm">
            <UserPlus size={18} />
            Add Customer
          </button>
        </div>

        {/* Search & Filter */}
        <div className="flex gap-4">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
            <input
              type="text"
              placeholder="Search by name, email, or phone..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-11 pr-4 py-3 bg-white border-none rounded-2xl shadow-sm focus:ring-2 focus:ring-[var(--sf-orange)]/20 outline-none text-sm"
            />
          </div>
          <button className="p-3 bg-white text-gray-400 rounded-2xl shadow-sm hover:bg-gray-50 transition-all border border-transparent hover:border-gray-100">
            <Filter size={18} />
          </button>
        </div>

        {/* Grid */}
        <div className="flex-1 overflow-y-auto pr-2 scrollbar-thin scrollbar-thumb-gray-200">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredCustomers.map(customer => (
              <button
                key={customer.id}
                onClick={() => setSelectedCustomer(customer)}
                className={cn(
                  "flex flex-col text-left p-6 rounded-[2rem] transition-all group relative overflow-hidden border-2",
                  selectedCustomer?.id === customer.id 
                    ? "bg-white border-[var(--sf-orange)] shadow-xl shadow-orange-500/5" 
                    : "bg-white border-transparent shadow-sm hover:shadow-md hover:border-gray-100"
                )}
              >
                {/* VIP Badge for high spenders */}
                {customer.totalSpent > 20000 && (
                  <div className="absolute top-4 right-4 bg-orange-100 text-[var(--sf-orange)] p-2 rounded-xl">
                    <Star size={14} fill="currentColor" />
                  </div>
                )}

                <div className="flex items-center gap-4 mb-6">
                  <div className="w-14 h-14 rounded-2xl bg-[var(--sf-blue)] flex items-center justify-center text-white font-black text-xl shadow-lg shadow-blue-900/20">
                    {customer.name[0]}
                  </div>
                  <div>
                    <h3 className="font-bold text-[var(--sf-blue)] line-clamp-1">{customer.name}</h3>
                    <p className="text-xs text-gray-400 font-medium">Customer ID: #{customer.id}000</p>
                  </div>
                </div>

                <div className="space-y-3 mb-6">
                  <div className="flex items-center gap-2 text-xs text-gray-500 font-medium">
                    <Mail size={14} className="text-gray-300" />
                    <span className="truncate">{customer.email || 'No email provided'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-gray-500 font-medium">
                    <Phone size={14} className="text-gray-300" />
                    <span>{customer.phone || 'No phone provided'}</span>
                  </div>
                </div>

                <div className="mt-auto grid grid-cols-2 gap-2">
                  <div className="bg-gray-50 p-3 rounded-2xl">
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mb-1">Orders</p>
                    <p className="text-sm font-black text-[var(--sf-blue)]">{customer.totalOrders}</p>
                  </div>
                  <div className="bg-gray-50 p-3 rounded-2xl">
                    <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest mb-1">Spent</p>
                    <p className="text-sm font-black text-[var(--sf-orange)]">{formatCurrency(customer.totalSpent)}</p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Right: Customer Detail Sidebar */}
      <aside className={cn(
        "w-full max-w-sm xl:max-w-md bg-white flex flex-col shadow-2xl z-10 transition-transform duration-300",
        !selectedCustomer && "translate-x-full absolute right-0 inset-y-0"
      )}>
        {selectedCustomer ? (
          <>
            <div className="p-8 border-b flex items-center justify-between">
              <h2 className="text-xl font-black text-[var(--sf-blue)]">Customer Profile</h2>
              <button 
                onClick={() => setSelectedCustomer(null)}
                className="text-gray-400 hover:text-gray-600 p-2 hover:bg-gray-100 rounded-xl transition-all"
              >
                <ChevronRight />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-8 space-y-8 scrollbar-thin scrollbar-thumb-gray-200">
              {/* Profile Card */}
              <div className="text-center">
                <div className="w-24 h-24 rounded-3xl bg-gray-50 mx-auto flex items-center justify-center text-[var(--sf-blue)] font-black text-3xl shadow-inner mb-4">
                  {selectedCustomer.name[0]}
                </div>
                <h3 className="text-2xl font-black text-[var(--sf-blue)]">{selectedCustomer.name}</h3>
                <p className="text-sm text-gray-400 font-medium mt-1">Since May 2024</p>
              </div>

              {/* Loyalty Program */}
              <div className="bg-[var(--sf-blue)] rounded-[2.5rem] p-6 text-white relative overflow-hidden shadow-xl shadow-blue-900/20">
                <div className="absolute -right-4 -bottom-4 opacity-10 rotate-12">
                  <Trophy size={120} />
                </div>
                <div className="flex items-center gap-3 mb-4">
                  <div className="p-2 bg-white/10 rounded-xl">
                    <Trophy size={20} className="text-[var(--sf-orange)]" />
                  </div>
                  <span className="text-sm font-bold uppercase tracking-widest opacity-60">Loyalty Points</span>
                </div>
                <div className="flex items-baseline gap-2">
                  <span className="text-4xl font-black">2,450</span>
                  <span className="text-xs font-bold opacity-60">PTS</span>
                </div>
                <div className="mt-6 space-y-2">
                  <div className="flex justify-between text-[10px] font-bold uppercase tracking-widest opacity-60">
                    <span>Silver Member</span>
                    <span>75% to Gold</span>
                  </div>
                  <div className="h-2 bg-white/10 rounded-full overflow-hidden">
                    <div className="h-full bg-[var(--sf-orange)] w-[75%] rounded-full" />
                  </div>
                </div>
              </div>

              {/* Stats Grid */}
              <div className="grid grid-cols-2 gap-4">
                <div className="p-5 bg-gray-50 rounded-[2rem] border border-gray-100">
                  <div className="p-2 bg-white w-fit rounded-xl mb-3 shadow-sm">
                    <ShoppingBag size={16} className="text-blue-600" />
                  </div>
                  <p className="text-[10px] text-gray-400 font-black uppercase tracking-widest mb-1">Average Order</p>
                  <p className="text-lg font-black text-[var(--sf-blue)]">
                    {formatCurrency(selectedCustomer.totalSpent / selectedCustomer.totalOrders)}
                  </p>
                </div>
                <div className="p-5 bg-gray-50 rounded-[2rem] border border-gray-100">
                  <div className="p-2 bg-white w-fit rounded-xl mb-3 shadow-sm">
                    <Trophy size={16} className="text-orange-600" />
                  </div>
                  <p className="text-[10px] text-gray-400 font-black uppercase tracking-widest mb-1">Top Category</p>
                  <p className="text-lg font-black text-[var(--sf-blue)]">Beverages</p>
                </div>
              </div>

              {/* Recent Activity */}
              <div className="space-y-4">
                <h4 className="text-xs font-black text-gray-400 uppercase tracking-widest flex items-center justify-between">
                  Recent Activity
                  <span className="text-[var(--sf-orange)] cursor-pointer hover:underline">View All</span>
                </h4>
                {[
                  { date: 'Today, 10:30 AM', action: 'Purchased 3 items', amount: 1250.50 },
                  { date: 'Yesterday, 4:20 PM', action: 'Refunded 1 item', amount: -450.00 },
                  { date: 'May 17, 2026', action: 'Purchased 5 items', amount: 3200.00 },
                ].map((act, i) => (
                  <div key={i} className="flex items-center gap-4 p-4 hover:bg-gray-50 rounded-2xl transition-all cursor-pointer group">
                    <div className={cn(
                      "w-10 h-10 rounded-xl flex items-center justify-center transition-colors",
                      act.amount > 0 ? "bg-green-50 text-green-600 group-hover:bg-green-100" : "bg-red-50 text-red-600 group-hover:bg-red-100"
                    )}>
                      <ShoppingBag size={18} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-[var(--sf-blue)] truncate">{act.action}</p>
                      <p className="text-[10px] text-gray-400 font-bold uppercase">{act.date}</p>
                    </div>
                    <span className={cn(
                      "text-xs font-black",
                      act.amount > 0 ? "text-[var(--sf-blue)]" : "text-red-600"
                    )}>
                      {act.amount > 0 ? '+' : ''}{formatCurrency(act.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-8 bg-gray-50 border-t grid grid-cols-2 gap-4">
              <button className="flex items-center justify-center gap-2 bg-white border border-gray-200 hover:bg-gray-100 text-[var(--sf-blue)] font-bold py-4 rounded-2xl transition-all text-xs">
                Edit Profile
              </button>
              <button className="flex items-center justify-center gap-2 bg-[var(--sf-blue)] hover:bg-[#1a1e4a] text-white font-bold py-4 rounded-2xl transition-all shadow-lg shadow-blue-900/10 text-xs">
                Create Order
                <Plus size={16} />
              </button>
            </div>
          </>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-gray-400 gap-4 opacity-50">
            <div className="w-20 h-20 bg-gray-50 rounded-[2.5rem] flex items-center justify-center">
              <Star size={40} strokeWidth={1.5} />
            </div>
            <p className="text-sm font-bold text-center px-16">Select a customer to view their profile and loyalty status</p>
          </div>
        )}
      </aside>
    </div>
  )
}
