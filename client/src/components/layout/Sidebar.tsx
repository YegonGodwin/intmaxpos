import { NavLink } from 'react-router-dom'
import {
  ShoppingCart,
  Package,
  ClipboardList,
  Users,
  BarChart2,
  Settings,
} from 'lucide-react'

const navItems = [
  { to: '/pos', icon: ShoppingCart, label: 'POS' },
  { to: '/orders', icon: ClipboardList, label: 'Orders' },
  { to: '/products', icon: Package, label: 'Products' },
  { to: '/customers', icon: Users, label: 'Customers' },
  { to: '/reports', icon: BarChart2, label: 'Reports' },
  { to: '/settings', icon: Settings, label: 'Settings' },
]

export default function Sidebar() {
  return (
    <aside className="w-20 lg:w-56 bg-[var(--sf-blue)] min-h-screen flex flex-col shrink-0">
      {/* Logo */}
      <div className="h-16 flex items-center justify-center lg:justify-start px-4 border-b border-white/10">
        <span className="text-[var(--sf-orange)] font-semibold text-lg hidden lg:block">
          IntMax POS
        </span>
        <span className="text-[var(--sf-orange)] font-bold text-xl lg:hidden">I</span>
      </div>

      {/* Nav */}
      <nav className="flex-1 py-4 flex flex-col gap-1 px-2">
        {navItems.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-lg transition-colors text-sm font-medium
              ${isActive
                ? 'bg-[var(--sf-orange)] text-white'
                : 'text-white/60 hover:text-white hover:bg-white/10'
              }`
            }
          >
            <Icon size={20} className="shrink-0" />
            <span className="hidden lg:block">{label}</span>
          </NavLink>
        ))}
      </nav>
    </aside>
  )
}
