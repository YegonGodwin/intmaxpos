import { useState } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import Sidebar from './Sidebar'
import Header from './Header'

const FULL_BLEED = ['/pos', '/orders', '/stock-transfer']

export default function AppShell() {
  const { pathname } = useLocation()
  const isFullBleed = FULL_BLEED.includes(pathname)
  const [sidebarOpen, setSidebarOpen] = useState(false)

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[var(--sf-bg)]">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <div className="flex-1 flex flex-col min-w-0 overflow-hidden h-screen">
        <Header onMenuClick={() => setSidebarOpen(prev => !prev)} />
        <main className={isFullBleed ? 'flex-1 overflow-hidden' : 'flex-1 p-3 sm:p-6 overflow-auto'}>
          <Outlet />
        </main>
      </div>
    </div>
  )
}
