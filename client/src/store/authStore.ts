import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'

export type UserRole = 'admin' | 'manager' | 'cashier' | 'superadmin'

export interface AuthUser {
  id: string
  name: string   // mapped from username
  email: string
  role: UserRole
  branchId?: string
  Branch?: { id: string; name: string }
}

interface AuthStore {
  user: AuthUser | null
  token: string | null
  activeBranchId: string | null
  activeBranchName: string | null
  login: (user: AuthUser, token: string) => void
  logout: () => void
  setActiveBranch: (id: string | null, name: string | null) => void
}

export const useAuthStore = create<AuthStore>()(
  persist(
    (set) => ({
      user:   null,
      token:  null,
      activeBranchId: null,
      activeBranchName: null,
      login:  (user, token) => set({ 
        user, 
        token,
        activeBranchId: user.branchId || null,
        activeBranchName: user.Branch?.name || null
      }),
      logout: ()            => set({ user: null, token: null, activeBranchId: null, activeBranchName: null }),
      setActiveBranch: (id, name) => set((state) => {
        // Non-admins are locked to their assigned branch
        if (state.user && state.user.role !== 'admin') return state;
        return { activeBranchId: id, activeBranchName: name };
      }),
    }),
    {
      name:    'intmax-auth',
      storage: createJSONStorage(() => sessionStorage),
    }
  )
)

// ─── Role permission map ──────────────────────────────────────────────────────
export const ROLE_PERMISSIONS: Record<UserRole, string[]> = {
  superadmin: ['/superadmin'],
  admin:      ['/dashboard', '/pos', '/orders', '/inventory', '/stock-transfer', '/customers', '/suppliers', '/branches', '/reports', '/settings'],
  manager:    ['/dashboard', '/pos', '/orders', '/inventory', '/stock-transfer', '/customers', '/suppliers', '/branches', '/reports'],
  cashier:    ['/pos', '/orders'],
}

// Where each role lands after login
export const ROLE_HOME: Record<UserRole, string> = {
  superadmin: '/superadmin',
  admin:      '/dashboard',
  manager:    '/dashboard',
  cashier:    '/pos',
}

export function canAccess(role: UserRole, path: string): boolean {
  return ROLE_PERMISSIONS[role].includes(path)
}
