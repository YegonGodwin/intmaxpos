import { NavLink, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard, ShoppingCart, ClipboardList, Package, ArrowLeftRight,
  Users, Truck, Building2, BarChart2, Settings, LogOut,
} from 'lucide-react'
import { useAuthStore, canAccess } from '@/store/authStore'
import { cn } from '@/lib/utils'

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { to: '/dashboard', icon: LayoutDashboard, label: 'Dashboard' },
    ],
  },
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
      { to: '/inventory',      icon: Package,        label: 'Inventory'      },
      { to: '/branches',       icon: Building2,      label: 'Branches'       },
      { to: '/stock-transfer', icon: ArrowLeftRight, label: 'Stock Transfer' },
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

interface SidebarProps {
  open: boolean
  onClose: () => void
}

export default function Sidebar({ open, onClose }: SidebarProps) {
  const { user, logout } = useAuthStore()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <aside
      className={cn(
        // Base: fixed drawer on mobile, static on lg+
        'fixed lg:static inset-y-0 left-0 z-40',
        'w-56 bg-[var(--sf-blue)] h-screen flex flex-col shrink-0 overflow-hidden',
        'transition-transform duration-200 ease-in-out',
        // Mobile: slide in/out; lg: always visible
        open ? 'translate-x-0' : '-translate-x-full lg:translate-x-0',
        // On lg, collapse to icon-only width
        'lg:w-20 xl:w-56'
      )}
    >
      {/* Logo */}
      <div className="h-20 flex items-center justify-center px-4 border-b border-white/5">
        <img src="/poslogo.png" alt="IntMax POS" className="h-12 w-auto object-contain" />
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
              <p className="hidden xl:block text-[9px] font-black text-white/25 uppercase tracking-widest px-3 mb-1">
                {group.label}
              </p>
              <div className="flex flex-col gap-0.5">
                {visibleItems.map(({ to, icon: Icon, label }) => (
                  <NavLink
                    key={to}
                    to={to}
                    onClick={onClose}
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
                    {/* Always show label on mobile drawer; icon-only on lg, full on xl */}
                    <span className="block lg:hidden xl:block">{label}</span>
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
            <div className="block lg:hidden xl:block min-w-0">
              <p className="text-white text-xs font-semibold truncate">{user.name}</p>
              <p className="text-white/40 text-[10px] font-medium">{ROLE_LABEL[user.role]}</p>
            </div>
          </div>
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-white/50 hover:text-white hover:bg-white/10 transition-colors text-sm"
          >
            <LogOut size={18} className="shrink-0" />
            <span className="block lg:hidden xl:block">Sign Out</span>
          </button>
        </div>
      )}
    </aside>
  )
}
