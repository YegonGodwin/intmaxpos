import { create } from 'zustand'
import type { Product, Customer } from '@/types'
import {
  cacheProducts,
  getCachedProducts,
  cacheCustomers,
  getCachedCustomers,
  getPendingSales,
  getAllQueuedSales,
  updateSaleQueueStatus,
  removeQueuedSale,
  clearSyncedSales,
  getMeta,
  setMeta,
  type OfflineSaleQueueItem
} from '@/lib/offlineDb'
import api from '@/lib/api'

interface OfflineState {
  isOnline: boolean
  isSyncing: boolean
  pendingCount: number
  lastSyncTime: string | null
  cachedProductCount: number
  cachedCustomerCount: number
  syncError: string | null
  queue: OfflineSaleQueueItem[]

  // Actions
  init: () => Promise<void>
  checkConnectivity: () => Promise<boolean>
  syncPendingSales: () => Promise<{ success: number; failed: number }>
  cacheCatalog: (products: Product[]) => Promise<void>
  cacheCustomersList: (customers: Customer[]) => Promise<void>
  refreshQueue: () => Promise<void>
  deleteQueuedSale: (idempotencyKey: string) => Promise<void>
  clearCompletedSales: () => Promise<void>
  setOnline: (online: boolean) => void
}

let syncTimeout: any = null

export const useOfflineStore = create<OfflineState>((set, get) => ({
  isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
  isSyncing: false,
  pendingCount: 0,
  lastSyncTime: null,
  cachedProductCount: 0,
  cachedCustomerCount: 0,
  syncError: null,
  queue: [],

  setOnline: (online: boolean) => {
    set({ isOnline: online })
    if (online) {
      // Debounced trigger sync on reconnect
      if (syncTimeout) clearTimeout(syncTimeout)
      syncTimeout = setTimeout(() => {
        get().syncPendingSales()
      }, 1500)
    }
  },

  init: async () => {
    // 1. Register browser window events
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        get().checkConnectivity()
      })
      window.addEventListener('offline', () => {
        set({ isOnline: false })
      })
    }

    // 2. Load cached counts & metadata
    try {
      const [cachedProds, cachedCusts, metaSync, queueItems] = await Promise.all([
        getCachedProducts(),
        getCachedCustomers(),
        getMeta<string>('last_sync_time'),
        getAllQueuedSales()
      ])

      const pending = queueItems.filter(i => i.status === 'pending' || i.status === 'failed')

      set({
        cachedProductCount: cachedProds.length,
        cachedCustomerCount: cachedCusts.length,
        lastSyncTime: metaSync || null,
        queue: queueItems,
        pendingCount: pending.length
      })

      // Verify real connectivity with server ping
      await get().checkConnectivity()
    } catch (err) {
      console.error('Error initializing offline store:', err)
    }
  },

  checkConnectivity: async () => {
    if (!navigator.onLine) {
      set({ isOnline: false })
      return false
    }

    try {
      // Quick lightweight ping
      await api.get('/auth/me', { timeout: 4000 })
      const wasOffline = !get().isOnline
      set({ isOnline: true, syncError: null })

      if (wasOffline && get().pendingCount > 0) {
        get().syncPendingSales()
      }
      return true
    } catch (err: any) {
      // If error is network timeout or connection refused, mark offline
      if (!err.response || err.code === 'ECONNABORTED' || err.message?.includes('Network Error')) {
        set({ isOnline: false })
        return false
      }
      // If server responded (even 401/403), connection is alive
      set({ isOnline: true })
      return true
    }
  },

  refreshQueue: async () => {
    try {
      const queue = await getAllQueuedSales()
      const pending = queue.filter(i => i.status === 'pending' || i.status === 'failed')
      set({ queue, pendingCount: pending.length })
    } catch (err) {
      console.error('Failed to refresh queue:', err)
    }
  },

  cacheCatalog: async (products: Product[]) => {
    try {
      await cacheProducts(products)
      set({ cachedProductCount: products.length })
    } catch (err) {
      console.error('Failed to cache product catalog:', err)
    }
  },

  cacheCustomersList: async (customers: Customer[]) => {
    try {
      await cacheCustomers(customers)
      set({ cachedCustomerCount: customers.length })
    } catch (err) {
      console.error('Failed to cache customer directory:', err)
    }
  },

  syncPendingSales: async () => {
    const { isSyncing } = get()
    if (isSyncing) return { success: 0, failed: 0 }

    const isConnected = await get().checkConnectivity()
    if (!isConnected) {
      return { success: 0, failed: 0 }
    }

    const pending = await getPendingSales()
    if (pending.length === 0) {
      await get().refreshQueue()
      return { success: 0, failed: 0 }
    }

    set({ isSyncing: true, syncError: null })
    let successCount = 0
    let failedCount = 0

    for (const saleItem of pending) {
      try {
        await updateSaleQueueStatus(saleItem.idempotencyKey, 'syncing')
        await get().refreshQueue()

        // Submit to /api/sales with identical idempotencyKey
        const { data: serverSale } = await api.post<any>('/sales', saleItem.payload)

        // Mark as synced with server receipt response
        await updateSaleQueueStatus(saleItem.idempotencyKey, 'synced', undefined, serverSale)
        successCount++
      } catch (err: any) {
        console.error('Offline sale sync failed for', saleItem.idempotencyKey, err)
        const isNetworkErr = !err.response || err.code === 'ECONNABORTED' || err.message?.includes('Network Error')
        const errMsg = err.response?.data?.message ?? err.message ?? 'Unknown sync error'

        await updateSaleQueueStatus(saleItem.idempotencyKey, 'failed', errMsg)
        failedCount++

        if (isNetworkErr) {
          set({ isOnline: false })
          break // Stop processing remaining if network went down again
        }
      }
    }

    const now = new Date().toISOString()
    await setMeta('last_sync_time', now)

    await get().refreshQueue()
    set({
      isSyncing: false,
      lastSyncTime: now,
      syncError: failedCount > 0 ? `${failedCount} sale(s) failed to sync. Review the queue.` : null
    })

    return { success: successCount, failed: failedCount }
  },

  deleteQueuedSale: async (idempotencyKey: string) => {
    await removeQueuedSale(idempotencyKey)
    await get().refreshQueue()
  },

  clearCompletedSales: async () => {
    await clearSyncedSales()
    await get().refreshQueue()
  }
}))
