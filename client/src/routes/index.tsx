import { createBrowserRouter, Navigate } from 'react-router-dom'
import AppShell from '@/components/layout/AppShell'
import ProtectedRoute from '@/components/auth/ProtectedRoute'
import RoleRedirect from '@/components/auth/RoleRedirect'
import LoginPage from '@/pages/auth/LoginPage'
import UnauthorizedPage from '@/pages/auth/UnauthorizedPage'
import DashboardPage from '@/pages/dashboard/DashboardPage'
import PosPage from '@/pages/pos/PosPage'
import OrdersPage from '@/pages/orders/OrdersPage'
import InventoryPage from '@/pages/inventory/InventoryPage'
import StockTransferPage from '@/pages/stock-transfer/StockTransferPage'
import CustomersPage from '@/pages/customers/CustomersPage'
import SuppliersPage from '@/pages/suppliers/SuppliersPage'
import BranchesPage from '@/pages/branches/BranchesPage'
import ReportsPage from '@/pages/reports/ReportsPage'
import SettingsPage from '@/pages/settings/SettingsPage'

const protect = (element: React.ReactNode) => (
  <ProtectedRoute>{element}</ProtectedRoute>
)

export const router = createBrowserRouter([
  { path: '/login',        element: <LoginPage /> },
  { path: '/unauthorized', element: <UnauthorizedPage /> },

  {
    path: '/',
    element: <ProtectedRoute><AppShell /></ProtectedRoute>,
    children: [
      { index: true,              element: <RoleRedirect />                    },
      { path: 'dashboard',        element: protect(<DashboardPage />)          },
      { path: 'pos',              element: protect(<PosPage />)                },
      { path: 'orders',           element: protect(<OrdersPage />)             },
      { path: 'inventory',        element: protect(<InventoryPage />)          },
      { path: 'stock-transfer',   element: protect(<StockTransferPage />)      },
      { path: 'customers',        element: protect(<CustomersPage />)          },
      { path: 'suppliers',        element: protect(<SuppliersPage />)          },
      { path: 'branches',         element: protect(<BranchesPage />)           },
      { path: 'reports',          element: protect(<ReportsPage />)            },
      { path: 'settings',         element: protect(<SettingsPage />)           },
    ],
  },

  { path: '*', element: <Navigate to="/" replace /> },
])
