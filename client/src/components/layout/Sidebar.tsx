import { NavLink, useNavigate } from 'react-router-dom'
import {
  ShoppingCart, ClipboardList, Package, ArrowLeftRight,
  Users, Truck, BarChart2, Settings, LogOut,
} from 'lucide-react'
import { useAuthStore, canAccess } from '@/store/authStore'
import { cn } from '@/lib/utils'

// ─── Nav groups ───────────────────────────────────────────────────────────────
const NAV_GROUPS = [
  {
    label: 'Sales',
    items: [
      { to: '/pos',    icon: ShoppingCart,  label: 'POS'    },
      { to: '/orders', icon: ClipboardList, label: 'Orders' },
    ],
  },
  {
    label: 'Inventory',
    items: [
      { to: '/inventory',      icon: Package,         label: 'Inventory'      },
      { to: '/stock-transfer', icon: ArrowLeftRight,  label: 'Stock Transfer' },
    ],
  },
  {
    label: 'People',
    items: [
      { to: '/customers', icon: Users, label: 'Customers' },
      { to: '/suppliers', icon: Truck, label: 'Suppliers'  },
    ],
  },
  {
    label: 'Business',
    items: [
      { to: '/reports',  icon: BarChart2, label: 'Reports'  },
      { to: '/settings', icon: Settings,  label: 'Settings' },
    ],
  },
]

const ROLE_LABEL: Record<string, string> = {
  admin:   'Administrator',
  manager: 'Store Manager',
  cashier: 'Sales Attendant',
}

export default function Sidebar() {
  const { user, logout } = useAuthStore()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <aside className="w-20 lg:w-56 bg-[var(--sf-blue)] min-h-screen flex flex-col shrink-0">

      {/* Logo */}
      <div className="h-20 flex items-center justify-center lg:justify-start px-4 border-b border-white/5">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center p-1.5 shadow-lg shadow-blue-900/20 shrink-0">
            <img src="/logo.png" alt="IntMax Logo" className="w-full h-full object-contain" />
          </div>
          <div className="hidden lg:block">
            <h1 className="text-white font-black text-lg leading-tight tracking-tighter">
              IntMax <span className="text-[var(--sf-orange)]">POS</span>
            </h1>
            <p className="text-[10px] text-white/40 font-bold uppercase tracking-widest">Enterprise</p>
          </div>
        </div>
      </div>

      {/* Nav groups */}
      <nav className="flex-1 py-4 overflow-y-auto flex flex-col gap-4 px-2">
        {NAV_GROUPS.map(group => {
          const visibleItems = group.items.filter(item =>
            user ? canAccess(user.role, item.to) : false
          )
          if (visibleItems.length === 0) return null

          return (
            <div key={group.label}>
              {/* Group label — only visible on expanded sidebar */}
              <p className="hidden lg:block text-[9px] font-black text-white/25 uppercase tracking-widest px-3 mb-1">
                {group.label}
              </p>
              <div className="flex flex-col gap-0.5">
                {visibleItems.map(({ to, icon: Icon, label }) => (
                  <NavLink
                    key={to}
                    to={to}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors text-sm font-medium',
                        isActive
                          ? 'bg-[var(--sf-orange)] text-white'
                          : 'text-white/60 hover:text-white hover:bg-white/10'
                      )
                    }
                  >
                    <Icon size={18} className="shrink-0" />
                    <span className="hidden lg:block">{label}</span>
                  </NavLink>
                ))}
              </div>
            </div>
          )
        })}
      </nav>

      {/* User info + logout */}
      {user && (
        <div className="px-3 pb-4 border-t border-white/5 pt-3">
          <div className="flex items-center gap-3 px-2 py-2 mb-1">
            <div className="w-8 h-8 rounded-lg bg-[var(--sf-orange)] flex items-center justify-center text-white font-bold text-sm shrink-0">
              {user.name[0].toUpperCase()}
            </div>
            <div className="hidden lg:block min-w-0">
              <p className="text-white text-xs font-semibold truncate">{user.name}</p>
              <p className="text-white/40 text-[10px] font-medium">{ROLE_LABEL[user.role]}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors text-sm"
          >
            <LogOut size={18} className="shrink-0" />
            <span className="hidden lg:block">Sign Out</span>
          </button>
        </div>
      )}
    </aside>
  )
}
