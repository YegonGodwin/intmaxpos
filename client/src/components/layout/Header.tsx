import { useState, useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Bell, ChevronDown, LogOut, Settings, Monitor,
  AlertTriangle, Sparkles, MapPin, Menu,
  Wifi, WifiOff, RefreshCw, Database
} from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { useNotificationStore } from '@/store/notificationStore'
import { useTenantStore } from '@/store/tenantStore'
import { useOfflineStore } from '@/store/offlineStore'
import { useOfflineSync } from '@/hooks/useOfflineSync'
import OfflineSyncModal from '@/components/pos/OfflineSyncModal'
import type { Branch } from '@/types'
import { cn } from '@/lib/utils'
import api from '@/lib/api'

const PAGE_TITLES: Record<string, string> = {
  '/dashboard':      'Dashboard',
  '/pos':            'Point of Sale',
  '/orders':         'Orders',
  '/inventory':      'Inventory',
  '/stock-transfer': 'Stock Transfer',
  '/customers':      'Customers',
  '/suppliers':      'Suppliers',
  '/branches':       'Branches',
  '/reports':        'Reports',
  '/settings':       'Settings',
}

const ROLE_BADGE: Record<string, { label: string; color: string }> = {
  admin:   { label: 'Admin',         color: 'bg-purple-100 text-purple-700' },
  manager: { label: 'Store Manager', color: 'bg-blue-100   text-blue-700'   },
  cashier: { label: 'Sales Attendant',color: 'bg-gray-100  text-gray-600'   },
}

export default function Header({ onMenuClick }: { onMenuClick: () => void }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { user, logout, activeBranchId, activeBranchName, setActiveBranch } = useAuthStore()
  const { notifications, fetchNotifications, markAsRead, markAllAsRead, unreadCount } = useNotificationStore()
  const { isOnline, pendingCount, isSyncing } = useOfflineStore()
  useOfflineSync()
  const tenantConfig = useTenantStore((s) => s.config)

  const title = PAGE_TITLES[pathname] ?? 'IntMax POS'
  const badge = user ? ROLE_BADGE[user.role] : null

  // Dropdown Open States
  const [isNotifOpen, setIsNotifOpen] = useState(false)
  const [isProfileOpen, setIsProfileOpen] = useState(false)
  const [showOfflineModal, setShowOfflineModal] = useState(false)

  // Refs for click outside detection
  const notifRef = useRef<HTMLDivElement>(null)
  const profileRef = useRef<HTMLDivElement>(null)

  // Global Compact Mode State
  const [isCompact, setIsCompact] = useState(() => {
    return localStorage.getItem('intmax-compact') === 'true'
  })

  // Branches list for Admin context switcher
  const [branches, setBranches] = useState<Branch[]>([])

  // Fetch notifications
  useEffect(() => {
    if (user) {
      fetchNotifications(activeBranchId ?? undefined)
      // Poll every 60 seconds
      const interval = setInterval(() => {
        fetchNotifications(activeBranchId ?? undefined)
      }, 60000)
      return () => clearInterval(interval)
    }
  }, [user, activeBranchId, fetchNotifications])

  // Click outside listener
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setIsNotifOpen(false)
      }
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setIsProfileOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Compact Mode class toggle
  useEffect(() => {
    localStorage.setItem('intmax-compact', String(isCompact))
    if (isCompact) {
      document.documentElement.classList.add('compact-mode')
    } else {
      document.documentElement.classList.remove('compact-mode')
    }
  }, [isCompact])

  // Fetch branches for admin operating context selection
  useEffect(() => {
    if (user?.role === 'admin') {
      api.get('/branches', { params: { status: 'active' } })
        .then(({ data }) => {
          setBranches(data)
          // Default selection to the first branch if none selected yet
          if (data.length > 0 && !activeBranchId) {
            const defaultBranch = data[0]
            setActiveBranch(defaultBranch.id, defaultBranch.name)
          }
        })
        .catch(console.error)
    }
  }, [user, activeBranchId, setActiveBranch])

  const handleMarkAllRead = () => {
    markAllAsRead(activeBranchId ?? undefined)
  }

  const handleToggleRead = (id: string, isRead: boolean) => {
    if (!isRead) markAsRead(id)
  }

  const handleLogout = () => {
    logout()
    navigate('/login', { replace: true })
  }

  return (
    <header className="h-16 bg-white border-b border-gray-100 flex items-center justify-between px-3 sm:px-6 shrink-0 sticky top-0 z-30 gap-2">
      <div className="flex items-center gap-2 min-w-0">
        {/* Hamburger — mobile only */}
        <button
          onClick={onMenuClick}
          className="lg:hidden p-2 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 transition-colors shrink-0"
          aria-label="Open menu"
        >
          <Menu size={20} />
        </button>
        {/* Tenant logo (shown on mobile where sidebar is hidden) */}
        {tenantConfig?.logoUrl && (
          <img
            src={tenantConfig.logoUrl}
            alt={tenantConfig.name}
            className="lg:hidden h-7 w-auto object-contain shrink-0"
          />
        )}
        <h1 className="text-[var(--sf-text)] font-semibold text-base truncate">{title}</h1>
      </div>

      {/* Branch Operating Context Selector */}
      {user && (
        <div className="hidden sm:flex items-center gap-2 shrink-0">
          {user.role === 'admin' ? (
            <div className="relative">
              <select
                value={activeBranchId || ''}
                onChange={(e) => {
                  const b = branches.find(x => x.id === e.target.value);
                  setActiveBranch(b ? b.id : null, b ? b.name : null);
                }}
                className="bg-gray-50 border border-gray-200 text-gray-700 text-xs font-semibold pl-8 pr-8 py-2 rounded-xl outline-none focus:border-[var(--sf-orange)] transition cursor-pointer appearance-none"
              >
                <option value="">All Branches / Global</option>
                {branches.map(b => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
              <div className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none">
                <MapPin size={13} className="text-orange-500" />
              </div>
              <div className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none">
                <ChevronDown size={12} />
              </div>
            </div>
          ) : (
            <span className="inline-flex items-center gap-1.5 bg-orange-50 text-[var(--sf-orange)] text-xs font-bold px-3 py-1.5 rounded-xl border border-orange-100/40">
              <span className="w-1.5 h-1.5 bg-[var(--sf-orange)] rounded-full animate-pulse" />
              {activeBranchName || 'Global / No Branch'}
            </span>
          )}
        </div>
      )}

      <div className="flex items-center gap-2 sm:gap-3">
        {/* OFFLINE / SYNC STATUS PILL */}
        <button
          onClick={() => setShowOfflineModal(true)}
          className={cn(
            'flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer border shadow-2xs',
            !isOnline
              ? 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
              : isSyncing
                ? 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 animate-pulse'
                : pendingCount > 0
                  ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                  : 'bg-emerald-50 text-emerald-800 border-emerald-200/80 hover:bg-emerald-100'
          )}
          title={!isOnline ? 'Offline: Operating from IndexedDB' : isSyncing ? 'Syncing offline queue' : pendingCount > 0 ? `${pendingCount} offline sales pending sync` : 'Connected to server'}
        >
          {!isOnline ? (
            <>
              <WifiOff size={13} className="text-red-500 shrink-0" />
              <span className="hidden md:inline">Offline ({pendingCount})</span>
            </>
          ) : isSyncing ? (
            <>
              <RefreshCw size={13} className="animate-spin text-blue-600 shrink-0" />
              <span className="hidden md:inline">Syncing…</span>
            </>
          ) : pendingCount > 0 ? (
            <>
              <Database size={13} className="text-amber-600 shrink-0" />
              <span className="hidden md:inline">{pendingCount} Pending</span>
            </>
          ) : (
            <>
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              <span className="hidden md:inline text-[11px]">Online</span>
            </>
          )}
        </button>

        {/* NOTIFICATIONS DROPDOWN */}
        <div className="relative" ref={notifRef}>
          <button
            onClick={() => {
              setIsNotifOpen(prev => !prev)
              setIsProfileOpen(false)
            }}
            className={`p-2 rounded-lg transition-colors relative ${isNotifOpen ? 'bg-gray-100 text-gray-800' : 'hover:bg-gray-100 text-gray-400'}`}
            aria-label="Notifications"
          >
            <Bell size={18} />
            {unreadCount() > 0 && (
              <span className="absolute top-1.5 right-1.5 w-4 h-4 bg-red-500 text-[10px] text-white font-bold rounded-full flex items-center justify-center animate-pulse">
                {unreadCount()}
              </span>
            )}
          </button>

          {isNotifOpen && (
            <div className="absolute right-0 mt-2.5 w-80 bg-white/95 backdrop-blur-md border border-gray-100 rounded-xl shadow-xl z-50 overflow-hidden py-1 flex flex-col transition-all animate-in fade-in slide-in-from-top-2 duration-150">
              <div className="px-4 py-2 border-b border-gray-50 flex items-center justify-between">
                <span className="text-xs font-bold text-[var(--sf-text)]">Notifications</span>
                {unreadCount() > 0 && (
                  <button
                    onClick={handleMarkAllRead}
                    className="text-[10px] font-semibold text-[var(--sf-orange)] hover:underline"
                  >
                    Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-gray-50">
                {notifications.length === 0 ? (
                  <div className="py-8 flex flex-col items-center justify-center text-gray-300 gap-1.5">
                    <Bell size={24} strokeWidth={1.2} />
                    <p className="text-xs">All caught up!</p>
                  </div>
                ) : (
                  notifications.map(n => (
                    <div
                      key={n.id}
                      onClick={() => handleToggleRead(n.id, n.isRead)}
                      className={`p-3 flex items-start gap-2.5 hover:bg-gray-50/80 cursor-pointer transition-colors ${!n.isRead ? 'bg-orange-50/20' : ''}`}
                    >
                      <div className={`w-8 h-8 rounded-lg shrink-0 flex items-center justify-center ${
                        n.type === 'expiry_alert' || n.type === 'po_due' ? 'bg-red-50 text-red-500' :
                        n.type === 'low_stock' ? 'bg-amber-50 text-amber-500' :
                        'bg-blue-50 text-blue-500'
                      }`}>
                        {n.type === 'expiry_alert' || n.type === 'po_due' || n.type === 'low_stock' ? <AlertTriangle size={15} /> : <Bell size={15} />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-1.5">
                          <p className={`text-xs truncate ${!n.isRead ? 'font-bold text-[var(--sf-text)]' : 'font-medium text-gray-600'}`}>{n.title}</p>
                          {!n.isRead && <span className="w-1.5 h-1.5 bg-blue-500 rounded-full shrink-0" />}
                        </div>
                        <p className="text-[10px] text-gray-400 mt-0.5 leading-relaxed">{n.message}</p>
                        <span className="text-[9px] text-gray-300 mt-1 block">{new Date(n.createdAt).toLocaleString()}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {/* PROFILE DROPDOWN */}
        {user && (
          <div className="flex items-center gap-2.5">
            {badge && (
              <span className={`hidden lg:inline-flex text-[10px] font-bold px-2.5 py-1 rounded-full uppercase tracking-wider ${badge.color}`}>
                {badge.label}
              </span>
            )}
            <div className="relative" ref={profileRef}>
              <button
                onClick={() => {
                  setIsProfileOpen(prev => !prev)
                  setIsNotifOpen(false)
                }}
                className={`flex items-center gap-2 pl-2 border-l border-gray-100 text-left transition-colors cursor-pointer group py-1 rounded-lg ${isProfileOpen ? 'bg-gray-50' : 'hover:bg-gray-50/60'}`}
              >
                <div className="w-8 h-8 rounded-lg bg-[var(--sf-blue)] flex items-center justify-center text-white font-bold text-sm shrink-0">
                  {user.name[0].toUpperCase()}
                </div>
                <span className="text-sm font-medium text-[var(--sf-text)] hidden lg:block">{user.name}</span>
                <ChevronDown size={14} className={`text-gray-400 transition-transform ${isProfileOpen ? 'rotate-180' : ''} hidden lg:block`} />
              </button>

              {isProfileOpen && (
                <div className="absolute right-0 mt-2.5 w-72 bg-white/95 backdrop-blur-md border border-gray-100 rounded-xl shadow-xl z-50 overflow-hidden py-1 transform origin-top-right transition-all animate-in fade-in slide-in-from-top-2 duration-150">
                  {/* User Profile Info Card */}
                  <div className="px-4 py-3 bg-gray-50/50 flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-[var(--sf-blue)] flex items-center justify-center text-white font-bold text-base shrink-0 shadow-sm">
                      {user.name[0].toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[var(--sf-text)] truncate">{user.name}</p>
                      <p className="text-[10px] text-gray-400 truncate">{user.email}</p>
                      <span className="inline-flex text-[9px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-600 mt-1 uppercase tracking-wide">
                        {ROLE_BADGE[user.role]?.label ?? user.role}
                      </span>
                    </div>
                  </div>

                  <div className="border-t border-gray-100 my-1" />

                  {/* Register / Shift Status details */}
                  <div className="px-4 py-2.5 flex flex-col gap-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">POS Context</span>
                      <div className="flex items-center gap-1 bg-green-50 px-1.5 py-0.5 rounded text-[9px] font-semibold text-green-600">
                        <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-ping" />
                        <span>Active Shift</span>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 mt-0.5">
                      <div className="bg-gray-50/80 rounded-lg p-2 border border-gray-100 flex flex-col">
                        <span className="text-[8px] text-gray-400 font-bold uppercase">Drawer Balance</span>
                        <span className="text-[10px] font-extrabold text-[var(--sf-text)] mt-0.5 truncate">KES 15,240.00</span>
                      </div>
                      <div className="bg-gray-50/80 rounded-lg p-2 border border-gray-100 flex flex-col">
                        <span className="text-[8px] text-gray-400 font-bold uppercase">Terminal Register</span>
                        <span className="text-[10px] font-extrabold text-[var(--sf-text)] mt-0.5">REG-01</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[9px] text-gray-400 mt-0.5 font-medium px-0.5">
                      <span className="flex items-center gap-1"><Monitor size={10} /> Drawer Float</span>
                      <span>Started 08:30 AM</span>
                    </div>
                  </div>

                  <div className="border-t border-gray-100 my-1" />

                  {/* UI Density Switcher */}
                  <div className="px-4 py-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded bg-orange-50 text-[var(--sf-orange)] flex items-center justify-center shrink-0">
                        <Sparkles size={13} />
                      </div>
                      <div className="flex flex-col">
                        <span className="text-xs font-semibold text-[var(--sf-text)]">Compact View</span>
                        <span className="text-[9px] text-gray-400 leading-none">Increase data density</span>
                      </div>
                    </div>
                    <button
                      onClick={() => setIsCompact(prev => !prev)}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out outline-none ${isCompact ? 'bg-[var(--sf-orange)]' : 'bg-gray-200'}`}
                      aria-label="Toggle compact view"
                    >
                      <span
                        className={`pointer-events-none inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${isCompact ? 'translate-x-4' : 'translate-x-0'}`}
                      />
                    </button>
                  </div>

                  <div className="border-t border-gray-100 my-1" />

                  {/* Action Shortcuts */}
                  <div className="px-1 py-0.5 flex flex-col gap-0.5">
                    <button
                      onClick={() => {
                        setIsProfileOpen(false)
                        navigate('/settings')
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium text-gray-600 hover:text-[var(--sf-text)] hover:bg-gray-50 rounded-lg transition-colors text-left"
                    >
                      <Settings size={14} className="text-gray-400" />
                      <span>Account Settings</span>
                    </button>
                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-bold text-red-500 hover:bg-red-50 rounded-lg transition-colors text-left"
                    >
                      <LogOut size={14} />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Global Offline Sync Modal */}
      <OfflineSyncModal
        isOpen={showOfflineModal}
        onClose={() => setShowOfflineModal(false)}
      />
    </header>
  )
}
