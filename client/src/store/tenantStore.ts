import { create } from 'zustand'
import api from '@/lib/api'

export interface TenantConfig {
  subdomain:      string
  name:           string
  businessName:   string | null
  logoUrl:        string | null
  primaryColor:   string
  currency:       string
  currencySymbol: string
  vatRate:        number
  vatEnabled:     boolean
  receiptHeader:  string | null
  receiptFooter:  string | null
  phone:          string | null
  email:          string | null
  address:        string | null
  taxPin:         string | null
  plan:           string
}

interface TenantStore {
  config:   TenantConfig | null
  loading:  boolean
  error:    string | null
  /** Fetch tenant config from API — called once at app boot */
  boot:     () => Promise<void>
  /** Update config locally after admin saves settings */
  setConfig:(config: TenantConfig) => void
}

const DEFAULT_CONFIG: TenantConfig = {
  subdomain:      '',
  name:           'IntMax POS',
  businessName:   'IntMax POS',
  logoUrl:        null,
  primaryColor:   '#f26722',
  currency:       'KES',
  currencySymbol: 'Ksh',
  vatRate:        0.16,
  vatEnabled:     true,
  receiptHeader:  'IntMax POS',
  receiptFooter:  'Thank you for your business!',
  phone:          null,
  email:          null,
  address:        null,
  taxPin:         null,
  plan:           'trial',
}

export const useTenantStore = create<TenantStore>((set) => ({
  config:  null,
  loading: false,
  error:   null,

  boot: async () => {
    set({ loading: true, error: null })
    try {
      const { data } = await api.get('/auth/tenant-config')
      set({ config: data, loading: false })
      applyBranding(data)
    } catch {
      // If no tenant is found (root domain / dev without subdomain), use defaults
      set({ config: DEFAULT_CONFIG, loading: false })
    }
  },

  setConfig: (config) => {
    set({ config })
    applyBranding(config)
  }
}))

/**
 * Applies tenant branding to CSS variables so the entire UI
 * reflects the tenant's primary colour instantly.
 */
function applyBranding(config: TenantConfig) {
  const root = document.documentElement
  root.style.setProperty('--sf-orange', config.primaryColor)

  // Update document title
  document.title = config.businessName || config.name || 'IntMax POS'

  // Swap favicon if tenant provides a logo
  if (config.logoUrl) {
    const existing = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (existing) existing.href = config.logoUrl
  }
}

/** Resolves the current subdomain from window.location (for dev header injection) */
export function getCurrentSubdomain(): string | null {
  const host  = window.location.hostname  // e.g. "esna.intmax.com", "esna.localhost", or "localhost"
  const parts = host.split('.')
  if (parts.length >= 3 && parts[0] !== 'www') return parts[0]
  if (parts.length === 2 && host.endsWith('.localhost') && parts[0] !== 'www') return parts[0]
  // Dev: read from localStorage override
  return localStorage.getItem('__tenant') || null
}
