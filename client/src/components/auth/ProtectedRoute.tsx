import { Navigate, useLocation } from 'react-router-dom'
import { useAuthStore, canAccess, ROLE_HOME } from '@/store/authStore'

interface Props {
  children: React.ReactNode
}

/**
 * Wraps any route that requires authentication.
 * - Not logged in       → /login
 * - No permission       → role's home route
 */
export default function ProtectedRoute({ children }: Props) {
  const { user } = useAuthStore()
  const { pathname } = useLocation()

  if (!user) {
    return <Navigate to="/login" replace state={{ from: pathname }} />
  }

  if (!canAccess(user.role, pathname)) {
    return <Navigate to={ROLE_HOME[user.role]} replace />
  }

  return <>{children}</>
}
