import { useLocation } from 'react-router-dom'
import { Bell, User } from 'lucide-react'

const pageTitles: Record<string, string> = {
  '/pos': 'Point of Sale',
  '/orders': 'Orders',
  '/products': 'Products',
  '/customers': 'Customers',
  '/reports': 'Reports',
  '/settings': 'Settings',
}

export default function Header() {
  const { pathname } = useLocation()
  const title = pageTitles[pathname] ?? 'IntMax POS'

  return (
    <header className="h-16 bg-[var(--sf-white)] border-b border-gray-200 flex items-center justify-between px-6 shrink-0">
      <h1 className="text-[var(--sf-text)] font-semibold text-lg">{title}</h1>
      <div className="flex items-center gap-3">
        <button className="p-2 rounded-lg hover:bg-gray-100 transition-colors" aria-label="Notifications">
          <Bell size={20} className="text-gray-500" />
        </button>
        <button className="flex items-center gap-2 p-2 rounded-lg hover:bg-gray-100 transition-colors" aria-label="User menu">
          <div className="w-8 h-8 rounded-full bg-[var(--sf-blue)] flex items-center justify-center">
            <User size={16} className="text-white" />
          </div>
          <span className="text-sm font-medium text-[var(--sf-text)] hidden lg:block">Cashier</span>
        </button>
      </div>
    </header>
  )
}
