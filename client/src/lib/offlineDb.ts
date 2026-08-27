import type { Product, Customer, CartItem, Sale } from '@/types'

export interface OfflineSaleQueueItem {
  idempotencyKey: string
  payload: {
    idempotencyKey: string
    paymentMethod: string
    amountTendered: number
    customerId: string | null
    branchId: string | null
    discountType: string | null
    discountValue: number
    taxRate: number
    taxAmount: number
    items: Array<{
      productId: string
      quantity: number
      customPrice?: number
      unitBarcode?: string
    }>
    notes?: string
  }
  cartItems: CartItem[]
  total: number
  paymentMethod: string
  customerName?: string
  customerPhone?: string
  branchName?: string
  createdAt: string
  status: 'pending' | 'syncing' | 'synced' | 'failed'
  errorMessage?: string
  retries: number
  offlineReceiptNo: string
  serverSale?: Sale
}

export interface OfflineAuditQueueItem {
  id: string
  action: string
  category?: string
  severity?: string
  reason?: string
  details?: Record<string, any>
  createdAt: string
  status: 'pending' | 'synced' | 'failed'
}

const DB_NAME = 'IntMaxPOS_Offline_DB'
const DB_VERSION = 1

let dbInstance: IDBDatabase | null = null

function openDatabase(): Promise<IDBDatabase> {
  if (dbInstance) return Promise.resolve(dbInstance)

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result

      // 1. Products Catalog Store
      if (!db.objectStoreNames.contains('products')) {
        const productStore = db.createObjectStore('products', { keyPath: 'id' })
        productStore.createIndex('name', 'name', { unique: false })
        productStore.createIndex('sku', 'sku', { unique: false })
        productStore.createIndex('barcode', 'barcode', { unique: false })
        productStore.createIndex('category', 'category', { unique: false })
      }

      // 2. Customers Store
      if (!db.objectStoreNames.contains('customers')) {
        const customerStore = db.createObjectStore('customers', { keyPath: 'id' })
        customerStore.createIndex('name', 'name', { unique: false })
        customerStore.createIndex('phone', 'phone', { unique: false })
      }

      // 3. Offline Sales Sync Queue
      if (!db.objectStoreNames.contains('sales_queue')) {
        const salesStore = db.createObjectStore('sales_queue', { keyPath: 'idempotencyKey' })
        salesStore.createIndex('status', 'status', { unique: false })
        salesStore.createIndex('createdAt', 'createdAt', { unique: false })
      }

      // 4. Offline Audit Logs Queue
      if (!db.objectStoreNames.contains('audit_queue')) {
        const auditStore = db.createObjectStore('audit_queue', { keyPath: 'id' })
        auditStore.createIndex('status', 'status', { unique: false })
      }

      // 5. Metadata / Settings Store
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' })
      }
    }

    request.onsuccess = () => {
      dbInstance = request.result
      resolve(request.result)
    }

    request.onerror = () => {
      console.error('Failed to open IndexedDB:', request.error)
      reject(request.error)
    }
  })
}

// ── Product Catalog Local Caching ─────────────────────────────────────────────

export async function cacheProducts(products: Product[]): Promise<void> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['products', 'meta'], 'readwrite')
    const productStore = tx.objectStore('products')
    const metaStore = tx.objectStore('meta')

    // Clear old catalog and bulk insert fresh products
    productStore.clear()
    for (const p of products) {
      productStore.put(p)
    }

    metaStore.put({
      key: 'catalog_info',
      count: products.length,
      lastSync: new Date().toISOString()
    })

    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export async function getCachedProducts(): Promise<Product[]> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('products', 'readonly')
    const store = tx.objectStore('products')
    const req = store.getAll()

    req.onsuccess = () => resolve(req.result || [])
    req.onerror = () => reject(req.error)
  })
}

export async function getCachedProductByBarcode(barcode: string): Promise<Product | null> {
  if (!barcode) return null
  const products = await getCachedProducts()
  const clean = barcode.trim().toLowerCase()
  return products.find(p => 
    (p.barcode && p.barcode.trim().toLowerCase() === clean) ||
    (p.sku && p.sku.trim().toLowerCase() === clean)
  ) || null
}

export async function decrementCachedProductStock(productId: string, qty: number): Promise<void> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('products', 'readwrite')
    const store = tx.objectStore('products')
    const req = store.get(productId)

    req.onsuccess = () => {
      const product: Product | undefined = req.result
      if (product) {
        product.stockQuantity = Math.max(0, (product.stockQuantity || 0) - qty)
        store.put(product)
      }
      resolve()
    }
    req.onerror = () => reject(req.error)
  })
}

// ── Customer Directory Local Caching ──────────────────────────────────────────

export async function cacheCustomers(customers: Customer[]): Promise<void> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['customers', 'meta'], 'readwrite')
    const customerStore = tx.objectStore('customers')
    const metaStore = tx.objectStore('meta')

    customerStore.clear()
    for (const c of customers) {
      customerStore.put(c)
    }

    metaStore.put({
      key: 'customers_info',
      count: customers.length,
      lastSync: new Date().toISOString()
    })

    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export async function getCachedCustomers(): Promise<Customer[]> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('customers', 'readonly')
    const store = tx.objectStore('customers')
    const req = store.getAll()

    req.onsuccess = () => resolve(req.result || [])
    req.onerror = () => reject(req.error)
  })
}

// ── Offline Sales Queue ───────────────────────────────────────────────────────

export async function enqueueOfflineSale(params: {
  idempotencyKey: string
  payload: any
  cartItems: CartItem[]
  total: number
  paymentMethod: string
  customerName?: string
  customerPhone?: string
  branchName?: string
}): Promise<{ offlineSale: Sale; queueItem: OfflineSaleQueueItem }> {
  const db = await openDatabase()
  const now = new Date().toISOString()
  const randomSuffix = Math.floor(1000 + Math.random() * 9000)
  const offlineReceiptNo = `OFF-${Date.now().toString().slice(-4)}-${randomSuffix}`

  const queueItem: OfflineSaleQueueItem = {
    idempotencyKey: params.idempotencyKey,
    payload: params.payload,
    cartItems: params.cartItems,
    total: params.total,
    paymentMethod: params.paymentMethod,
    customerName: params.customerName,
    customerPhone: params.customerPhone,
    branchName: params.branchName,
    createdAt: now,
    status: 'pending',
    retries: 0,
    offlineReceiptNo
  }

  // Construct realistic offline Sale object for receipt rendering
  const offlineSale: Sale = {
    id: `offline-${params.idempotencyKey}`,
    totalAmount: params.total,
    paymentMethod: params.paymentMethod as any,
    amountTendered: params.payload.amountTendered || params.total,
    discountType: params.payload.discountType || undefined,
    discountValue: params.payload.discountValue || 0,
    discountAmount: 0,
    taxRate: params.payload.taxRate || 0,
    taxAmount: params.payload.taxAmount || 0,
    status: 'completed',
    createdAt: now,
    notes: `[Offline Sale - Pending Server Sync] Ref: ${offlineReceiptNo}`,
    Customer: params.customerName ? { id: params.payload.customerId || 'c-off', name: params.customerName, phone: params.customerPhone } as any : undefined,
    Branch: { id: params.payload.branchId || 'b-off', name: params.branchName || 'Local Branch' } as any,
    SaleItems: params.cartItems.map((item, idx) => ({
      id: `item-${idx}-${Date.now()}`,
      saleId: `offline-${params.idempotencyKey}`,
      productId: item.product.id,
      quantity: item.quantity,
      unitPrice: item.customPrice !== undefined ? item.customPrice : Number(item.product.price),
      totalPrice: item.quantity * (item.customPrice !== undefined ? item.customPrice : Number(item.product.price)),
      Product: item.product
    }))
  }

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction('sales_queue', 'readwrite')
    const store = tx.objectStore('sales_queue')
    store.put(queueItem)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })

  // Decrement local cached inventory stock
  for (const item of params.cartItems) {
    await decrementCachedProductStock(item.product.id, item.quantity)
  }

  return { offlineSale, queueItem }
}

export async function getPendingSales(): Promise<OfflineSaleQueueItem[]> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sales_queue', 'readonly')
    const store = tx.objectStore('sales_queue')
    const req = store.getAll()

    req.onsuccess = () => {
      const all: OfflineSaleQueueItem[] = req.result || []
      const pending = all.filter(s => s.status === 'pending' || s.status === 'failed')
      resolve(pending)
    }
    req.onerror = () => reject(req.error)
  })
}

export async function getAllQueuedSales(): Promise<OfflineSaleQueueItem[]> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sales_queue', 'readonly')
    const store = tx.objectStore('sales_queue')
    const req = store.getAll()

    req.onsuccess = () => {
      const all: OfflineSaleQueueItem[] = req.result || []
      // Sort newest first
      all.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      resolve(all)
    }
    req.onerror = () => reject(req.error)
  })
}

export async function updateSaleQueueStatus(
  idempotencyKey: string,
  status: 'pending' | 'syncing' | 'synced' | 'failed',
  errorMessage?: string,
  serverSale?: Sale
): Promise<void> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sales_queue', 'readwrite')
    const store = tx.objectStore('sales_queue')
    const req = store.get(idempotencyKey)

    req.onsuccess = () => {
      const item: OfflineSaleQueueItem | undefined = req.result
      if (item) {
        item.status = status
        if (errorMessage !== undefined) item.errorMessage = errorMessage
        if (serverSale) item.serverSale = serverSale
        if (status === 'failed') item.retries = (item.retries || 0) + 1
        store.put(item)
      }
      resolve()
    }
    req.onerror = () => reject(req.error)
  })
}

export async function removeQueuedSale(idempotencyKey: string): Promise<void> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sales_queue', 'readwrite')
    const store = tx.objectStore('sales_queue')
    const req = store.delete(idempotencyKey)

    req.onsuccess = () => resolve()
    req.onerror = () => reject(req.error)
  })
}

export async function clearSyncedSales(): Promise<void> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('sales_queue', 'readwrite')
    const store = tx.objectStore('sales_queue')
    const req = store.getAll()

    req.onsuccess = () => {
      const all: OfflineSaleQueueItem[] = req.result || []
      for (const item of all) {
        if (item.status === 'synced') {
          store.delete(item.idempotencyKey)
        }
      }
      resolve()
    }
    req.onerror = () => reject(req.error)
  })
}

// ── Metadata Key-Value Store ──────────────────────────────────────────────────

export async function setMeta(key: string, value: any): Promise<void> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('meta', 'readwrite')
    const store = tx.objectStore('meta')
    store.put({ key, value, updatedAt: new Date().toISOString() })
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
}

export async function getMeta<T = any>(key: string): Promise<T | null> {
  const db = await openDatabase()
  return new Promise((resolve, reject) => {
    const tx = db.transaction('meta', 'readonly')
    const store = tx.objectStore('meta')
    const req = store.get(key)
    req.onsuccess = () => resolve(req.result ? req.result.value : null)
    req.onerror = () => reject(req.error)
  })
}
