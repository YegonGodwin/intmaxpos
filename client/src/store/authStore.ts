import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'

export type UserRole = 'admin' | 'manager' | 'cashier'

export interface AuthUser {
  id: string
  name: string
  email: string
  role: UserRole
}

interface AuthStore {
  user: AuthUser | null
  login: (user: AuthUser) => void
  logout: () => void
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set) => ({
      user: null,
      login:  (user) => set({ user }),
      logout: ()     => set({ user: null }),
    }),
    {
      name:    'intmax-auth',
      storage: createJSONStorage(() => sessionStorage),
    }
  )
)

// ─── Role permission map ──────────────────────────────────────────────────────
export const ROLE_PERMISSIONS: Record<UserRole, string[]> = {
  admin:   ['/dashboard', '/pos', '/orders', '/inventory', '/stock-transfer', '/customers', '/suppliers', '/reports', '/settings'],
  manager: ['/dashboard', '/pos', '/orders', '/inventory', '/stock-transfer', '/customers', '/suppliers', '/reports'],
  cashier: ['/pos', '/orders'],
}

// Where each role lands after login
export const ROLE_HOME: Record<UserRole, string> = {
  admin:   '/dashboard',
  manager: '/dashboard',
  cashier: '/pos',
}

export function canAccess(role: UserRole, path: string): boolean {
  return ROLE_PERMISSIONS[role].includes(path)
}
