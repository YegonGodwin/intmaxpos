import { useLocation } from 'react-router-dom'
import { Bell } from 'lucide-react'
import { useAuthStore } from '@/store/authStore'

const PAGE_TITLES: Record<string, string> = {
  '/dashboard':      'Dashboard',
  '/pos':            'Point of Sale',
  '/orders':         'Orders',
  '/inventory':      'Inventory',
  '/stock-transfer': 'Stock Transfer',
  '/customers':      'Customers',
  '/suppliers':      'Suppliers',
  '/reports':        'Reports',
  '/settings':       'Settings',
}

const ROLE_BADGE: Record<string, { label: string; color: string }> = {
  admin:   { label: 'Admin',         color: 'bg-purple-100 text-purple-700' },
  manager: { label: 'Store Manager', color: 'bg-blue-100   text-blue-700'   },
  cashier: { label: 'Sales Attendant',color: 'bg-gray-100  text-gray-600'   },
}

export default function Header() {
  const { pathname } = useLocation()
  const { user }     = useAuthStore()
  const title        = PAGE_TITLES[pathname] ?? 'IntMax POS'
  const badge        = user ? ROLE_BADGE[user.role] : null

  return (
    <header className="h-16 bg-white border-b border-gray-100 flex items-center justify-between px-6 shrink-0 sticky top-0 z-30">
      <h1 className="text-[var(--sf-text)] font-semibold text-base">{title}</h1>

      <div className="flex items-center gap-3">
        <button className="p-2 rounded-lg hover:bg-gray-100 transition-colors" aria-label="Notifications">
          <Bell size={18} className="text-gray-400" />
        </button>

        {user && (
          <div className="flex items-center gap-2.5">
            {badge && (
              <span className={`hidden lg:inline-flex text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider ${badge.color}`}>
                {badge.label}
              </span>
            )}
            <div className="flex items-center gap-2 pl-2 border-l border-gray-100">
              <div className="w-8 h-8 rounded-lg bg-[var(--sf-blue)] flex items-center justify-center text-white font-bold text-sm">
                {user.name[0].toUpperCase()}
              </div>
              <span className="text-sm font-medium text-[var(--sf-text)] hidden lg:block">{user.name}</span>
            </div>
          </div>
        )}
      </div>
    </header>
  )
}
