import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import { router } from './routes'
import { useTenantStore } from '@/store/tenantStore'
import './index.css'

// Boot tenant config before first render so branding (colours, logo, title)
// is applied immediately. The store falls back to defaults on error.
useTenantStore.getState().boot().finally(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  )
})
