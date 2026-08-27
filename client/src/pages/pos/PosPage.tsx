import { useState, useMemo, useEffect, useCallback } from 'react'
import {
  Search, Plus, Minus, Trash2, ShoppingBag,
  Tag, Hash, ChevronDown, X, Loader2, Barcode, User as UserIcon, Percent,
  CheckCircle2, RotateCcw, Wifi, WifiOff, RefreshCw, Database
} from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'
import { normalizeBarcode } from '@/lib/barcode'
import { useCartStore } from '@/store/cartStore'
import type { DiscountType } from '@/store/cartStore'
import { useAuthStore } from '@/store/authStore'
import type { Product, Customer, CartItem } from '@/types'
import PaymentModal from './PaymentModal'
import ShiftControlWidget from '@/components/pos/ShiftControlWidget'
import ManagerOverrideModal from '@/components/pos/ManagerOverrideModal'
import type { OverrideActionType, OverrideDetails } from '@/components/pos/ManagerOverrideModal'
import OfflineSyncModal from '@/components/pos/OfflineSyncModal'
import { useOfflineStore } from '@/store/offlineStore'
import { useOfflineSync } from '@/hooks/useOfflineSync'
import { getCachedProducts, getCachedCustomers, getCachedProductByBarcode } from '@/lib/offlineDb'
import api from '@/lib/api'
import { useBarcodeScanner } from '@/hooks/useBarcodeScanner'

const generateOrderNo = () => `ORD-${Date.now().toString().slice(-6)}`

export default function PosPage() {
  const { activeBranchId, activeBranchName } = useAuthStore()
  useOfflineSync()
  const { isOnline, pendingCount, isSyncing, cacheCatalog, cacheCustomersList } = useOfflineStore()

  const [products, setProducts]           = useState<Product[]>([])
  const [categories, setCategories]       = useState<string[]>(['All'])
  const [loading, setLoading]             = useState(true)
  const [search, setSearch]               = useState('')
  const [category, setCategory]           = useState('All')
  const [orderNo]                         = useState(generateOrderNo)
  const [showPayment, setShowPayment]     = useState(false)
  const [showOfflineModal, setShowOfflineModal] = useState(false)
  const [isCatalogCached, setIsCatalogCached] = useState(false)
  const [discountInput, setDiscountInput] = useState('')
  const [discountMode, setDiscountMode]   = useState<DiscountType>('fixed')
  const [showDiscount, setShowDiscount]   = useState(false)
  const [scanning, setScanning]           = useState(false)
  const [scanMessage, setScanMessage]     = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Manager Override Security States
  const [overrideModal, setOverrideModal] = useState<{
    isOpen: boolean
    action: OverrideActionType
    title?: string
    description?: string
    details?: OverrideDetails
    onAuthorize: (res: { authorizer: { username: string }; reason: string }) => void
  }>({
    isOpen: false,
    action: 'ITEM_VOID',
    onAuthorize: () => {}
  })

  // Price Override Prompt State
  const [priceOverrideTarget, setPriceOverrideTarget] = useState<{
    item: CartItem
    newPrice: string
  } | null>(null)

  // Security action alert toast
  const [securityAlert, setSecurityAlert] = useState<string | null>(null)

  // Customer selection
  const [customers, setCustomers]         = useState<Customer[]>([])
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)
  const [showCustomerSearch, setShowCustomerSearch] = useState(false)
  const [customerSearch, setCustomerSearch] = useState('')

  // Quick Add Customer states
  const [showQuickAdd, setShowQuickAdd] = useState(false)
  const [newCustName, setNewCustName] = useState('')
  const [newCustPhone, setNewCustPhone] = useState('')
  const [newCustEmail, setNewCustEmail] = useState('')
  const [addingCustomer, setAddingCustomer] = useState(false)
  const [addCustError, setAddCustError] = useState('')
  const [mobileTab, setMobileTab] = useState<'products' | 'cart'>('products')

  const handleQuickAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newCustName.trim()) {
      setAddCustError('Customer name is required')
      return
    }

    setAddingCustomer(true)
    setAddCustError('')
    try {
      const payload = {
        name: newCustName.trim(),
        phone: newCustPhone.trim() || undefined,
        email: newCustEmail.trim().toLowerCase() || undefined,
      }
      const { data } = await api.post('/customers', payload)
      setCustomers(prev => [data, ...prev])
      setSelectedCustomer(data)
      setNewCustName('')
      setNewCustPhone('')
      setNewCustEmail('')
      setShowQuickAdd(false)
    } catch (err: any) {
      console.error(err)
      const msg = err.response?.data?.message ?? 'Failed to add customer'
      setAddCustError(msg)
    } finally {
      setAddingCustomer(false)
    }
  }

  const {
    items, addItem, removeItem, updateQty,
    overridePrice, resetPrice, clearCart,
    setDiscount, setVat, discountType,
    discountValue, discountAmount, subtotal, tax, total,
    vatEnabled, vatRate
  } = useCartStore()

  const fetchCatalogData = useCallback(async () => {
    setLoading(true)
    const params: any = { limit: 500, posMode: 'true' }
    if (activeBranchId) params.branchId = activeBranchId

    try {
      const [prodRes, custRes] = await Promise.all([
        api.get('/products', { params }),
        api.get('/customers', { params: { limit: 500 } })
      ])

      const prods: Product[] = prodRes.data.products || []
      const custs: Customer[] = custRes.data.customers || []

      setProducts(prods)
      const cats = ['All', ...Array.from(new Set(prods.map(p => p.Category?.name ?? p.category ?? 'Uncategorized')))]
      setCategories(cats)
      setCustomers(custs)
      setIsCatalogCached(true)

      // Background cache to IndexedDB
      await cacheCatalog(prods)
      await cacheCustomersList(custs)
    } catch (err) {
      console.warn('Online catalog load failed, loading from local IndexedDB cache...', err)
      const [cachedProds, cachedCusts] = await Promise.all([
        getCachedProducts(),
        getCachedCustomers()
      ])

      if (cachedProds.length > 0) {
        setProducts(cachedProds)
        const cats = ['All', ...Array.from(new Set(cachedProds.map(p => p.Category?.name ?? p.category ?? 'Uncategorized')))]
        setCategories(cats)
        setIsCatalogCached(true)
      }
      if (cachedCusts.length > 0) {
        setCustomers(cachedCusts)
      }
    } finally {
      setLoading(false)
    }
  }, [activeBranchId, cacheCatalog, cacheCustomersList])

  useEffect(() => {
    fetchCatalogData()
  }, [fetchCatalogData])

  const filtered = useMemo(() =>
    products.filter(p => {
      const catName = p.Category?.name ?? p.category ?? ''
      const matchSearch   = p.name.toLowerCase().includes(search.toLowerCase()) ||
                            (p.sku ?? '').toLowerCase().includes(search.toLowerCase()) ||
                            (p.barcode ?? '').toLowerCase().includes(search.toLowerCase())
      const matchCategory = category === 'All' || catName === category
      return matchSearch && matchCategory
    }),
    [products, search, category]
  )

  const filteredCustomers = useMemo(() =>
    customers.filter(c =>
      c.name.toLowerCase().includes(customerSearch.toLowerCase()) ||
      (c.phone ?? '').includes(customerSearch)
    ),
    [customers, customerSearch]
  )

  const itemCount = items.reduce((s, i) => s + i.quantity, 0)

  // ── High-Risk Security Overrides ─────────────────────────────────────────────

  // 1. Item Void Request
  const handleRequestItemVoid = (item: CartItem) => {
    const origUnitPrice = item.customPrice ?? Number(item.product.price)
    setOverrideModal({
      isOpen: true,
      action: 'ITEM_VOID',
      title: 'Authorize Item Void',
      description: `Removing ${item.quantity}x ${item.product.name} (${formatCurrency(origUnitPrice * item.quantity)}) from cart.`,
      details: {
        productName: item.product.name,
        sku: item.product.sku,
        quantity: item.quantity,
        originalPrice: origUnitPrice,
        totalPrice: item.subtotal
      },
      onAuthorize: (res) => {
        removeItem(item.product.id, item.unitBarcode)
        setSecurityAlert(`Item voided: ${item.product.name} (Authorized by ${res.authorizer.username})`)
        setTimeout(() => setSecurityAlert(null), 4000)
      }
    })
  }

  // 2. Entire Cart Void / Clear Request
  const handleRequestCartClear = () => {
    if (items.length === 0) return
    setOverrideModal({
      isOpen: true,
      action: 'CART_CLEAR',
      title: 'Authorize Cart Void / Reset',
      description: `Voiding all ${items.length} item line(s) (${formatCurrency(total())}) in this transaction.`,
      details: {
        cartItemCount: items.length,
        subtotal: subtotal(),
        total: total()
      },
      onAuthorize: (res) => {
        clearCart()
        setSecurityAlert(`Cart voided (${items.length} items) (Authorized by ${res.authorizer.username})`)
        setTimeout(() => setSecurityAlert(null), 4000)
      }
    })
  }

  // 3. Manual Line / Order Discount Request
  const handleRequestApplyDiscount = () => {
    const val = parseFloat(discountInput)
    if (isNaN(val) || val <= 0) return
    const gross = subtotal() + tax()
    const calcAmount = discountMode === 'percentage'
      ? Math.min(parseFloat(((val / 100) * gross).toFixed(2)), gross)
      : Math.min(val, gross)

    setOverrideModal({
      isOpen: true,
      action: 'MANUAL_DISCOUNT',
      title: 'Authorize Manual Discount',
      description: `Applying ${discountMode === 'percentage' ? val + '%' : formatCurrency(val)} discount (-${formatCurrency(calcAmount)}) to transaction.`,
      details: {
        discountType: discountMode,
        discountValue: val,
        discountAmount: calcAmount,
        subtotal: subtotal()
      },
      onAuthorize: (res) => {
        setDiscount(discountMode, val)
        setShowDiscount(false)
        setSecurityAlert(`Manual discount applied (-${formatCurrency(calcAmount)}) (Authorized by ${res.authorizer.username})`)
        setTimeout(() => setSecurityAlert(null), 4000)
      }
    })
  }

  // 4. Price Override Request
  const handleConfirmPriceOverride = (item: CartItem, newPriceStr: string) => {
    const newPrice = parseFloat(newPriceStr)
    if (isNaN(newPrice) || newPrice < 0) return
    const origPrice = item.originalPrice ?? Number(item.product.price)

    setPriceOverrideTarget(null)

    setOverrideModal({
      isOpen: true,
      action: 'PRICE_OVERRIDE',
      title: 'Authorize Price Override',
      description: `Overriding unit price for "${item.product.name}" from ${formatCurrency(origPrice)} to ${formatCurrency(newPrice)}.`,
      details: {
        productName: item.product.name,
        sku: item.product.sku,
        originalPrice: origPrice,
        newPrice: newPrice,
        quantity: item.quantity
      },
      onAuthorize: (res) => {
        overridePrice(item.product.id, newPrice, res.reason, res.authorizer.username, item.unitBarcode)
        setSecurityAlert(`Price overridden for ${item.product.name} to ${formatCurrency(newPrice)} (Authorized by ${res.authorizer.username})`)
        setTimeout(() => setSecurityAlert(null), 4000)
      }
    })
  }

  const addScannedProduct = (product: Product) => {
    if ((product.stockQuantity ?? 0) <= 0) {
      setScanMessage({ type: 'error', text: `${product.name} is out of stock` })
      return
    }

    addItem(product)
    setSearch('')
    setCategory('All')
    setScanMessage({ type: 'success', text: `Added ${product.name}` })
  }

  useBarcodeScanner((barcode) => {
    handleScanSubmit(barcode)
  })

  const handleScanSubmit = async (scannedBarcode?: string) => {
    const rawBarcode = typeof scannedBarcode === 'string' ? scannedBarcode : search
    const barcode = normalizeBarcode(rawBarcode)
    if (!barcode) return

    // 1. Check in-memory products
    const localMatch = products.find(p => 
      normalizeBarcode(p.barcode ?? '') === barcode || 
      (p.sku && p.sku.toLowerCase() === barcode.toLowerCase())
    )
    if (localMatch) {
      addScannedProduct(localMatch)
      return
    }

    // 2. Check IndexedDB cached products
    const cachedMatch = await getCachedProductByBarcode(barcode)
    if (cachedMatch) {
      addScannedProduct(cachedMatch)
      return
    }

    // 3. If online, fetch from backend
    if (isOnline && navigator.onLine) {
      setScanning(true)
      setScanMessage(null)
      try {
        const params: any = {}
        if (activeBranchId) params.branchId = activeBranchId
        const { data } = await api.get(`/products/barcode/${encodeURIComponent(barcode)}`, { params })
        addScannedProduct(data)
      } catch (err: unknown) {
        const msg = (err as { response?: { data?: { message?: string } } })?.response?.data?.message
        setScanMessage({ type: 'error', text: msg ?? `No product found for barcode ${barcode}` })
      } finally {
        setScanning(false)
      }
    } else {
      setScanMessage({ type: 'error', text: `Product not found in local offline catalog for barcode ${barcode}` })
    }
  }

  const handleCheckout = () => {
    if (items.length === 0) return
    setShowPayment(true)
  }

  const handlePaymentComplete = () => {
    setShowPayment(false)
    clearCart()
    setDiscountInput('')
    setDiscountMode('fixed')
    setSelectedCustomer(null)
  }

  return (
    <>
      {/* Mobile Tab Switcher */}
      <div className="sm:hidden flex bg-white border-b border-gray-100 shrink-0">
        <button
          onClick={() => setMobileTab('products')}
          className={cn(
            'flex-1 py-3 text-xs font-bold text-center transition-colors',
            mobileTab === 'products'
              ? 'text-[var(--sf-orange)] border-b-2 border-[var(--sf-orange)]'
              : 'text-gray-400'
          )}
        >
          Products ({filtered.length})
        </button>
        <button
          onClick={() => setMobileTab('cart')}
          className={cn(
            'flex-1 py-3 text-xs font-bold text-center transition-colors relative',
            mobileTab === 'cart'
              ? 'text-[var(--sf-orange)] border-b-2 border-[var(--sf-orange)]'
              : 'text-gray-400'
          )}
        >
          Cart
          {itemCount > 0 && (
            <span className="ml-1.5 inline-flex items-center justify-center w-4 h-4 rounded-full bg-[var(--sf-orange)] text-white text-[9px] font-bold">
              {itemCount}
            </span>
          )}
        </button>
      </div>

      <div className="flex h-[calc(100vh-64px)] sm:h-[calc(100vh-64px)] overflow-hidden">
        {/* ── Left: Product Panel ─────────────────────────────────────────── */}
        <div className={cn(
          'flex-1 flex flex-col min-w-0 overflow-hidden bg-[var(--sf-bg)]',
          // On mobile, hide when cart tab is active
          mobileTab === 'cart' ? 'hidden sm:flex' : 'flex'
        )}>

          {/* Toolbar */}
          <div className="px-6 pt-4 pb-3 flex flex-col gap-2.5">
            {/* Shift & Till Session Control & Offline Status Pill */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2">
              <div className="flex-1 min-w-0">
                <ShiftControlWidget />
              </div>

              <button
                type="button"
                onClick={() => setShowOfflineModal(true)}
                className={cn(
                  'px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 shrink-0 border cursor-pointer shadow-2xs',
                  !isOnline
                    ? 'bg-red-50 text-red-700 border-red-200 hover:bg-red-100'
                    : isSyncing
                      ? 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 animate-pulse'
                      : pendingCount > 0
                        ? 'bg-amber-50 text-amber-800 border-amber-200 hover:bg-amber-100'
                        : 'bg-emerald-50 text-emerald-800 border-emerald-200/80 hover:bg-emerald-100'
                )}
                title="View local IndexedDB catalog & offline sync queue"
              >
                {!isOnline ? (
                  <>
                    <WifiOff size={14} className="text-red-500" />
                    <span>Offline ({pendingCount} queued)</span>
                  </>
                ) : isSyncing ? (
                  <>
                    <RefreshCw size={14} className="animate-spin text-blue-600" />
                    <span>Syncing ({pendingCount})…</span>
                  </>
                ) : pendingCount > 0 ? (
                  <>
                    <Database size={14} className="text-amber-600" />
                    <span>{pendingCount} Pending Sync</span>
                  </>
                ) : (
                  <>
                    <Wifi size={14} className="text-emerald-600" />
                    <span>Online Cache Ready</span>
                  </>
                )}
              </button>
            </div>

            {/* Offline Alert Banner */}
            {!isOnline && (
              <div className="bg-red-500/10 border border-red-200 text-red-800 px-3.5 py-2 rounded-xl text-xs flex items-center justify-between gap-2 animate-in fade-in">
                <div className="flex items-center gap-2">
                  <WifiOff size={14} className="text-red-600 shrink-0" />
                  <span className="font-bold">Offline Resilience Active:</span>
                  <span className="text-red-700">Sales are saved to local IndexedDB and will auto-sync when connection returns.</span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowOfflineModal(true)}
                  className="text-xs font-black text-red-900 underline hover:no-underline whitespace-nowrap cursor-pointer"
                >
                  View Queue ({pendingCount})
                </button>
              </div>
            )}

            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={18} />
              <input
                type="text"
                placeholder="Search products or scan barcode, then press Enter..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleScanSubmit()
                  }
                }}
                className="w-full pl-11 pr-4 py-3 bg-white rounded-xl shadow-sm border border-transparent focus:border-[var(--sf-orange)] focus:ring-2 focus:ring-[var(--sf-orange)]/20 outline-none text-sm transition"
              />
              {scanning ? (
                <Loader2 size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--sf-orange)] animate-spin" />
              ) : search && (
                <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  <X size={16} />
                </button>
              )}
            </div>

            {scanMessage && (
              <div className={cn(
                'flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold',
                scanMessage.type === 'success'
                  ? 'bg-green-50 border-green-100 text-green-700'
                  : 'bg-red-50 border-red-100 text-red-700'
              )}>
                <Barcode size={14} />
                {scanMessage.text}
              </div>
            )}

            <div className="flex gap-2 overflow-x-auto scrollbar-hide pb-0.5">
              {categories.map(cat => (
                <button
                  key={cat}
                  onClick={() => setCategory(cat)}
                  className={cn(
                    'px-4 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all border cursor-pointer',
                    category === cat
                      ? 'bg-[var(--sf-orange)] text-white border-[var(--sf-orange)] shadow-sm'
                      : 'bg-white text-gray-500 border-gray-200 hover:border-[var(--sf-orange)] hover:text-[var(--sf-orange)]'
                  )}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Product Grid */}
          <div className="flex-1 overflow-y-auto px-6 pb-6">
            {loading ? (
              <div className="h-full flex items-center justify-center text-gray-400 gap-3">
                <Loader2 size={28} className="animate-spin" />
                <span className="text-sm">Loading products…</span>
              </div>
            ) : filtered.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-gray-300 gap-3">
                <ShoppingBag size={48} strokeWidth={1.2} />
                <p className="text-sm">No products found</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-3">
                {filtered.map(product => {
                  const inCart     = items.find(i => i.product.id === product.id)
                  const stock      = product.stockQuantity ?? 0
                  const outOfStock = stock === 0
                  return (
                    <button
                      key={product.id}
                      onClick={() => !outOfStock && addItem(product)}
                      disabled={outOfStock}
                      className={cn(
                        'relative flex flex-col text-left bg-white rounded-2xl p-4 transition-all group border-2',
                        outOfStock
                          ? 'opacity-50 cursor-not-allowed border-transparent'
                          : inCart
                            ? 'border-[var(--sf-orange)] shadow-md shadow-orange-100'
                            : 'border-transparent hover:border-[var(--sf-orange)]/40 hover:shadow-md'
                      )}
                    >
                      {inCart && (
                        <span className="absolute top-3 right-3 w-5 h-5 rounded-full bg-[var(--sf-orange)] text-white text-[10px] font-bold flex items-center justify-center">
                          {inCart.quantity}
                        </span>
                      )}

                      <div className="aspect-square bg-gray-50 rounded-xl mb-3 flex items-center justify-center text-gray-200 overflow-hidden">
                        {product.image
                          ? <img src={product.image} alt={product.name} className="w-full h-full object-cover" />
                          : <ShoppingBag size={36} strokeWidth={1} className="group-hover:scale-110 transition-transform text-gray-300" />
                        }
                      </div>

                      <p className="text-xs text-gray-400 mb-0.5">{product.Category?.name ?? product.category}</p>
                      <h3 className="font-semibold text-[var(--sf-text)] text-sm leading-tight line-clamp-2 mb-2">{product.name}</h3>
                      {product.barcode && (
                        <p className="text-[10px] font-mono text-gray-300 mb-2 truncate">{product.barcode}</p>
                      )}

                      <div className="mt-auto flex items-center justify-between">
                        <span className="font-bold text-[var(--sf-orange)] text-sm">{formatCurrency(Number(product.price))}</span>
                        <span className={cn(
                          'text-[10px] px-2 py-0.5 rounded-full font-semibold',
                          stock > 10 ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-500'
                        )}>
                          {stock}
                        </span>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>
        <aside className={cn(
          'sm:w-[360px] xl:w-[400px] sm:shrink-0 bg-white flex flex-col border-l border-gray-100',
          // On mobile: full width when cart tab active, hidden otherwise
          mobileTab === 'cart' ? 'flex w-full' : 'hidden sm:flex'
        )}>

          {securityAlert && (
            <div className="mx-4 mt-3 p-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold rounded-xl flex items-center gap-2 animate-in slide-in-from-top-2 duration-200 shadow-xs">
              <CheckCircle2 size={15} className="text-emerald-600 shrink-0" />
              <span className="truncate">{securityAlert}</span>
            </div>
          )}

          <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Hash size={16} className="text-[var(--sf-orange)]" />
              <span className="font-bold text-[var(--sf-text)] text-sm">{orderNo}</span>
            </div>
            <div className="flex items-center gap-2">
              {itemCount > 0 && (
                <span className="text-xs bg-[var(--sf-orange)]/10 text-[var(--sf-orange)] font-semibold px-2 py-0.5 rounded-full">
                  {itemCount} item{itemCount > 1 ? 's' : ''}
                </span>
              )}
              <button
                onClick={handleRequestCartClear}
                disabled={items.length === 0}
                className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                title="Void entire cart (Manager PIN required)"
                aria-label="Clear cart"
              >
                <Trash2 size={16} />
              </button>
            </div>
          </div>

          <div className="px-5 py-2 bg-orange-50/40 border-b border-orange-100/30 flex items-center justify-between text-[9px] font-bold text-[var(--sf-orange)] uppercase tracking-wider shrink-0">
            <span>Checkout Location:</span>
            <span>📍 {activeBranchName || 'Global Total'}</span>
          </div>

          {/* Customer Selection */}
          <div className="px-4 py-3 border-b border-gray-50">
            {selectedCustomer ? (
              <div className="flex items-center justify-between bg-orange-50 border border-orange-100 rounded-xl px-4 py-2.5">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-[var(--sf-orange)] flex items-center justify-center text-white">
                    <UserIcon size={14} />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[var(--sf-text)]">{selectedCustomer.name}</p>
                    <p className="text-[10px] text-orange-600">{selectedCustomer.phone || 'No phone'}</p>
                  </div>
                </div>
                <button 
                  onClick={() => setSelectedCustomer(null)}
                  className="p-1 hover:bg-orange-100 rounded-md text-orange-400 transition-colors"
                >
                  <X size={14} />
                </button>
              </div>
            ) : showQuickAdd ? (
              <form onSubmit={handleQuickAddCustomer} className="bg-gray-50/50 border border-gray-100 rounded-2xl p-4 space-y-3 animate-in fade-in slide-in-from-top-2 duration-200">
                <div className="flex items-center justify-between">
                  <h4 className="text-[10px] font-bold text-[var(--sf-blue)] uppercase tracking-wider">Quick Add Customer</h4>
                  <button 
                    type="button"
                    onClick={() => {
                      setShowQuickAdd(false)
                      setAddCustError('')
                      setNewCustName('')
                      setNewCustPhone('')
                      setNewCustEmail('')
                    }}
                    className="p-1 hover:bg-gray-200 rounded-md text-gray-400 transition-colors"
                  >
                    <X size={12} />
                  </button>
                </div>

                {addCustError && (
                  <p className="text-[10px] text-red-600 font-bold bg-red-50 p-2 rounded-lg border border-red-100">{addCustError}</p>
                )}

                <div className="space-y-2">
                  <input
                    type="text"
                    required
                    placeholder="Customer Name *"
                    value={newCustName}
                    onChange={e => setNewCustName(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-gray-100 rounded-xl focus:border-[var(--sf-orange)] focus:ring-1 focus:ring-[var(--sf-orange)] outline-none transition"
                    autoFocus
                  />
                  <input
                    type="tel"
                    placeholder="Phone Number (optional)"
                    value={newCustPhone}
                    onChange={e => setNewCustPhone(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-gray-100 rounded-xl focus:border-[var(--sf-orange)] focus:ring-1 focus:ring-[var(--sf-orange)] outline-none transition"
                  />
                  <input
                    type="email"
                    placeholder="Email Address (optional)"
                    value={newCustEmail}
                    onChange={e => setNewCustEmail(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-white border border-gray-100 rounded-xl focus:border-[var(--sf-orange)] focus:ring-1 focus:ring-[var(--sf-orange)] outline-none transition"
                  />
                </div>

                <div className="flex gap-2 justify-end pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowQuickAdd(false)
                      setAddCustError('')
                      setNewCustName('')
                      setNewCustPhone('')
                      setNewCustEmail('')
                    }}
                    className="px-3 py-1.5 rounded-lg border border-gray-200 text-[10px] font-bold text-gray-500 hover:bg-gray-100 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={addingCustomer}
                    className="px-3 py-1.5 rounded-lg bg-[var(--sf-orange)] text-white text-[10px] font-bold hover:bg-[#d95316] transition-colors flex items-center gap-1.5 disabled:opacity-60"
                  >
                    {addingCustomer ? (
                      <>
                        <Loader2 size={10} className="animate-spin" /> Adding...
                      </>
                    ) : (
                      'Save Customer'
                    )}
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <button
                    onClick={() => setShowCustomerSearch(!showCustomerSearch)}
                    className="w-full flex items-center justify-between px-4 py-2.5 bg-gray-50 border border-gray-100 rounded-xl text-gray-400 hover:bg-gray-100 transition-all"
                  >
                    <div className="flex items-center gap-2">
                      <UserIcon size={14} />
                      <span className="text-xs font-semibold">Select Customer (Optional)</span>
                    </div>
                    <ChevronDown size={14} className={cn('transition-transform', showCustomerSearch && 'rotate-180')} />
                  </button>

                  {showCustomerSearch && (
                    <div className="absolute top-full left-0 right-0 mt-1 z-20 bg-white rounded-xl shadow-xl border border-gray-100 overflow-hidden animate-in fade-in slide-in-from-top-2">
                      <div className="p-2 border-b border-gray-50">
                        <div className="relative">
                          <Search className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-300" size={12} />
                          <input
                            type="text"
                            placeholder="Search customers..."
                            value={customerSearch}
                            onChange={e => setCustomerSearch(e.target.value)}
                            className="w-full pl-8 pr-3 py-1.5 text-xs bg-gray-50 rounded-lg outline-none focus:bg-white focus:ring-1 focus:ring-[var(--sf-orange)]"
                            autoFocus
                          />
                        </div>
                      </div>
                      <div className="max-h-48 overflow-y-auto">
                        {filteredCustomers.length === 0 ? (
                          <div className="p-4 text-center">
                            <p className="text-[10px] text-gray-400">No customers found</p>
                            <button
                              type="button"
                              onClick={() => {
                                setShowCustomerSearch(false)
                                setShowQuickAdd(true)
                                const searchVal = customerSearch.trim()
                                if (searchVal) {
                                  if (searchVal.includes('@')) {
                                    setNewCustEmail(searchVal)
                                  } else if (/^\+?\d{6,15}$/.test(searchVal)) {
                                    setNewCustPhone(searchVal)
                                  } else {
                                    setNewCustName(searchVal)
                                  }
                                }
                                setCustomerSearch('')
                              }}
                              className="mt-2 text-[10px] font-bold text-[var(--sf-orange)] hover:underline inline-flex items-center gap-1"
                            >
                              <Plus size={10} /> Add new customer
                            </button>
                          </div>
                        ) : (
                          filteredCustomers.map(c => (
                            <button
                              key={c.id}
                              onClick={() => {
                                setSelectedCustomer(c)
                                setShowCustomerSearch(false)
                                setCustomerSearch('')
                              }}
                              className="w-full text-left px-4 py-2 hover:bg-orange-50 transition-colors border-b border-gray-50 last:border-0"
                            >
                              <p className="text-xs font-bold text-[var(--sf-text)]">{c.name}</p>
                              <p className="text-[10px] text-gray-400">{c.phone || 'No phone'}</p>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setShowQuickAdd(true)}
                  className="p-2.5 bg-[var(--sf-orange)]/10 hover:bg-[var(--sf-orange)] text-[var(--sf-orange)] hover:text-white rounded-xl border border-[var(--sf-orange)]/10 hover:border-transparent transition-all flex items-center justify-center shrink-0"
                  title="Add New Customer"
                >
                  <Plus size={16} />
                </button>
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-2">
            {items.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-gray-300 gap-3 select-none">
                <ShoppingBag size={56} strokeWidth={1} />
                <p className="text-sm font-medium">Add items to get started</p>
              </div>
            ) : (
              items.map(item => {
                const currentUnitPrice = item.customPrice !== undefined ? item.customPrice : Number(item.product.price)
                const isOverridden = item.isPriceOverridden

                return (
                  <div
                    key={item.product.id + (item.unitBarcode || '')}
                    className="flex flex-col gap-1.5 p-3 rounded-xl bg-gray-50 hover:bg-gray-100/80 transition-colors group border border-transparent hover:border-gray-200/80"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-[var(--sf-text)] line-clamp-1">{item.product.name}</p>
                        {item.unitBarcode && (
                          <p className="text-[10px] font-mono text-[var(--sf-orange)] uppercase">Unit: {item.unitBarcode}</p>
                        )}
                        {item.product.unitInfo?.expiryDate && (
                          <p className="text-[10px] text-red-500 font-medium">Exp: {new Date(item.product.unitInfo.expiryDate).toLocaleDateString()}</p>
                        )}
                      </div>

                      {/* Line Item Total & Void Button */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-sm font-bold text-[var(--sf-text)] text-right">
                          {formatCurrency(item.quantity * currentUnitPrice)}
                        </span>
                        <button
                          onClick={() => handleRequestItemVoid(item)}
                          className="opacity-60 group-hover:opacity-100 p-1 rounded text-gray-400 hover:text-red-600 hover:bg-red-50 transition-all cursor-pointer"
                          title="Void Item (Manager PIN required)"
                          aria-label="Remove item"
                        >
                          <X size={15} />
                        </button>
                      </div>
                    </div>

                    {/* Unit Price, Price Override Trigger & Qty Controls */}
                    <div className="flex items-center justify-between pt-1 border-t border-gray-100">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {isOverridden ? (
                          <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-200/80 px-2 py-0.5 rounded-lg">
                            <span className="text-[10px] line-through text-gray-400">{formatCurrency(item.originalPrice ?? Number(item.product.price))}</span>
                            <span className="text-xs font-black text-amber-700">{formatCurrency(currentUnitPrice)}</span>
                            <button
                              onClick={() => resetPrice(item.product.id, item.unitBarcode)}
                              className="text-[9px] text-amber-700 hover:text-red-600 hover:underline flex items-center gap-0.5 ml-1"
                              title="Reset to regular price"
                            >
                              <RotateCcw size={10} /> Reset
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-gray-500 font-medium">
                            {formatCurrency(currentUnitPrice)} each
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={() => setPriceOverrideTarget({ item, newPrice: String(currentUnitPrice) })}
                          className="p-1 text-gray-400 hover:text-amber-600 hover:bg-amber-50 rounded-md transition-colors"
                          title="Override Price (Manager PIN required)"
                        >
                          <Tag size={12} />
                        </button>
                      </div>

                      {/* Quantity Modifier */}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => {
                            if (item.quantity === 1) {
                              handleRequestItemVoid(item)
                            } else {
                              updateQty(item.product.id, item.quantity - 1, item.unitBarcode)
                            }
                          }}
                          className="w-7 h-7 rounded-lg bg-white border border-gray-200 flex items-center justify-center hover:border-[var(--sf-orange)] hover:text-[var(--sf-orange)] transition-colors cursor-pointer"
                        >
                          <Minus size={12} />
                        </button>
                        <span className="w-7 text-center text-sm font-bold text-[var(--sf-text)]">{item.quantity}</span>
                        <button
                          onClick={() => updateQty(item.product.id, item.quantity + 1, item.unitBarcode)}
                          className="w-7 h-7 rounded-lg bg-white border border-gray-200 flex items-center justify-center hover:border-[var(--sf-orange)] hover:text-[var(--sf-orange)] transition-colors cursor-pointer"
                        >
                          <Plus size={12} />
                        </button>
                      </div>
                    </div>
                  </div>
                )
              })
            )}
          </div>

          <div className="border-t border-gray-100 px-5 py-4 space-y-4">
            <div className="space-y-2 text-sm">
              <div className="flex justify-between text-gray-500">
                <span>Subtotal</span>
                <span className="font-medium text-[var(--sf-text)]">{formatCurrency(subtotal())}</span>
              </div>

              {/* VAT toggle row */}
              <div className="flex justify-between items-center">
                <button
                  onClick={() => setVat(!vatEnabled)}
                  className="flex items-center gap-2 group"
                  title={vatEnabled ? 'Click to disable VAT' : 'Click to enable VAT'}
                >
                  <div className={cn(
                    'relative w-9 h-5 rounded-full transition-colors',
                    vatEnabled ? 'bg-[var(--sf-orange)]' : 'bg-gray-200'
                  )}>
                    <span className={cn(
                      'absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform',
                      vatEnabled && 'translate-x-4'
                    )} />
                  </div>
                  <span className={cn(
                    'text-xs font-semibold flex items-center gap-1',
                    vatEnabled ? 'text-[var(--sf-orange)]' : 'text-gray-400'
                  )}>
                    <Percent size={12} />
                    VAT ({(vatRate * 100).toFixed(0)}%)
                  </span>
                </button>
                <span className={cn(
                  'font-medium text-sm',
                  vatEnabled ? 'text-[var(--sf-text)]' : 'text-gray-300 line-through'
                )}>
                  {formatCurrency(vatEnabled ? tax() : subtotal() * vatRate)}
                </span>
              </div>

              <div className="flex justify-between items-center">
                <button
                  onClick={() => setShowDiscount(v => !v)}
                  className="flex items-center gap-1 text-[var(--sf-orange)] hover:underline text-xs font-semibold"
                >
                  <Tag size={13} />
                  Discount (Manager Auth)
                  <ChevronDown size={13} className={cn('transition-transform', showDiscount && 'rotate-180')} />
                </button>
                <span className="font-medium text-green-600 text-sm">
                  {discountAmount() > 0 ? `-${formatCurrency(discountAmount())}` : formatCurrency(0)}
                </span>
              </div>

              {showDiscount && (
                <div className="space-y-2 pt-1 bg-gray-50/70 p-3 rounded-2xl border border-gray-200/60">
                  {/* Type toggle */}
                  <div className="flex rounded-lg overflow-hidden border border-gray-200 text-xs font-bold">
                    <button
                      onClick={() => setDiscountMode('fixed')}
                      className={cn(
                        'flex-1 py-1.5 transition-colors',
                        discountMode === 'fixed'
                          ? 'bg-[var(--sf-orange)] text-white'
                          : 'bg-white text-gray-400 hover:bg-gray-50'
                      )}
                    >
                      Ksh Fixed
                    </button>
                    <button
                      onClick={() => setDiscountMode('percentage')}
                      className={cn(
                        'flex-1 py-1.5 transition-colors',
                        discountMode === 'percentage'
                          ? 'bg-[var(--sf-orange)] text-white'
                          : 'bg-white text-gray-400 hover:bg-gray-50'
                      )}
                    >
                      % Off
                    </button>
                  </div>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs font-bold pointer-events-none">
                        {discountMode === 'percentage' ? '%' : 'Ksh'}
                      </span>
                      <input
                        type="number"
                        min="0"
                        max={discountMode === 'percentage' ? 100 : undefined}
                        placeholder={discountMode === 'percentage' ? '0–100' : '0.00'}
                        value={discountInput}
                        onChange={e => setDiscountInput(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-gray-200 rounded-lg focus:border-[var(--sf-orange)] outline-none"
                      />
                    </div>
                    <button
                      onClick={handleRequestApplyDiscount}
                      className="px-3 py-2 bg-[var(--sf-orange)] text-white text-xs font-bold rounded-lg hover:bg-[#d95316] transition-colors cursor-pointer"
                    >
                      Apply
                    </button>
                  </div>
                  {discountValue > 0 && (
                    <button
                      onClick={() => { setDiscount('fixed', 0); setDiscountInput('') }}
                      className="text-[10px] text-red-400 hover:text-red-600 font-semibold cursor-pointer"
                    >
                      Remove discount
                    </button>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-end justify-between pt-3 border-t border-gray-100">
              <div>
                <p className="text-[10px] uppercase tracking-widest text-gray-400 font-semibold mb-0.5">Total</p>
                <p className="text-3xl font-black text-[var(--sf-text)]">{formatCurrency(total())}</p>
              </div>
              <p className="text-xs text-gray-400 pb-1">{vatEnabled ? 'incl. VAT' : 'excl. VAT'}</p>
            </div>

            <button
              onClick={handleCheckout}
              disabled={items.length === 0}
              className="w-full bg-[var(--sf-orange)] hover:bg-[#d95316] active:scale-[0.98] text-white font-bold py-4 rounded-xl shadow-lg shadow-orange-200 transition-all disabled:opacity-40 disabled:shadow-none disabled:cursor-not-allowed text-sm uppercase tracking-widest cursor-pointer"
            >
              Proceed to Payment
            </button>
          </div>
        </aside>
      </div>

      {/* Price Override Prompt Dialog */}
      {priceOverrideTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl p-6 w-full max-w-sm shadow-2xl border border-gray-100 flex flex-col gap-4 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center border border-amber-100">
                  <Tag size={20} />
                </div>
                <div>
                  <h3 className="text-base font-black text-gray-900">Price Override</h3>
                  <p className="text-xs text-gray-500 line-clamp-1">{priceOverrideTarget.item.product.name}</p>
                </div>
              </div>
              <button
                onClick={() => setPriceOverrideTarget(null)}
                className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 flex items-center justify-center"
              >
                <X size={15} />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold uppercase tracking-wider text-gray-500">
                New Unit Price (Ksh)
              </label>
              <input
                type="number"
                min="0"
                step="any"
                required
                value={priceOverrideTarget.newPrice}
                onChange={e => setPriceOverrideTarget({ ...priceOverrideTarget, newPrice: e.target.value })}
                placeholder="0.00"
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl font-black text-2xl text-gray-900 focus:bg-white focus:border-[var(--sf-orange)] transition-all outline-hidden text-center"
                autoFocus
              />
              <p className="text-[11px] text-gray-400 text-center">
                Original Price: {formatCurrency(Number(priceOverrideTarget.item.product.price))}
              </p>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setPriceOverrideTarget(null)}
                className="flex-1 py-3 px-4 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleConfirmPriceOverride(priceOverrideTarget.item, priceOverrideTarget.newPrice)}
                className="flex-1 py-3 px-4 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black shadow-md flex items-center justify-center gap-1.5"
              >
                <span>Continue</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manager Authorization PIN Modal */}
      <ManagerOverrideModal
        isOpen={overrideModal.isOpen}
        action={overrideModal.action}
        title={overrideModal.title}
        description={overrideModal.description}
        details={overrideModal.details}
        onClose={() => setOverrideModal(prev => ({ ...prev, isOpen: false }))}
        onSuccess={(result) => overrideModal.onAuthorize(result)}
      />

      {/* Offline Sync Queue Manager Modal */}
      <OfflineSyncModal
        isOpen={showOfflineModal}
        onClose={() => setShowOfflineModal(false)}
        onRefreshCatalog={fetchCatalogData}
      />

      {showPayment && (
        <PaymentModal
          total={total()}
          cartItems={items}
          discountType={discountType}
          discountValue={discountValue}
          discountAmount={discountAmount()}
          vatEnabled={vatEnabled}
          vatAmount={tax()}
          customerId={selectedCustomer?.id}
          customerName={selectedCustomer?.name}
          customerPhone={selectedCustomer?.phone}
          onClose={() => setShowPayment(false)}
          onComplete={handlePaymentComplete}
        />
      )}
    </>
  )
}

