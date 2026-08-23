import axios from 'axios'
import { getCurrentSubdomain } from '@/store/tenantStore'

const baseURL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'

const api = axios.create({
  baseURL,
  headers: { 'Content-Type': 'application/json' },
})

// ── Request interceptor ────────────────────────────────────────────────────────
api.interceptors.request.use((config) => {
  // Inject JWT token
  try {
    const raw = sessionStorage.getItem('intmax-auth')
    if (raw) {
      const parsed = JSON.parse(raw)
      const token  = parsed?.state?.token
      if (token) config.headers.Authorization = `Bearer ${token}`
    }
  } catch {
    // ignore parse errors
  }

  // Inject tenant subdomain header for dev/API clients that cannot use subdomains.
  // On production (esna.intmax.com) the server resolves the tenant from the Host header,
  // so this header is redundant but harmless.
  const subdomain = getCurrentSubdomain()
  if (subdomain) {
    config.headers['X-Tenant-Subdomain'] = subdomain
  }

  return config
})

// ── Response interceptor — 401 clears session ─────────────────────────────────
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      sessionStorage.removeItem('intmax-auth')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)

export default api
