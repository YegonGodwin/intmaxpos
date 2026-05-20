import { useNavigate } from 'react-router-dom'
import { ShieldOff } from 'lucide-react'
import { useAuthStore, ROLE_HOME } from '@/store/authStore'

export default function UnauthorizedPage() {
  const { user } = useAuthStore()
  const navigate = useNavigate()

  return (
    <div className="min-h-screen bg-[var(--sf-bg)] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl p-10 flex flex-col items-center gap-4 shadow-xl max-w-sm w-full text-center">
        <div className="w-16 h-16 rounded-2xl bg-red-50 flex items-center justify-center">
          <ShieldOff size={32} className="text-red-500" />
        </div>
        <h1 className="text-xl font-bold text-[var(--sf-text)]">Access Denied</h1>
        <p className="text-sm text-gray-500">
          You don't have permission to view this page.
        </p>
        <button
          onClick={() => navigate(user ? ROLE_HOME[user.role] : '/login')}
          className="mt-2 px-6 py-2.5 bg-[var(--sf-blue)] hover:bg-[#1a1e4a] text-white rounded-xl text-sm font-semibold transition-colors"
        >
          Go to my dashboard
        </button>
      </div>
    </div>
  )
}
