import { Navigate } from 'react-router-dom'
import { useAuthStore, ROLE_HOME } from '@/store/authStore'

/** Redirects authenticated users to their role-specific home route. */
export default function RoleRedirect() {
  const { user } = useAuthStore()
  if (!user) return <Navigate to="/login" replace />
  return <Navigate to={ROLE_HOME[user.role]} replace />
}
