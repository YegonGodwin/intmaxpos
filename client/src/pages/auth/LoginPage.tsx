import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Lock, Mail, Eye, EyeOff, ArrowRight,
  ShieldCheck, Store, UserCircle,
  type LucideIcon,
} from 'lucide-react'
import { useAuthStore, ROLE_HOME, type UserRole } from '@/store/authStore'
import { cn } from '@/lib/utils'

type Role = UserRole

const ROLES: { id: Role; label: string; desc: string; icon: LucideIcon }[] = [
  { id: 'admin',   label: 'Administrator', desc: 'Full system access',    icon: ShieldCheck },
  { id: 'manager', label: 'Store Manager', desc: 'Branch operations',     icon: Store       },
  { id: 'cashier', label: 'Sales Attendant',desc: 'POS & transactions',   icon: UserCircle  },
]

// Brand panel feature highlights
const FEATURES = [
  'Real-time inventory tracking',
  'Multi-branch stock management',
  'Role-based access control',
  'Sales analytics & reporting',
]

export default function LoginPage() {
  const [email, setEmail]               = useState('')
  const [password, setPassword]         = useState('')
  const [role, setRole]                 = useState<Role>('cashier')
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading]       = useState(false)
  const navigate  = useNavigate()
  const { login } = useAuthStore()

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setTimeout(() => {
      login({ id: String(Date.now()), name: email.split('@')[0] || role, email, role })
      setIsLoading(false)
      navigate(ROLE_HOME[role], { replace: true })
    }, 1000)
  }

  return (
    <div className="min-h-screen flex">

      {/* ── Left: Brand panel ─────────────────────────────────────────── */}
      <div className="hidden lg:flex lg:w-[45%] bg-[var(--sf-blue)] flex-col justify-between p-12 relative overflow-hidden">

        {/* Background decoration */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute -top-32 -right-32 w-96 h-96 rounded-full bg-white/5" />
          <div className="absolute -bottom-20 -left-20 w-80 h-80 rounded-full bg-[var(--sf-orange)]/10" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] rounded-full bg-white/[0.02]" />
        </div>

        {/* Logo */}
        <div className="relative">
          <img
            src="/poslogo.png"
            alt="IntMax POS"
            className="h-14 w-auto object-contain"
          />
        </div>

        {/* Center content */}
        <div className="relative space-y-8">
          <div>
            <h1 className="text-4xl font-black text-white leading-tight">
              Manage your<br />
              business <span className="text-[var(--sf-orange)]">smarter.</span>
            </h1>
            <p className="text-white/50 mt-4 text-base leading-relaxed">
              A complete point-of-sale and inventory management platform built for modern retail.
            </p>
          </div>

          <ul className="space-y-3">
            {FEATURES.map(f => (
              <li key={f} className="flex items-center gap-3 text-white/70 text-sm">
                <div className="w-5 h-5 rounded-full bg-[var(--sf-orange)]/20 flex items-center justify-center shrink-0">
                  <div className="w-2 h-2 rounded-full bg-[var(--sf-orange)]" />
                </div>
                {f}
              </li>
            ))}
          </ul>
        </div>

        {/* Footer */}
        <div className="relative">
          <p className="text-white/25 text-xs">© {new Date().getFullYear()} IntMax POS. All rights reserved.</p>
        </div>
      </div>

      {/* ── Right: Form panel ──────────────────────────────────────────── */}
      <div className="flex-1 flex flex-col items-center justify-center bg-[var(--sf-bg)] px-6 py-12">

        {/* Mobile logo */}
        <div className="lg:hidden mb-8">
          <img src="/poslogo.png" alt="IntMax POS" className="h-12 w-auto object-contain mx-auto" />
        </div>

        <div className="w-full max-w-sm">

          {/* Heading */}
          <div className="mb-8">
            <h2 className="text-2xl font-black text-[var(--sf-text)]">Welcome back</h2>
            <p className="text-gray-400 text-sm mt-1">Sign in to your account to continue</p>
          </div>

          <form onSubmit={handleLogin} className="space-y-5">

            {/* Role selector */}
            <div className="space-y-2">
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Access Level</label>
              <div className="grid grid-cols-3 gap-2">
                {ROLES.map(r => {
                  const Icon = r.icon
                  const active = role === r.id
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setRole(r.id)}
                      className={cn(
                        'flex flex-col items-center gap-1.5 py-3 px-2 rounded-xl border-2 transition-all text-center',
                        active
                          ? 'border-[var(--sf-orange)] bg-orange-50'
                          : 'border-gray-200 bg-white hover:border-gray-300'
                      )}
                    >
                      <Icon size={18} className={active ? 'text-[var(--sf-orange)]' : 'text-gray-400'} />
                      <span className={cn('text-[10px] font-bold leading-tight', active ? 'text-[var(--sf-orange)]' : 'text-gray-400')}>
                        {r.label}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Email */}
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Email Address</label>
              <div className="relative">
                <Mail size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full pl-10 pr-4 py-3 bg-white border border-gray-200 rounded-xl focus:border-[var(--sf-orange)] focus:ring-2 focus:ring-[var(--sf-orange)]/20 outline-none text-sm text-[var(--sf-text)] placeholder:text-gray-300 transition"
                />
              </div>
            </div>

            {/* Password */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Password</label>
                <button type="button" className="text-xs font-semibold text-[var(--sf-orange)] hover:underline">
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-11 py-3 bg-white border border-gray-200 rounded-xl focus:border-[var(--sf-orange)] focus:ring-2 focus:ring-[var(--sf-orange)]/20 outline-none text-sm text-[var(--sf-text)] placeholder:text-gray-300 transition"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            {/* Submit */}
            <button
              type="submit"
              disabled={isLoading}
              className="w-full bg-[var(--sf-orange)] hover:bg-[#d95316] active:scale-[0.98] text-white font-bold py-3.5 rounded-xl transition-all shadow-lg shadow-orange-200 flex items-center justify-center gap-2 group disabled:opacity-60 disabled:cursor-not-allowed mt-2"
            >
              {isLoading ? (
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <>
                  Sign In
                  <ArrowRight size={17} className="group-hover:translate-x-1 transition-transform" />
                </>
              )}
            </button>
          </form>

          {/* Footer */}
          <p className="text-center text-xs text-gray-400 mt-8">
            Need help?{' '}
            <span className="text-[var(--sf-orange)] font-semibold cursor-pointer hover:underline">
              Contact Support
            </span>
          </p>
        </div>
      </div>
    </div>
  )
}
