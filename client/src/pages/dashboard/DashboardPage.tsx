import { useAuthStore } from '@/store/authStore'
import AdminDashboard   from './AdminDashboard'
import ManagerDashboard from './ManagerDashboard'
import CashierDashboard from './CashierDashboard'

export default function DashboardPage() {
  const { user } = useAuthStore()

  if (!user) return null

  switch (user.role) {
    case 'admin':   return <AdminDashboard />
    case 'manager': return <ManagerDashboard />
    case 'cashier': return <CashierDashboard />
  }
}
