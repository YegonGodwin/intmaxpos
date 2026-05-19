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
      <div className="h-20 flex items-center justify-center lg:justify-start px-4 border-b border-white/5">
        <div className="flex items-center gap-3 group cursor-pointer">
          <div className="w-10 h-10 bg-white rounded-xl flex items-center justify-center p-1.5 shadow-lg shadow-blue-900/20 transition-transform group-hover:scale-105">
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
