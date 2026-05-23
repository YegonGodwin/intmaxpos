import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'

export type UserRole = 'admin' | 'manager' | 'cashier'

export interface AuthUser {
  id: string
  name: string   // mapped from username
  email: string
  role: UserRole
}

interface AuthStore {
  user: AuthUser | null
  token: string | null
  login: (user: AuthUser, token: string) => void
  logout: () => void
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set) => ({
      user:   null,
      token:  null,
      login:  (user, token) => set({ user, token }),
      logout: ()            => set({ user: null, token: null }),
    }),
    {
      name:    'intmax-auth',
      storage: createJSONStorage(() => sessionStorage),
    }
  )
)

// ─── Role permission map ──────────────────────────────────────────────────────
export const ROLE_PERMISSIONS: Record<UserRole, string[]> = {
  admin:   ['/dashboard', '/pos', '/orders', '/inventory', '/stock-transfer', '/customers', '/suppliers', '/branches', '/reports', '/settings'],
  manager: ['/dashboard', '/pos', '/orders', '/inventory', '/stock-transfer', '/customers', '/suppliers', '/branches', '/reports'],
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
