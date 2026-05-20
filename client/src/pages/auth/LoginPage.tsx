import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Lock, Mail, Eye, EyeOff, ArrowRight,
  ShieldCheck, Store, UserCircle,
  type LucideIcon
} from 'lucide-react'
import { useAuthStore, ROLE_HOME, type UserRole } from '@/store/authStore'

type Role = UserRole

export default function LoginPage() {
  const [email, setEmail]           = useState('')
  const [password, setPassword]     = useState('')
  const [role, setRole]             = useState<Role>('cashier')
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading]   = useState(false)
  const navigate  = useNavigate()
  const { login } = useAuthStore()

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)

    // Simulate API call — replace with real auth when backend is ready
    setTimeout(() => {
      login({
        id:    String(Date.now()),
        name:  email.split('@')[0] || role,
        email,
        role,
      })
      setIsLoading(false)
      navigate(ROLE_HOME[role], { replace: true })
    }, 1000)
  }

  const roles: { id: Role; label: string; icon: LucideIcon }[] = [
    { id: 'admin', label: 'Admin', icon: ShieldCheck },
    { id: 'manager', label: 'Manager', icon: Store },
    { id: 'cashier', label: 'Cashier', icon: UserCircle },
  ]

  return (
    <div className="min-h-screen bg-[var(--sf-bg)] flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        {/* Logo and Branding */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-24 h-24 rounded-2xl shadow-sm mb-4 overflow-hidden bg-[var(--sf-blue)]">
            <img
              src="/poslogo.png"
              alt="IntMax Logo"
              className="w-full h-full object-contain p-1"
              onError={e => { (e.target as HTMLImageElement).style.display = 'none' }}
            />
          </div>
          <h1 className="text-3xl font-bold text-[var(--sf-blue)] tracking-tight">IntMax POS</h1>
          <p className="text-gray-500 mt-2">Manage your business with ease</p>
        </div>

        {/* Login Card */}
        <div className="bg-white rounded-3xl shadow-xl shadow-blue-900/5 overflow-hidden border border-gray-100">
          <div className="p-8">
            <h2 className="text-xl font-semibold text-gray-800 mb-6">Sign In</h2>
            
            <form onSubmit={handleLogin} className="space-y-5">
              {/* Role Selection */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-700 ml-1">Access Level</label>
                <div className="grid grid-cols-3 gap-2">
                  {roles.map((r) => {
                    const Icon = r.icon
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setRole(r.id)}
                        className={`flex flex-col items-center justify-center p-3 rounded-xl border-2 transition-all duration-200
                          ${role === r.id 
                            ? 'border-[var(--sf-orange)] bg-orange-50 text-[var(--sf-orange)]' 
                            : 'border-gray-100 bg-gray-50 text-gray-400 hover:border-gray-200 hover:bg-gray-100'
                          }`}
                      >
                        <Icon size={20} className="mb-1" />
                        <span className="text-[10px] font-bold uppercase tracking-wider">{r.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Email Field */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-gray-700 ml-1">Email Address</label>
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-gray-400 group-focus-within:text-[var(--sf-orange)] transition-colors">
                    <Mail size={18} />
                  </div>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="block w-full pl-11 pr-4 py-3 bg-gray-50 border border-gray-100 rounded-xl focus:ring-2 focus:ring-orange-500/20 focus:border-[var(--sf-orange)] transition-all outline-none text-gray-800 placeholder:text-gray-400"
                  />
                </div>
              </div>

              {/* Password Field */}
              <div className="space-y-2">
                <div className="flex justify-between items-center ml-1">
                  <label className="text-sm font-medium text-gray-700">Password</label>
                  <button type="button" className="text-xs font-semibold text-[var(--sf-orange)] hover:underline">
                    Forgot?
                  </button>
                </div>
                <div className="relative group">
                  <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-gray-400 group-focus-within:text-[var(--sf-orange)] transition-colors">
                    <Lock size={18} />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="block w-full pl-11 pr-12 py-3 bg-gray-50 border border-gray-100 rounded-xl focus:ring-2 focus:ring-orange-500/20 focus:border-[var(--sf-orange)] transition-all outline-none text-gray-800 placeholder:text-gray-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-4 flex items-center text-gray-400 hover:text-gray-600 transition-colors"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {/* Login Button */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full bg-[var(--sf-blue)] hover:bg-[#1a1e4a] text-white font-semibold py-3.5 rounded-xl transition-all shadow-lg shadow-blue-900/20 flex items-center justify-center gap-2 group disabled:opacity-70 disabled:cursor-not-allowed"
              >
                {isLoading ? (
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <>
                    Sign In to Dashboard
                    <ArrowRight size={18} className="group-hover:translate-x-1 transition-transform" />
                  </>
                )}
              </button>
            </form>
          </div>
          
          <div className="bg-gray-50 px-8 py-4 border-t border-gray-100 text-center">
            <p className="text-xs text-gray-500">
              By signing in, you agree to our <span className="underline cursor-pointer">Terms of Service</span> and <span className="underline cursor-pointer">Privacy Policy</span>.
            </p>
          </div>
        </div>

        {/* Support Footer */}
        <div className="mt-8 text-center">
          <p className="text-sm text-gray-500">
            Need help? <span className="text-[var(--sf-orange)] font-semibold cursor-pointer hover:underline">Contact Support</span>
          </p>
        </div>
      </div>
    </div>
  )
}
