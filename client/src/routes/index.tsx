import { createBrowserRouter, Navigate } from 'react-router-dom'
import AppShell from '@/components/layout/AppShell'
import ProtectedRoute from '@/components/auth/ProtectedRoute'
import RoleRedirect from '@/components/auth/RoleRedirect'
import LoginPage from '@/pages/auth/LoginPage'
import PosPage from '@/pages/pos/PosPage'
import OrdersPage from '@/pages/orders/OrdersPage'
import ProductsPage from '@/pages/products/ProductsPage'
import CustomersPage from '@/pages/customers/CustomersPage'
import ReportsPage from '@/pages/reports/ReportsPage'
import SettingsPage from '@/pages/settings/SettingsPage'
import UnauthorizedPage from '@/pages/auth/UnauthorizedPage'

const protect = (element: React.ReactNode) => (
  <ProtectedRoute>{element}</ProtectedRoute>
)

export const router = createBrowserRouter([
  // Public
  { path: '/login', element: <LoginPage /> },
  { path: '/unauthorized', element: <UnauthorizedPage /> },

  // Protected shell
  {
    path: '/',
    element: <ProtectedRoute><AppShell /></ProtectedRoute>,
    children: [
      // Root → role-based home
      { index: true, element: <RoleRedirect /> },

      { path: 'pos',       element: protect(<PosPage />)       },
      { path: 'orders',    element: protect(<OrdersPage />)    },
      { path: 'products',  element: protect(<ProductsPage />)  },
      { path: 'customers', element: protect(<CustomersPage />) },
      { path: 'reports',   element: protect(<ReportsPage />)   },
      { path: 'settings',  element: protect(<SettingsPage />)  },
    ],
  },

  { path: '*', element: <Navigate to="/" replace /> },
])
