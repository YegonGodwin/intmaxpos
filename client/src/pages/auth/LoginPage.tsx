import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Lock, Mail, Eye, EyeOff, ArrowRight,
  ShieldCheck, Store, UserCircle,
  type LucideIcon,
} from 'lucide-react'
import { useAuthStore, ROLE_HOME, type UserRole } from '@/store/authStore'
import { useTenantStore } from '@/store/tenantStore'
import api from '@/lib/api'

type Role = UserRole

const ROLES: { id: Role; label: string; desc: string; icon: LucideIcon }[] = [
  { id: 'admin',   label: 'Administrator',  desc: 'Full system access',  icon: ShieldCheck },
  { id: 'manager', label: 'Store Manager',  desc: 'Branch operations',   icon: Store       },
  { id: 'cashier', label: 'Sales Attendant',desc: 'POS & transactions',  icon: UserCircle  },
]

const FEATURES = [
  'Real-time inventory tracking',
  'Multi-branch stock management',
  'Role-based access control',
  'Sales analytics & reporting',
]

export default function LoginPage() {
  const [email, setEmail]               = useState('')
  const [password, setPassword]         = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading]       = useState(false)
  const [error, setError]               = useState('')
  const navigate      = useNavigate()
  const { login }     = useAuthStore()
  const tenantConfig  = useTenantStore((s) => s.config)

  const brandName = tenantConfig?.businessName || tenantConfig?.name || 'IntMax POS'
  const logoSrc   = tenantConfig?.logoUrl || '/poslogo.png'

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setIsLoading(true)
    try {
      const { data } = await api.post('/auth/login', { email, password })
      const role = data.role as UserRole
      login({ 
        id: data.id, 
        name: data.username, 
        email: data.email, 
        role,
        branchId: data.branchId,
        Branch: data.Branch
      }, data.token)
      navigate(ROLE_HOME[role], { replace: true })
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
      setError(msg ?? 'Invalid email or password')
    } finally {
      setIsLoading(false)
    }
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
            src={logoSrc}
            alt={brandName}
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
              {tenantConfig
                ? `${brandName} — powered by IntMax POS`
                : 'A complete point-of-sale and inventory management platform built for modern retail.'}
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
          <img src={logoSrc} alt={brandName} className="h-12 w-auto object-contain mx-auto" />
        </div>

        <div className="w-full max-w-sm">

          {/* Heading */}
          <div className="mb-8">
            <h2 className="text-2xl font-black text-[var(--sf-text)]">Welcome back</h2>
            <p className="text-gray-400 text-sm mt-1">
              {tenantConfig ? `Sign in to ${brandName}` : 'Sign in to your account to continue'}
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-5">

            {/* Error message */}
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-xl">
                {error}
              </div>
            )}

            {/* Role info (display only — determined by backend) */}
            <div className="flex gap-2 p-3 bg-blue-50 border border-blue-100 rounded-xl">
              {ROLES.map(r => {
                const Icon = r.icon
                return (
                  <div key={r.id} className="flex-1 flex flex-col items-center gap-1 py-2 rounded-lg bg-white/60 text-center">
                    <Icon size={16} className="text-[var(--sf-blue)]" />
                    <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wider leading-tight">{r.label}</span>
                  </div>
                )
              })}
            </div>
            <p className="text-[11px] text-gray-400 -mt-2 text-center">Your role is determined by your account credentials</p>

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
