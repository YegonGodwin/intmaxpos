import { Outlet, useLocation } from 'react-router-dom'
import Sidebar from './Sidebar'
import Header from './Header'

// Pages that need full-bleed layout (no padding, no scroll)
const FULL_BLEED = ['/pos', '/orders', '/stock-transfer']

export default function AppShell() {
  const { pathname } = useLocation()
  const isFullBleed = FULL_BLEED.includes(pathname)

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[var(--sf-bg)]">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden h-screen">
        <Header />
        <main className={isFullBleed ? 'flex-1 overflow-hidden' : 'flex-1 p-6 overflow-auto'}>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
