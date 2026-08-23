import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Building2, LayoutDashboard, LogOut, ChevronRight } from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { cn } from '@/lib/utils'

const NAV = [
  { to: '/superadmin',          label: 'Overview',  icon: LayoutDashboard, end: true },
  { to: '/superadmin/tenants',  label: 'Tenants',   icon: Building2 },
]

export default function SuperAdminLayout() {
  const navigate  = useNavigate()
  const { logout } = useAuthStore()

  const handleLogout = () => { logout(); navigate('/login', { replace: true }) }

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-gray-950 text-white">
      {/* Sidebar */}
      <aside className="w-56 shrink-0 bg-gray-900 border-r border-gray-800 flex flex-col">
        <div className="px-5 py-5 border-b border-gray-800">
          <p className="text-[10px] font-bold text-gray-500 uppercase tracking-widest mb-0.5">IntMax POS</p>
          <p className="text-sm font-bold text-white">Super Admin</p>
        </div>

        <nav className="flex-1 px-3 py-4 flex flex-col gap-1">
          {NAV.map(n => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) => cn(
                'flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium transition-all',
                isActive
                  ? 'bg-orange-500 text-white'
                  : 'text-gray-400 hover:bg-gray-800 hover:text-white'
              )}
            >
              <n.icon size={15} className="shrink-0" />
              {n.label}
            </NavLink>
          ))}
        </nav>

        <div className="px-3 py-4 border-t border-gray-800">
          <button
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm font-medium text-gray-400 hover:bg-gray-800 hover:text-red-400 transition-all"
          >
            <LogOut size={15} className="shrink-0" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <div className="flex-1 overflow-auto bg-gray-950">
        {/* Breadcrumb bar */}
        <header className="h-14 bg-gray-900 border-b border-gray-800 flex items-center px-6 gap-2 shrink-0 sticky top-0 z-10">
          <span className="text-xs text-gray-500">IntMax POS</span>
          <ChevronRight size={12} className="text-gray-600" />
          <span className="text-xs font-semibold text-gray-300">Super Admin</span>
        </header>
        <main className="p-6">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
