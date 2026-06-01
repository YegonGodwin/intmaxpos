import axios from 'axios'

const baseURL = import.meta.env.VITE_API_URL || 'https://intmax-pos-server.onrender.com/api' 

const api = axios.create({
  baseURL,
  headers: { 'Content-Type': 'application/json' },
})

// Inject JWT token on every request
api.interceptors.request.use((config) => {
  // Read token directly from sessionStorage to avoid circular imports
  try {
    const raw = sessionStorage.getItem('intmax-auth')
    if (raw) {
      const parsed = JSON.parse(raw)
      const token = parsed?.state?.token
      if (token) config.headers.Authorization = `Bearer ${token}`
    }
  } catch {
    // ignore parse errors
  }
  return config
})

// Global error handler — 401 clears session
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
