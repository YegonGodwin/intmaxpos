import { useState, useMemo, useEffect, useCallback, useRef } from 'react'
import {
  Search, Plus, Edit2, Trash2, AlertTriangle,
  Archive, Layers, DollarSign, X, Check, Package, Loader2, Barcode, Printer,
  UploadCloud, ChevronDown, Split, ScanLine, Sparkles, CircleOff
} from 'lucide-react'
import { cn, formatCurrency } from '@/lib/utils'
import { code128Svg, normalizeBarcode, formatBarcodeDisplay } from '@/lib/barcode'
import type { Product, Category, Branch, StockAllocation } from '@/types'
import api from '@/lib/api'
import { useAuthStore } from '@/store/authStore'

const LOW_STOCK_THRESHOLD = 10
const MAX_STOCK_DISPLAY   = 60

// Mirrors the server's multer limit (10MB). Files larger than this are shrunk
// to a WebP data URI on the client BEFORE being sent, so the upload still flows
// through Cloudinary (which enforces the final .webp) instead of bouncing off
// a 413 and degrading to a local fallback image.
const MAX_CLOUDINARY_UPLOAD_BYTES = 10 * 1024 * 1024

type StockStatus = 'in-stock' | 'low-stock' | 'out-of-stock'

function getStockStatus(stock: number): StockStatus {
  if (stock === 0) return 'out-of-stock'
  if (stock <= LOW_STOCK_THRESHOLD) return 'low-stock'
  return 'in-stock'
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

const STOCK_STYLE: Record<StockStatus, { badge: string; bar: string; label: string }> = {
  'in-stock':     { badge: 'bg-green-50 text-green-700',  bar: 'bg-green-500',  label: 'In Stock'     },
  'low-stock':    { badge: 'bg-amber-50 text-amber-700',  bar: 'bg-amber-500',  label: 'Low Stock'    },
  'out-of-stock': { badge: 'bg-red-50   text-red-600',    bar: 'bg-red-400',    label: 'Out of Stock' },
}

const EMPTY_FORM = { name: '', price: '', categoryId: '', stock: '', sku: '', barcode: '', costPrice: '', unit: 'pcs', image: '', branchId: '' }
type FormState = typeof EMPTY_FORM
type BarcodeMode = 'manufacturer' | 'internal' | 'none'

export default function ProductsPage() {
  const { activeBranchId, activeBranchName, user } = useAuthStore()
  const isAdmin = user?.role === 'admin'
  const [products, setProducts]       = useState<Product[]>([])
  const [categories, setCategories]   = useState<Category[]>([])
  const [branches, setBranches]       = useState<Branch[]>([])
  const [branchFilter, setBranchFilter] = useState(activeBranchId || '')
  const [loading, setLoading]         = useState(true)
  const [search, setSearch]           = useState('')
  const [catFilter, setCatFilter]     = useState('All')
  const [stockFilter, setStockFilter] = useState<'all' | StockStatus>('all')
  const [modal, setModal]             = useState<'add' | 'edit' | 'delete' | null>(null)
  const [target, setTarget]           = useState<Product | null>(null)
  const [form, setForm]               = useState<FormState>(EMPTY_FORM)
  const [barcodeMode, setBarcodeMode] = useState<BarcodeMode>('manufacturer')
  const barcodeInputRef                = useRef<HTMLInputElement>(null)
  const [errors, setErrors]           = useState<Partial<FormState>>({})
  const [saving, setSaving]           = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [bulkModal, setBulkModal]     = useState(false)
  const [bulkOverwrite, setBulkOverwrite] = useState(false)
  const [bulkLoading, setBulkLoading] = useState(false)
  const [categoryModal, setCategoryModal] = useState(false)
  const [newCatName, setNewCatName]   = useState('')
  const [addingCat, setAddingCat]     = useState(false)
  const [bulkDeleteModal, setBulkDeleteModal] = useState(false)

  // Opening-stock distribution editor (per-branch quantities for the modal)
  const [showDistribution, setShowDistribution] = useState(false)
  const [allocations, setAllocations] = useState<Record<string, number>>({})

  // Fetch active branches on mount
  useEffect(() => {
    api.get('/branches', { params: { status: 'active' } })
      .then(({ data }) => setBranches(data))
      .catch(console.error)
  }, [])

  // Sync filter with header selected branch context
  useEffect(() => {
    if (activeBranchId) {
      setBranchFilter(activeBranchId)
    }
  }, [activeBranchId])

  const fetchProducts = useCallback(async () => {
    setLoading(true)
    try {
      const params: any = { limit: 500 }
      if (branchFilter) params.branchId = branchFilter

      const [prodRes, catRes] = await Promise.all([
        api.get('/products', { params }),
        api.get('/categories'),
      ])
      setProducts(prodRes.data.products)
      setCategories(catRes.data)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }, [branchFilter])

  useEffect(() => { fetchProducts() }, [fetchProducts])

  const catOptions = ['All', ...categories.map(c => c.name)]

  const filtered = useMemo(() =>
    products.filter(p => {
      const catName     = p.Category?.name ?? ''
      const matchSearch = p.name.toLowerCase().includes(search.toLowerCase()) ||
                          (p.sku ?? '').toLowerCase().includes(search.toLowerCase()) ||
                          (p.barcode ?? '').toLowerCase().includes(search.toLowerCase())
      const matchCat    = catFilter === 'All' || catName === catFilter
      const matchStock  = stockFilter === 'all' || getStockStatus(p.stockQuantity) === stockFilter
      return matchSearch && matchCat && matchStock
    }),
    [products, search, catFilter, stockFilter]
  )

  const stats = useMemo(() => ({
    total:    products.length,
    lowStock: products.filter(p => getStockStatus(p.stockQuantity) === 'low-stock').length,
    outStock: products.filter(p => getStockStatus(p.stockQuantity) === 'out-of-stock').length,
    barcoded: products.filter(p => Boolean(p.barcode)).length,
    value:    products.reduce((s, p) => s + Number(p.price) * p.stockQuantity, 0),
  }), [products])

  // Sum of explicitly allocated units in the distribution editor
  const allocatedTotal = useMemo(
    () => Object.values(allocations).reduce((sum, q) => sum + (Number(q) || 0), 0),
    [allocations]
  )

  const resetDistribution = () => {
    setShowDistribution(false)
    setAllocations({})
  }

  const openAdd = () => {
    setForm({ ...EMPTY_FORM, branchId: branchFilter || activeBranchId || '' }); setBarcodeMode('manufacturer'); setErrors({}); setTarget(null); resetDistribution(); setModal('add')
  }
  const openEdit = (p: Product) => {
    setForm({
      name:       p.name,
      price:      String(p.price),
      categoryId: p.categoryId ?? '',
      stock:      String(p.stockQuantity),
      sku:        p.sku ?? '',
      barcode:    formatBarcodeDisplay(p.barcode) ?? '',
      costPrice:  String(p.costPrice ?? ''),
      unit:       p.unit ?? 'pcs',
      image:      p.image ?? '',
      branchId:   branchFilter || activeBranchId || '',
    })
    setBarcodeMode(p.barcodeType === 'internal' ? 'internal' : p.barcode ? 'manufacturer' : 'none'); setErrors({}); setTarget(p); resetDistribution(); setModal('edit')
  }
  const openDelete = (p: Product) => { setTarget(p); setModal('delete') }
  const closeModal = () => { setModal(null); setTarget(null) }

  const validate = (): boolean => {
    const e: Partial<FormState> = {}
    if (!form.name.trim())                                    e.name  = 'Required'
    if (!form.sku.trim())                                     e.sku   = 'Required'
    if (isNaN(Number(form.price)) || Number(form.price) <= 0) e.price = 'Enter a valid price'
    if (isNaN(Number(form.stock)) || Number(form.stock) < 0)  e.stock = 'Enter a valid stock'
    if (form.barcode && normalizeBarcode(form.barcode).length < 3) e.barcode = 'Enter at least 3 characters'

    // Distribution sanity: cannot allocate more than the opening stock
    if (allocatedTotal > Number(form.stock)) {
      e.stock = `Distributed ${allocatedTotal} exceeds opening stock (${form.stock})`
    }

    setErrors(e)
    return Object.keys(e).length === 0
  }

  /**
   * Build the stockAllocations payload from the distribution editor.
   * Any explicitly-allocated remainder (opening stock minus what was handed
   * out branch-by-branch) automatically lands in the target branch, so users
   * only need to fine-tune the branches they care about.
   */
  const buildAllocationPayload = (): StockAllocation[] | undefined => {
    const totalStock = Number(form.stock)
    if (!(totalStock > 0) || allocatedTotal <= 0) return undefined

    const list: StockAllocation[] = Object.entries(allocations)
      .map(([branchId, quantity]) => ({ branchId, quantity: Number(quantity) || 0 }))
      .filter(a => a.quantity > 0)

    if (list.length === 0) return undefined

    const remainder = totalStock - allocatedTotal
    if (remainder !== 0) {
      const fallbackBranchId = form.branchId || activeBranchId || branches[0]?.id
      if (!fallbackBranchId) return undefined
      const existing = list.find(a => a.branchId === fallbackBranchId)
      if (existing) existing.quantity += remainder
      else list.push({ branchId: fallbackBranchId, quantity: remainder })
    }

    return list
  }

  const handleSave = async () => {
    if (!validate()) return
    setSaving(true)

    // Pure/sync builder — safe to run before the network round-trip.
    const allocationPayload = buildAllocationPayload()

    // If the user started distributing but no valid allocation could be built
    // (e.g. no target branch available), fall back to the simple flow silently.
    const payload = {
      name:          form.name.trim(),
      sku:           form.sku.trim(),
      barcode:       barcodeMode === 'internal' ? form.barcode.trim().replace(/\s+/g, '').toUpperCase() || null : normalizeBarcode(form.barcode) || null,
      barcodeType:   barcodeMode === 'none' ? null : barcodeMode === 'internal' ? 'internal' : 'manufacturer_gtin',
      price:         Number(form.price),
      stockQuantity: Number(form.stock),
      costPrice:     form.costPrice ? Number(form.costPrice) : undefined,
      unit:          form.unit,
      categoryId:    form.categoryId || undefined,
      image:         form.image.trim() || null,
      branchId:      form.branchId || undefined,
      ...(allocationPayload && allocationPayload.length > 0 ? { stockAllocations: allocationPayload } : {})
    }

    try {
      let savedProduct: Product
      if (modal === 'add') {
        const { data } = await api.post('/products', payload)
        savedProduct = data
      } else {
        const { data } = await api.put(`/products/${target!.id}`, payload)
        savedProduct = data
      }
      await fetchProducts()
      closeModal()
      // Auto-print barcode labels when product has stock > 0
      if (payload.stockQuantity > 0) {
        await printBarcodesForProduct(savedProduct, payload.stockQuantity)
      }
    } catch (err: unknown) {
      const errorObj = err as { response?: { status?: number; data?: { message?: string } | string } }
      const status = errorObj.response?.status
      const rawData = errorObj.response?.data
      const msg = typeof rawData === 'object' && rawData?.message
        ? rawData.message
        : typeof rawData === 'string'
          ? rawData
          : undefined

      const isPayloadTooLarge = status === 413 || (msg && /entity too large|payload too large/i.test(msg))

      if (isPayloadTooLarge) {
        setErrors(e => ({ ...e, image: 'The selected image is too large. Please choose a smaller image file.' }))
      } else {
        setErrors(e => ({ ...e, name: msg ?? 'Save failed' }))
      }
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async () => {
    if (!target) return
    setSaving(true)
    try {
      await api.delete(`/products/${target.id}`)
      await fetchProducts()
      closeModal()
    } catch (err) {
      console.error(err)
    } finally {
      setSaving(false)
    }
  }

  const setField = (k: keyof FormState, v: string) => {
    setForm(f => ({ ...f, [k]: v }))
    setErrors(e => ({ ...e, [k]: undefined }))
  }

  // ─── Opening-stock distribution helpers ──────────────────────────────────────

  /** Give the ENTIRE opening stock to one branch (default: the selected target). */
  const allocateAllToBranch = (branchId: string) => {
    const qty = Number(form.stock) || 0
    if (!(qty > 0) || !branchId) return
    const next: Record<string, number> = {}
    branches.forEach(b => { next[b.id] = b.id === branchId ? qty : 0 })
    setAllocations(next)
  }

  /** Split the opening stock evenly across all active branches (remainder → first). */
  const distributeEvenly = () => {
    const qty = Number(form.stock) || 0
    if (!(qty > 0) || branches.length === 0) return
    const base = Math.floor(qty / branches.length)
    let leftover = qty - base * branches.length
    const next: Record<string, number> = {}
    branches.forEach(b => {
      const extra = leftover > 0 ? 1 : 0
      if (extra) leftover -= 1
      next[b.id] = base + extra
    })
    setAllocations(next)
  }

  const clearAllocations = () => setAllocations({})

  // ─── Product Image Handlers (everything lands on Cloudinary as .webp) ────────
  //
  // Strategy (defense in depth for the ".webp final format" guarantee):
  //   1. Preferred: send the ORIGINAL file bytes to POST /api/upload/image —
  //      the server re-encodes any source format to WebP on Cloudinary.
  //   2. Oversized (>10MB) or oddly-typed files are first shrunk to a WebP data
  //      URI locally so they still reach Cloudinary instead of failing.
  //   3. If the direct upload fails, retry ONCE through Cloudinary using the
  //      compressed WebP data URI (smaller JSON payload).
  //   4. Only when Cloudinary is completely unreachable do we keep the locally
  //      compressed image as a last resort.

  /** True when the server confirmed a WebP asset came back. */
  const isWebpResult = (data: { secure_url?: string; format?: string } | null | undefined): boolean =>
    Boolean(data?.secure_url) &&
    (data?.format === 'webp' || String(data?.secure_url).toLowerCase().endsWith('.webp'))

  /** POST a data URI (JSON body) to the server; Cloudinary normalizes it to .webp. */
  const uploadDataUriToCloudinary = async (dataUri: string): Promise<{ secure_url?: string; format?: string }> => {
    const { data } = await api.post('/upload/image', { image: dataUri })
    return data
  }

  const compressImageFile = (file: File, maxWidth = 800, maxHeight = 800, quality = 0.85): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onerror = () => reject(new Error('Failed to read file'))
      reader.onload = (event) => {
        const img = new Image()
        img.onerror = () => reject(new Error('Failed to load image'))
        img.onload = () => {
          let width = img.width
          let height = img.height

          if (width > maxWidth || height > maxHeight) {
            if (width / height > maxWidth / maxHeight) {
              height = Math.round((height * maxWidth) / width)
              width = maxWidth
            } else {
              width = Math.round((width * maxHeight) / height)
              height = maxHeight
            }
          }

          const canvas = document.createElement('canvas')
          canvas.width = width
          canvas.height = height
          const ctx = canvas.getContext('2d')
          if (!ctx) {
            return resolve(event.target?.result as string)
          }
          ctx.drawImage(img, 0, 0, width, height)
          // Use image/webp if supported by canvas or fallback to jpeg
          try {
            const webpUrl = canvas.toDataURL('image/webp', quality)
            if (webpUrl.startsWith('data:image/webp')) {
              return resolve(webpUrl)
            }
          } catch {
            // ignore fallback
          }
          const dataUrl = canvas.toDataURL('image/jpeg', quality)
          resolve(dataUrl)
        }
        img.src = event.target?.result as string
      }
      reader.readAsDataURL(file)
    })
  }

  const generateEmojiAvatar = (emoji: string) => {
    const canvas = document.createElement('canvas')
    canvas.width = 250
    canvas.height = 250
    const ctx = canvas.getContext('2d')
    if (!ctx) return ''

    const gradients = [
      ['#ffefec', '#ffd2cb'], // Red (Produce)
      ['#ebf4ff', '#cbe2ff'], // Blue (Dairy)
      ['#f3f0ff', '#e2d9ff'], // Purple (Beverage)
      ['#fffaf0', '#ffe8cc'], // Orange (Bakery)
      ['#f0fdf4', '#dcfce7'], // Green (Hygiene),
    ]
    const idx = emoji.charCodeAt(0) % gradients.length
    const grad = gradients[idx]
    const g = ctx.createLinearGradient(0, 0, 250, 250)
    g.addColorStop(0, grad[0])
    g.addColorStop(1, grad[1])
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 250, 250)

    ctx.font = '120px sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(emoji, 125, 125)

    try {
      const webpUrl = canvas.toDataURL('image/webp', 0.9)
      if (webpUrl.startsWith('data:image/webp')) return webpUrl
    } catch {
      // fallback
    }
    return canvas.toDataURL('image/png')
  }

  const uploadImageFile = async (file: File) => {
    setUploadingImage(true)
    setErrors(e => ({ ...e, image: undefined }))

    try {
      // Oversized or non-standard files are pre-shrunk to a WebP data URI so the
      // request still goes through Cloudinary rather than tripping multer's limit.
      const needsPreShrink = !file.type.startsWith('image/') || file.size > MAX_CLOUDINARY_UPLOAD_BYTES

      // Path 1: direct multipart upload of the original bytes (best quality).
      if (!needsPreShrink) {
        try {
          const formData = new FormData()
          formData.append('image', file)

          const { data } = await api.post('/upload/image', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
          })

          if (data?.secure_url) {
            if (!isWebpResult(data)) {
              console.warn('Cloudinary returned a non-WebP asset:', data.format, data.secure_url)
            }
            setField('image', data.secure_url)
            return
          }
        } catch (err) {
          console.warn('Direct Cloudinary upload failed, retrying via optimized WebP data URI:', err)
        }
      }

      // Path 2: retry through Cloudinary with a much smaller WebP payload.
      // This keeps Cloudinary as the source of truth (and the .webp guarantee).
      try {
        const compressedDataUri = await compressImageFile(file)
        const data = await uploadDataUriToCloudinary(compressedDataUri)
        if (data?.secure_url) {
          if (!isWebpResult(data)) {
            console.warn('Cloudinary returned a non-WebP asset:', data.format, data.secure_url)
          }
          setField('image', data.secure_url)
          return
        }
      } catch (retryErr) {
        console.warn('Cloudinary data-URI retry failed:', retryErr)
      }

      // Path 3 (last resort only — server unreachable): keep optimized local copy.
      const localFallback = await compressImageFile(file)
      setField('image', localFallback)
    } catch (err: unknown) {
      console.error('Local image processing failed:', err)
      setErrors(e => ({ ...e, image: 'Failed to process image. Please try another file.' }))
    } finally {
      setUploadingImage(false)
    }
  }

  const handleSelectPreset = async (emoji: string) => {
    const dataUrl = generateEmojiAvatar(emoji)
    if (!dataUrl) return

    setUploadingImage(true)
    try {
      const data = await uploadDataUriToCloudinary(dataUrl)
      if (data?.secure_url) {
        setField('image', data.secure_url)
      } else {
        setField('image', dataUrl)
      }
    } catch (err) {
      console.warn('Cloudinary preset upload notice:', err)
      setField('image', dataUrl)
    } finally {
      setUploadingImage(false)
    }
  }

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    uploadImageFile(file)
  }

  const handleDropImage = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault()
    e.stopPropagation()
    const file = e.dataTransfer.files?.[0]
    if (file && file.type.startsWith('image/')) {
      uploadImageFile(file)
    }
  }

  const generateBarcode = async () => {
    try {
      const { data } = await api.get('/products/barcode/next', {
        params: { categoryId: form.categoryId || undefined }
      })
      setField('barcode', formatBarcodeDisplay(data.barcode))
      setBarcodeMode('internal')
    } catch (err) {
      console.error('Failed to generate next barcode:', err)
      setErrors(e => ({ ...e, barcode: 'Could not reserve an internal label. Please try again.' }))
      setBarcodeMode('internal')
    }
  }

  // ─── Barcode Label Printing ──────────────────────────────────────────────────
  // Builds the shared A4 print HTML: one label per stock unit, stacked vertically.
  const buildA4PrintHtml = (
    title: string,
    labels: Array<{ name: string; category: string; barcode: string; unit: string; unitNum: number; totalUnits: number }>
  ): string => {
    const labelsHtml = labels.map(l => {
      const svg = code128Svg(l.barcode)
      const display = formatBarcodeDisplay(l.barcode)
      return `
        <div class="label">
          <div class="label-header">
            <span class="product-name">${escapeHtml(l.name)}</span>
            ${l.category ? `<span class="category">${escapeHtml(l.category)}</span>` : ''}
          </div>
          <div class="barcode-wrap">${svg}</div>
          <div class="barcode-num">${escapeHtml(display)}</div>
          <div class="label-footer">
            <span class="cat">Esna Limited</span>
            <span class="unit-count">${l.unitNum} / ${l.totalUnits} ${escapeHtml(l.unit)}</span>
          </div>
        </div>`
    }).join('\n')

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm 10mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, Helvetica, sans-serif; background: #fff; display: flex; flex-direction: column; align-items: center; }
    .label {
      width: 320px;
      border: 1.5px solid #222;
      border-radius: 6px;
      padding: 10px 14px;
      margin-bottom: 10px;
      page-break-inside: avoid;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
    }
    .label-header {
      width: 100%;
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 8px;
    }
    .product-name {
      font-size: 14px;
      font-weight: 800;
      color: #111;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      max-width: 70%;
    }
    .category {
      font-size: 10px;
      font-weight: 600;
      color: #666;
      background: #f0f0f0;
      padding: 2px 6px;
      border-radius: 4px;
      white-space: nowrap;
    }
    .barcode-wrap {
      display: flex;
      justify-content: center;
      width: 100%;
    }
    .barcode-wrap svg { max-width: 100%; height: 60px; }
    .barcode-num {
      font-family: "Courier New", Courier, monospace;
      font-size: 13px;
      letter-spacing: 2px;
      color: #111;
    }
    .label-footer {
      width: 100%;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-top: 1px dashed #ccc;
      padding-top: 5px;
    }
    .cat { font-size: 10px; color: #888; font-style: italic; }
    .unit-count { font-size: 10px; font-weight: 700; color: #555; background: #f5f5f5; padding: 2px 6px; border-radius: 4px; }
    @media print {
      body { background: #fff; }
      .label { border-radius: 0; border-color: #000; margin-bottom: 8px; width: 320px; }
    }
  </style>
</head>
<body>
  ${labelsHtml}
  <script>
    window.addEventListener('load', function() {
      setTimeout(function() { window.print(); window.close(); }, 400);
    });
  </script>
</body>
</html>`
  }

  // Internal product labels repeat the product's code. Unit labels remain a
  // separate serial-tracking workflow and are generated below when needed.
  const printBarcodesForProduct = async (product: Product, overrideQty?: number) => {
    if (product.barcodeType === 'internal' && product.barcode) {
      const count = Math.max(1, overrideQty ?? product.stockQuantity ?? 1)
      const labels = Array.from({ length: count }, (_, index) => ({
        name: product.name,
        category: product.Category?.name ?? '',
        barcode: product.barcode!,
        unit: product.unit ?? 'pcs',
        unitNum: index + 1,
        totalUnits: count,
      }))
      const win = window.open('', 'barcode-print', 'width=700,height=900')
      if (!win) return
      win.document.write(buildA4PrintHtml(`${product.name} — ${count} internal label${count !== 1 ? 's' : ''}`, labels))
      win.document.close()
      return
    }

    try {
      const { data } = await api.post(`/products/${product.id}/print-barcodes`, {
        branchId: form.branchId || activeBranchId || undefined,
        quantity: overrideQty,
      })
      const { product: p, units } = data as {
        product: { name: string; category: string | null; unit: string }
        units: { barcode: string; unitNum: number; totalUnits: number }[]
      }
      const labels = units.map(u => ({
        name: p.name,
        category: p.category ?? '',
        barcode: u.barcode,
        unit: p.unit,
        unitNum: u.unitNum,
        totalUnits: u.totalUnits,
      }))
      const win = window.open('', 'barcode-print', 'width=700,height=900')
      if (!win) return
      win.document.write(buildA4PrintHtml(`${p.name} — ${units.length} label${units.length !== 1 ? 's' : ''}`, labels))
      win.document.close()
    } catch (err) {
      console.error('Failed to fetch barcode print data:', err)
      if (!product.barcode) return
      // Fallback: single label with product barcode
      const labels = [{
        name: product.name,
        category: product.Category?.name ?? '',
        barcode: product.barcode,
        unit: product.unit ?? 'pcs',
        unitNum: 1,
        totalUnits: 1,
      }]
      const win = window.open('', 'barcode-print', 'width=700,height=900')
      if (!win) return
      win.document.write(buildA4PrintHtml(product.name, labels))
      win.document.close()
    }
  }

  // Bulk print: one label per stock unit for each selected product, each with its own unique barcode
  const printBulkBarcodeLabels = async (selectedProducts: Product[]) => {
    if (selectedProducts.length === 0) return

    const allLabels: Array<{ name: string; category: string; barcode: string; unit: string; unitNum: number; totalUnits: number }> = []

    for (const p of selectedProducts) {
      try {
        const { data } = await api.post(`/products/${p.id}/print-barcodes`, {
          branchId: activeBranchId || undefined,
        })
        const { product: pd, units } = data as {
          product: { name: string; category: string | null; unit: string }
          units: { barcode: string; unitNum: number; totalUnits: number }[]
        }
        units.forEach(u => {
          allLabels.push({
            name: pd.name,
            category: pd.category ?? '',
            barcode: u.barcode,
            unit: pd.unit,
            unitNum: u.unitNum,
            totalUnits: u.totalUnits,
          })
        })
      } catch {
        if (!p.barcode) continue
        // Fallback: 1 label per product
        allLabels.push({
          name: p.name,
          category: p.Category?.name ?? '',
          barcode: p.barcode,
          unit: p.unit ?? 'pcs',
          unitNum: 1,
          totalUnits: 1,
        })
      }
    }

    if (allLabels.length === 0) return
    const win = window.open('', 'barcode-bulk-print', 'width=700,height=900')
    if (!win) return
    win.document.write(buildA4PrintHtml(`Bulk Barcode Labels — ${allLabels.length} labels`, allLabels))
    win.document.close()
  }

  const handleBulkGenerate = async (overwrite: boolean) => {
    setBulkLoading(true)
    try {
      const productIds = selectedIds.size > 0 ? Array.from(selectedIds) : null
      await api.post('/products/barcode/generate-bulk', {
        productIds,
        overwrite
      })
      await fetchProducts()
      setSelectedIds(new Set())
      setBulkModal(false)
    } catch (err) {
      console.error('Failed bulk barcode generation:', err)
    } finally {
      setBulkLoading(false)
    }
  }

  const handleBulkDelete = async () => {
    setSaving(true)
    try {
      await api.post('/products/bulk-delete', {
        productIds: Array.from(selectedIds)
      })
      await fetchProducts()
      setSelectedIds(new Set())
      setBulkDeleteModal(false)
    } catch (err) {
      console.error(err)
    } finally {
      setSaving(false)
    }
  }

  const handleAddCategory = async () => {
    if (!newCatName.trim()) return
    setAddingCat(true)
    try {
      await api.post('/categories', { name: newCatName.trim() })
      const { data } = await api.get('/categories')
      setCategories(data)
      setNewCatName('')
    } catch (err) {
      console.error('Failed to add category:', err)
    } finally {
      setAddingCat(false)
    }
  }

  return (
    <div className="space-y-5">

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-[var(--sf-text)]">Products</h1>
          <p className="text-xs text-gray-400 mt-0.5">Manage inventory and stock levels</p>
        </div>
        <div className="flex items-center gap-2">
          {(user?.role === 'admin' || user?.role === 'manager') && (
            <button
              onClick={() => setCategoryModal(true)}
              className="flex items-center gap-2 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 font-semibold px-4 py-2.5 rounded-xl shadow-sm transition-all text-sm"
            >
              <Layers size={16} className="text-gray-400" /> Categories
            </button>
          )}
          <button
            onClick={() => {
              setBulkOverwrite(false)
              setBulkModal(true)
            }}
            className="flex items-center gap-2 bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 font-semibold px-4 py-2.5 rounded-xl shadow-sm transition-all text-sm"
          >
            <Barcode size={16} className="text-gray-400" /> Bulk Barcodes
          </button>
          <button
            onClick={openAdd}
            className="flex items-center gap-2 bg-[var(--sf-orange)] hover:bg-[#d95316] text-white font-semibold px-4 py-2.5 rounded-xl shadow-md shadow-orange-200 transition-all text-sm"
          >
            <Plus size={16} /> Add Product
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-5 gap-3">
        {[
          { label: 'Total Products',  value: String(stats.total),        icon: Layers,        iconBg: 'bg-blue-50',  iconColor: 'text-blue-600'  },
          { label: 'Low Stock',       value: String(stats.lowStock),     icon: AlertTriangle, iconBg: 'bg-amber-50', iconColor: 'text-amber-600' },
          { label: 'Out of Stock',    value: String(stats.outStock),     icon: Archive,       iconBg: 'bg-red-50',   iconColor: 'text-red-600'   },
          { label: 'With Barcode',    value: String(stats.barcoded),     icon: Barcode,       iconBg: 'bg-indigo-50',iconColor: 'text-indigo-600'},
          { label: 'Inventory Value', value: formatCurrency(stats.value),icon: DollarSign,    iconBg: 'bg-green-50', iconColor: 'text-green-600' },
        ].map(s => (
          <div key={s.label} className="bg-white rounded-xl px-4 py-3.5 flex items-center gap-3 border border-gray-100">
            <div className={cn('w-9 h-9 rounded-lg flex items-center justify-center shrink-0', s.iconBg)}>
              <s.icon size={18} className={s.iconColor} />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] text-gray-400 font-semibold uppercase tracking-wider truncate">{s.label}</p>
              <p className="text-lg font-black text-[var(--sf-text)] leading-tight">{s.value}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-gray-100 px-4 py-3 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={16} />
          <input
            type="text"
            placeholder="Search by name, SKU, or barcode..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 bg-gray-50 rounded-lg border border-transparent focus:border-[var(--sf-orange)] focus:ring-2 focus:ring-[var(--sf-orange)]/20 outline-none text-sm transition"
          />
        </div>
        <div className="flex gap-2 flex-wrap items-center">
          {isAdmin ? (
            <select
              value={branchFilter}
              onChange={e => setBranchFilter(e.target.value)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-gray-50 text-gray-500 border border-gray-200 outline-none focus:border-[var(--sf-orange)] transition cursor-pointer"
            >
              <option value="">All Branches (Global Total)</option>
              {branches.map(b => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          ) : (
            <span className="inline-flex items-center gap-1.5 bg-orange-50 text-[var(--sf-orange)] text-xs font-bold px-3 py-1.5 rounded-lg border border-orange-100/40">
              <span className="w-1.5 h-1.5 bg-[var(--sf-orange)] rounded-full" />
              {activeBranchName || 'Your Branch'}
            </span>
          )}
          <div className="w-px bg-gray-200 self-stretch" />
          {catOptions.map(c => (
            <button key={c} onClick={() => setCatFilter(c)}
              className={cn('px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border',
                catFilter === c ? 'bg-[var(--sf-blue)] text-white border-[var(--sf-blue)]' : 'bg-gray-50 text-gray-500 border-gray-200 hover:border-[var(--sf-blue)] hover:text-[var(--sf-blue)]'
              )}>
              {c}
            </button>
          ))}
          <div className="w-px bg-gray-200 self-stretch" />
          {(['all', 'in-stock', 'low-stock', 'out-of-stock'] as const).map(s => (
            <button key={s} onClick={() => setStockFilter(s)}
              className={cn('px-3 py-1.5 rounded-lg text-xs font-semibold transition-all border capitalize',
                stockFilter === s ? 'bg-[var(--sf-orange)] text-white border-[var(--sf-orange)]' : 'bg-gray-50 text-gray-500 border-gray-200 hover:border-[var(--sf-orange)] hover:text-[var(--sf-orange)]'
              )}>
              {s === 'all' ? 'All Stock' : s.replace('-', ' ')}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
        {loading ? (
          <div className="py-20 flex items-center justify-center gap-3 text-gray-400">
            <Loader2 size={24} className="animate-spin" />
            <span className="text-sm">Loading products…</span>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="bg-gray-50 border-b border-gray-100">
                <tr>
                  <th className="pl-5 pr-2 py-3.5 w-10">
                    <input
                      type="checkbox"
                      checked={filtered.length > 0 && filtered.every(p => selectedIds.has(p.id))}
                      onChange={e => {
                        const newSelected = new Set(selectedIds)
                        if (e.target.checked) {
                          filtered.forEach(p => newSelected.add(p.id))
                        } else {
                          filtered.forEach(p => newSelected.delete(p.id))
                        }
                        setSelectedIds(newSelected)
                      }}
                      className="rounded border-gray-300 text-[var(--sf-orange)] focus:ring-[var(--sf-orange)]/20 cursor-pointer"
                    />
                  </th>
                  {['Product', 'SKU', 'Barcode', 'Category', 'Price', 'Stock', 'Status', ''].map(h => (
                    <th key={h} className={`px-5 py-3.5 text-[10px] font-bold text-gray-400 uppercase tracking-widest whitespace-nowrap${h === 'Barcode' ? ' text-center px-3' : ''}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.map(product => {
                  const status = getStockStatus(product.stockQuantity)
                  const style  = STOCK_STYLE[status]
                  const pct    = Math.min(100, (product.stockQuantity / MAX_STOCK_DISPLAY) * 100)
                  const isSelected = selectedIds.has(product.id)
                  const showNetworkHint = Boolean(branchFilter) &&
                    typeof product.networkQuantity === 'number' &&
                    product.networkQuantity !== product.stockQuantity
                  return (
                    <tr key={product.id} className={cn("group hover:bg-gray-50/60 transition-colors", isSelected && "bg-orange-50/10 hover:bg-orange-50/20")}>
                      <td className="pl-5 pr-2 py-4">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {
                            const newSelected = new Set(selectedIds)
                            if (isSelected) {
                              newSelected.delete(product.id)
                            } else {
                              newSelected.add(product.id)
                            }
                            setSelectedIds(newSelected)
                          }}
                          className="rounded border-gray-300 text-[var(--sf-orange)] focus:ring-[var(--sf-orange)]/20 cursor-pointer"
                        />
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          {product.image ? (
                            <img
                              src={product.image}
                              alt={product.name}
                              className="w-9 h-9 rounded-xl object-cover border border-gray-100 shadow-sm shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-xl bg-[var(--sf-blue)]/5 flex items-center justify-center shrink-0 text-[var(--sf-blue)] font-bold text-xs">
                              {product.name[0].toUpperCase()}
                            </div>
                          )}
                          <p className="font-semibold text-sm text-[var(--sf-text)] group-hover:text-[var(--sf-orange)] transition-colors">{product.name}</p>
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <span className="text-xs font-mono text-gray-400 bg-gray-50 px-2 py-1 rounded-md">{product.sku}</span>
                      </td>
                      <td className="px-3 py-4 text-center">
                        {product.barcode ? (
                          <span className="text-[11px] font-mono text-[var(--sf-blue)] bg-blue-50 px-1.5 py-0.5 rounded-md">
                            {formatBarcodeDisplay(product.barcode)}
                          </span>
                        ) : (
                          <span className="text-xs text-gray-300">—</span>
                        )}
                      </td>
                      <td className="px-5 py-4">
                        <span className="text-xs font-semibold text-gray-600 bg-gray-100 px-2.5 py-1 rounded-lg">{product.Category?.name ?? '—'}</span>
                      </td>
                      <td className="px-5 py-4">
                        <span className="font-bold text-[var(--sf-text)]">{formatCurrency(Number(product.price))}</span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="space-y-1.5 w-28">
                          <div className="flex justify-between text-xs">
                            <span className={cn('font-bold', style.bar.replace('bg-', 'text-'))}>{product.stockQuantity} units</span>
                          </div>
                          <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                            <div className={cn('h-full rounded-full transition-all duration-500', style.bar)} style={{ width: `${pct}%` }} />
                          </div>
                          {showNetworkHint && (
                            <p className="text-[9px] text-gray-400 leading-none">
                              Network: {product.networkQuantity} across branches
                            </p>
                          )}
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <span className={cn('inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider', style.badge)}>
                          {style.label}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={() => printBarcodesForProduct(product)}
                            disabled={!product.barcode}
                            className="p-1.5 rounded-lg text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
                            aria-label="Print barcode labels"
                          >
                            <Printer size={15} />
                          </button>
                          <button onClick={() => openEdit(product)} className="p-1.5 rounded-lg text-gray-400 hover:text-[var(--sf-blue)] hover:bg-blue-50 transition-colors" aria-label="Edit product">
                            <Edit2 size={15} />
                          </button>
                          <button onClick={() => openDelete(product)} className="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors" aria-label="Delete product">
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
            {filtered.length === 0 && (
              <div className="py-16 flex flex-col items-center justify-center text-gray-300 gap-3">
                <Package size={40} strokeWidth={1.2} />
                <p className="text-sm">No products found</p>
              </div>
            )}
          </div>
        )}
        <div className="px-5 py-3 border-t border-gray-100 flex justify-between items-center text-xs text-gray-400 font-medium">
          <span>{filtered.length} of {products.length} products</span>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {(modal === 'add' || modal === 'edit') && (
        <ModalOverlay onClose={closeModal}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 shrink-0">
              <h2 className="font-bold text-[var(--sf-text)]">{modal === 'add' ? 'Add Product' : 'Edit Product'}</h2>
              <button onClick={closeModal} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 transition-colors"><X size={18} /></button>
            </div>
            <div className="p-6 space-y-4 overflow-y-auto">
              {/* Product Image Section */}
              <div className="flex gap-4 items-center bg-gray-50/55 p-3.5 rounded-xl border border-gray-100">
                <div className="flex flex-col gap-1 shrink-0">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Product Image</label>
                    {form.image && (form.image.includes('.webp') || form.image.includes('cloudinary')) && (
                      <span className="text-[8px] font-bold bg-green-50 text-green-700 px-1.5 py-0.5 rounded-md border border-green-200/50 uppercase">
                        WebP
                      </span>
                    )}
                  </div>
                  <label
                    onDragOver={e => e.preventDefault()}
                    onDrop={handleDropImage}
                    className={cn(
                      "w-20 h-20 rounded-xl border-2 border-dashed border-gray-200 hover:border-[var(--sf-orange)] bg-white flex flex-col items-center justify-center cursor-pointer transition relative overflow-hidden group shadow-sm",
                      uploadingImage && "pointer-events-none border-[var(--sf-orange)] bg-orange-50/20"
                    )}
                  >
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleImageUpload}
                      disabled={uploadingImage}
                    />
                    {uploadingImage ? (
                      <div className="flex flex-col items-center justify-center text-[var(--sf-orange)] gap-1">
                        <Loader2 size={16} className="animate-spin" />
                        <span className="text-[7.5px] font-bold">Optimizing...</span>
                      </div>
                    ) : form.image ? (
                      <>
                        <img src={form.image} alt="Preview" className="w-full h-full object-cover" />
                        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                          <UploadCloud size={14} className="text-white" />
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault()
                            e.stopPropagation()
                            setField('image', '')
                          }}
                          className="absolute top-1 right-1 w-4.5 h-4.5 bg-red-500 text-white rounded-full flex items-center justify-center shadow hover:bg-red-600 transition z-10"
                          title="Remove image"
                        >
                          <X size={8} />
                        </button>
                      </>
                    ) : (
                      <div className="flex flex-col items-center justify-center text-gray-400 gap-0.5 text-center p-1">
                        <UploadCloud size={14} className="text-gray-400 group-hover:text-[var(--sf-orange)] transition-colors" />
                        <span className="text-[8px] font-bold">Upload / Drop</span>
                        <span className="text-[6.5px] text-gray-400">WebP Cloud</span>
                      </div>
                    )}
                  </label>
                </div>

                <div className="flex-1 flex flex-col gap-1">
                  <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Or Select Preset</span>
                  <div className="grid grid-cols-3 gap-1">
                    {[
                      { emoji: '🍎', label: 'Produce' },
                      { emoji: '🥛', label: 'Dairy' },
                      { emoji: '🥤', label: 'Drinks' },
                      { emoji: '🍞', label: 'Bakery' },
                      { emoji: '🍿', label: 'Snacks' },
                      { emoji: '🧼', label: 'Hygiene' },
                    ].map(p => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => handleSelectPreset(p.emoji)}
                        disabled={uploadingImage}
                        className="flex flex-col items-center justify-center py-1 px-0.5 rounded-lg border border-gray-100 hover:border-[var(--sf-orange)] hover:bg-white transition bg-gray-50 shadow-xs cursor-pointer disabled:opacity-50"
                        title={p.label}
                      >
                        <span className="text-sm leading-none">{p.emoji}</span>
                        <span className="text-[7.5px] font-semibold text-gray-400 mt-0.5 truncate w-full text-center leading-none">{p.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              {errors.image && (
                <p className="text-xs font-medium text-red-500 -mt-2 mb-2 px-1">{errors.image}</p>
              )}
              <Field label="Product Name" error={errors.name}>
                <input type="text" placeholder="e.g. Fresh Milk 1L" value={form.name} onChange={e => setField('name', e.target.value)} className={inputCls(!!errors.name)} />
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="SKU" error={errors.sku}>
                  <input type="text" placeholder="e.g. DAI-001" value={form.sku} onChange={e => setField('sku', e.target.value)} className={inputCls(!!errors.sku)} />
                </Field>
                <Field label="Unit">
                  <input type="text" placeholder="pcs" value={form.unit} onChange={e => setField('unit', e.target.value)} className={inputCls(false)} />
                </Field>
              </div>
              <Field label="How will this product be scanned?" error={errors.barcode}>
                <div className="grid grid-cols-3 gap-2 mb-3">
                  {[
                    { mode: 'manufacturer' as const, icon: ScanLine, label: 'Product barcode', detail: 'Scan the code on its packaging' },
                    { mode: 'internal' as const, icon: Sparkles, label: 'Create label', detail: 'Generate an IntMax code' },
                    { mode: 'none' as const, icon: CircleOff, label: 'No barcode', detail: 'Use name or SKU at checkout' },
                  ].map(option => (
                    <button key={option.mode} type="button" onClick={() => {
                      setBarcodeMode(option.mode)
                      if (option.mode === 'none') setField('barcode', '')
                      if (option.mode === 'manufacturer') window.setTimeout(() => barcodeInputRef.current?.focus(), 0)
                      if (option.mode === 'internal') generateBarcode()
                    }} className={cn(
                      'min-h-[78px] rounded-xl border p-2 text-left transition-colors',
                      barcodeMode === option.mode ? 'border-[var(--sf-orange)] bg-orange-50 text-[var(--sf-text)] ring-1 ring-[var(--sf-orange)]/20' : 'border-gray-200 bg-white text-gray-500 hover:border-orange-200 hover:bg-orange-50/40'
                    )}>
                      <option.icon size={15} className={cn('mb-1.5', barcodeMode === option.mode ? 'text-[var(--sf-orange)]' : 'text-gray-400')} />
                      <span className="block text-[10px] font-bold leading-tight">{option.label}</span>
                      <span className="block mt-0.5 text-[8.5px] leading-tight text-gray-400">{option.detail}</span>
                    </button>
                  ))}
                </div>
                {barcodeMode !== 'none' && (
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Barcode size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" />
                      <input
                        ref={barcodeInputRef}
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder={barcodeMode === 'manufacturer' ? 'Click here, then scan or type the package barcode' : 'Internal barcode'}
                        value={form.barcode}
                        onChange={e => setField('barcode', e.target.value)}
                        className={cn(inputCls(!!errors.barcode), 'pl-9 font-mono')}
                      />
                    </div>
                    {barcodeMode === 'manufacturer' && <button type="button" onClick={() => barcodeInputRef.current?.focus()} className="px-3 py-2.5 rounded-lg border border-gray-200 text-xs font-bold text-[var(--sf-blue)] hover:bg-blue-50 transition-colors"><ScanLine size={15} /></button>}
                    {barcodeMode === 'internal' && <button type="button" onClick={generateBarcode} className="px-3 py-2.5 rounded-lg border border-gray-200 text-xs font-bold text-[var(--sf-blue)] hover:bg-blue-50 transition-colors">New</button>}
                  </div>
                )}
                <p className="mt-2 text-[10px] text-gray-400">{barcodeMode === 'manufacturer' ? 'A USB scanner acts like a keyboard: click the field, then scan the barcode printed on the item.' : barcodeMode === 'internal' ? 'Use this for loose goods or your own labels. The generated code can be printed after saving.' : 'You can add a barcode later. Staff will find this product by name or SKU.'}</p>
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Selling Price (Ksh)" error={errors.price}>
                  <input type="number" min="0" step="0.01" placeholder="0.00" value={form.price} onChange={e => setField('price', e.target.value)} className={inputCls(!!errors.price)} />
                </Field>
                <Field label="Cost Price (Ksh)">
                  <input type="number" min="0" step="0.01" placeholder="0.00" value={form.costPrice} onChange={e => setField('costPrice', e.target.value)} className={inputCls(false)} />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Opening Stock (Total)" error={errors.stock}>
                  <input type="number" min="0" placeholder="0" value={form.stock} onChange={e => setField('stock', e.target.value)} className={inputCls(!!errors.stock)} />
                </Field>
                <Field label="Main / Receiving Branch">
                  <select value={form.branchId} onChange={e => setField('branchId', e.target.value)} className={inputCls(false)}>
                    {branches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </Field>
              </div>

              {/* Opening Stock Distribution */}
              {Number(form.stock) > 0 && branches.length > 1 && (
                <div className="rounded-xl border border-gray-100 bg-gray-50/60 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowDistribution(v => !v)}
                    className="w-full flex items-center justify-between px-3 py-2.5 hover:bg-gray-50 transition-colors"
                  >
                    <span className="flex items-center gap-1.5 text-xs font-semibold text-gray-600">
                      <Split size={13} className="text-[var(--sf-orange)]" />
                      Distribute across branches
                    </span>
                    <span className="flex items-center gap-2">
                      <span className={cn(
                        'text-[10px] font-bold px-1.5 py-0.5 rounded-md',
                        allocatedTotal === Number(form.stock)
                          ? 'bg-green-50 text-green-700'
                          : allocatedTotal > 0
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-gray-100 text-gray-400'
                      )}>
                        {allocatedTotal} / {form.stock} allocated
                      </span>
                      <ChevronDown size={14} className={cn('text-gray-400 transition-transform', showDistribution && 'rotate-180')} />
                    </span>
                  </button>

                  {showDistribution && (
                    <div className="px-3 pb-3 space-y-2">
                      <div className="space-y-1.5">
                        {branches.map(b => (
                          <div key={b.id} className="flex items-center gap-2">
                            <span className={cn(
                              'flex-1 min-w-0 text-xs truncate',
                              form.branchId === b.id ? 'font-bold text-[var(--sf-orange)]' : 'text-gray-600'
                            )}>
                              {b.name} <span className="text-gray-300 font-normal">({b.code})</span>
                            </span>
                            <input
                              type="number"
                              min={0}
                              value={allocations[b.id] ?? ''}
                              placeholder="0"
                              onChange={e => setAllocations(a => ({
                                ...a,
                                [b.id]: Math.max(0, Math.floor(Number(e.target.value) || 0))
                              }))}
                              className="w-20 px-2 py-1 text-xs rounded-lg border border-gray-200 bg-white outline-none focus:border-[var(--sf-orange)] focus:ring-2 focus:ring-[var(--sf-orange)]/20 transition"
                            />
                          </div>
                        ))}
                      </div>

                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => allocateAllToBranch(form.branchId || activeBranchId || branches[0]?.id || '')}
                          className="px-2 py-1 rounded-lg bg-white border border-gray-200 text-[10px] font-bold text-gray-600 hover:border-[var(--sf-orange)] hover:text-[var(--sf-orange)] transition"
                        >
                          All → main branch
                        </button>
                        <button
                          type="button"
                          onClick={distributeEvenly}
                          className="px-2 py-1 rounded-lg bg-white border border-gray-200 text-[10px] font-bold text-gray-600 hover:border-[var(--sf-blue)] hover:text-[var(--sf-blue)] transition"
                        >
                          Split evenly
                        </button>
                        <button
                          type="button"
                          onClick={clearAllocations}
                          className="px-2 py-1 rounded-lg bg-white border border-gray-200 text-[10px] font-bold text-gray-400 hover:text-red-500 hover:border-red-200 transition"
                        >
                          Reset
                        </button>
                      </div>

                      {allocatedTotal > 0 && allocatedTotal < Number(form.stock) && (
                        <p className="text-[10px] text-amber-600">
                          {(Number(form.stock) - allocatedTotal)} unallocated will go to the main/receiving branch.
                        </p>
                      )}
                      {!form.branchId && !activeBranchId && allocatedTotal > 0 && allocatedTotal < Number(form.stock) && (
                        <p className="text-[10px] text-red-500">
                          Pick a Main / Receiving Branch above so unallocated units have somewhere to go.
                        </p>
                      )}
                      <p className="text-[9.5px] text-gray-400 leading-relaxed">
                        Quantities here decide where the opening stock physically sits. Other branches can receive stock later via Transfers.
                      </p>
                    </div>
                  )}
                </div>
              )}

              <Field label="Category">
                <select value={form.categoryId} onChange={e => setField('categoryId', e.target.value)} className={inputCls(false)}>
                  <option value="">— None —</option>
                  {categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </Field>
            </div>
            <div className="px-6 pb-6 flex gap-3 shrink-0">
              <button onClick={closeModal} className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">Cancel</button>
              <button onClick={handleSave} disabled={saving} className="flex-1 py-3 rounded-xl bg-[var(--sf-orange)] hover:bg-[#d95316] text-white text-sm font-bold transition-colors flex items-center justify-center gap-2 disabled:opacity-60">
                {saving ? <Loader2 size={15} className="animate-spin" /> : <Check size={16} />}
                {modal === 'add' ? 'Add Product' : 'Save Changes'}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}

      {/* Delete Confirmation */}
      {modal === 'delete' && target && (
        <ModalOverlay onClose={closeModal}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 space-y-5">
            <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mx-auto">
              <Trash2 size={22} className="text-red-500" />
            </div>
            <div className="text-center">
              <h2 className="font-bold text-[var(--sf-text)] mb-1">Delete Product?</h2>
              <p className="text-sm text-gray-500"><span className="font-semibold text-[var(--sf-text)]">{target.name}</span> will be permanently removed from inventory.</p>
            </div>
            <div className="flex gap-3">
              <button onClick={closeModal} className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">Cancel</button>
              <button onClick={handleDelete} disabled={saving} className="flex-1 py-3 rounded-xl bg-red-500 hover:bg-red-600 text-white text-sm font-bold transition-colors flex items-center justify-center gap-2 disabled:opacity-60">
                {saving ? <Loader2 size={15} className="animate-spin" /> : 'Delete'}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}

      {/* Bulk Delete Confirmation */}
      {bulkDeleteModal && (
        <ModalOverlay onClose={() => setBulkDeleteModal(false)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm p-6 space-y-5">
            <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mx-auto">
              <Trash2 size={22} className="text-red-500" />
            </div>
            <div className="text-center">
              <h2 className="font-bold text-[var(--sf-text)] mb-1">Delete {selectedIds.size} Products?</h2>
              <p className="text-sm text-gray-500">Selected products will be permanently removed from inventory. This action cannot be undone.</p>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setBulkDeleteModal(false)} className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">Cancel</button>
              <button onClick={handleBulkDelete} disabled={saving} className="flex-1 py-3 rounded-xl bg-red-500 hover:bg-red-600 text-white text-sm font-bold transition-colors flex items-center justify-center gap-2 disabled:opacity-60">
                {saving ? <Loader2 size={15} className="animate-spin" /> : 'Confirm Bulk Delete'}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}

      {/* Bulk action floating bar */}
      {selectedIds.size > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 bg-white/95 backdrop-blur-md border border-gray-200 px-6 py-3.5 rounded-2xl shadow-2xl z-40 flex items-center gap-6 animate-in slide-in-from-bottom-4 duration-300">
          <span className="text-xs font-semibold text-[var(--sf-text)]">
            {selectedIds.size} product{selectedIds.size > 1 ? 's' : ''} selected
          </span>
          <div className="w-px h-5 bg-gray-200" />
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setBulkOverwrite(false)
                setBulkModal(true)
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-50 hover:bg-blue-100 text-[var(--sf-blue)] font-bold rounded-xl text-[11px] transition-colors"
            >
              <Barcode size={13} /> Generate Barcodes
            </button>
            <button
              onClick={() => {
                const selectedProds = products.filter(p => selectedIds.has(p.id))
                printBulkBarcodeLabels(selectedProds)
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-600 font-bold rounded-xl text-[11px] transition-colors"
            >
              <Printer size={13} /> Print Labels
            </button>
            {isAdmin && (
              <button
                onClick={() => setBulkDeleteModal(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-red-50 hover:bg-red-100 text-red-600 font-bold rounded-xl text-[11px] transition-colors"
              >
                <Trash2 size={13} /> Delete Selected
              </button>
            )}
            <button
              onClick={() => setSelectedIds(new Set())}
              className="flex items-center gap-1.5 px-3.5 py-2 bg-gray-50 hover:bg-gray-100 text-gray-500 font-bold rounded-xl text-[11px] transition-colors"
            >
              <X size={13} /> Clear Selection
            </button>
          </div>
        </div>
      )}

      {/* Bulk Generator Modal */}
      {bulkModal && (
        <ModalOverlay onClose={() => setBulkModal(false)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 shrink-0">
              <h2 className="font-bold text-[var(--sf-text)]">Bulk Barcode Generator</h2>
              <button onClick={() => setBulkModal(false)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 transition-colors"><X size={18} /></button>
            </div>
            <div className="p-6 space-y-5 overflow-y-auto">
              <div className="bg-blue-50/50 border border-blue-100 p-4 rounded-xl flex gap-3 text-xs text-blue-700 leading-relaxed">
                <Barcode size={18} className="shrink-0 text-blue-500 mt-0.5" />
                <div>
                  <p className="font-bold mb-1">How it works:</p>
                  <p>Barcodes are generated as sequential codes based on each product's category (e.g. <strong>ELE-00001</strong> for Electronics, <strong>BEV-00002</strong> for Beverages).</p>
                </div>
              </div>

              <div>
                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider block mb-2">Scope</span>
                <p className="text-sm font-semibold text-gray-700">
                  {selectedIds.size > 0 
                    ? `Running bulk generation for the ${selectedIds.size} selected product(s).`
                    : "No specific products selected. Running bulk generation for the entire store."
                  }
                </p>
              </div>

              <div className="space-y-3">
                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider block">Generation Mode</span>
                <label className="flex items-start gap-3 p-3 rounded-xl border border-gray-100 hover:bg-gray-50 cursor-pointer transition">
                  <input 
                    type="radio" 
                    name="bulkOverwrite" 
                    checked={!bulkOverwrite} 
                    onChange={() => setBulkOverwrite(false)} 
                    className="mt-1 text-[var(--sf-orange)] focus:ring-[var(--sf-orange)]/20"
                  />
                  <div>
                    <p className="text-xs font-bold text-[var(--sf-text)]">Generate only for missing barcodes</p>
                    <p className="text-[10px] text-gray-400 mt-0.5">Skip products that already have a barcode assigned.</p>
                  </div>
                </label>

                <label className="flex items-start gap-3 p-3 rounded-xl border border-gray-100 hover:bg-gray-50 cursor-pointer transition">
                  <input 
                    type="radio" 
                    name="bulkOverwrite" 
                    checked={bulkOverwrite} 
                    onChange={() => setBulkOverwrite(true)} 
                    className="mt-1 text-[var(--sf-orange)] focus:ring-[var(--sf-orange)]/20"
                  />
                  <div>
                    <p className="text-xs font-bold text-[var(--sf-text)]">Re-generate and overwrite all barcodes</p>
                    <p className="text-[10px] text-gray-400 mt-0.5">Overwrite existing barcodes with the new sequential category-prefix format.</p>
                  </div>
                </label>
              </div>
            </div>
            <div className="px-6 pb-6 flex gap-3 shrink-0">
              <button onClick={() => setBulkModal(false)} className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">Cancel</button>
              <button 
                onClick={() => handleBulkGenerate(bulkOverwrite)} 
                disabled={bulkLoading} 
                className="flex-1 py-3 rounded-xl bg-[var(--sf-blue)] hover:bg-[#1a4a82] text-white text-sm font-bold transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
              >
                {bulkLoading ? <Loader2 size={15} className="animate-spin" /> : <Check size={16} />}
                {selectedIds.size > 0 ? "Generate Selected" : "Generate All"}
              </button>
            </div>
          </div>
        </ModalOverlay>
      )}

      {/* Category Management Modal */}
      {categoryModal && (
        <ModalOverlay onClose={() => setCategoryModal(false)}>
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-6 py-5 border-b border-gray-100 shrink-0">
              <h2 className="font-bold text-[var(--sf-text)]">Manage Categories</h2>
              <button onClick={() => setCategoryModal(false)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 transition-colors"><X size={18} /></button>
            </div>
            <div className="p-6 space-y-4 overflow-y-auto">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Add New Category</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="e.g. Beverages"
                    value={newCatName}
                    onChange={e => setNewCatName(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && handleAddCategory()}
                    className="flex-1 px-3 py-2 text-sm rounded-lg border border-gray-200 outline-none focus:border-[var(--sf-orange)] transition"
                  />
                  <button
                    onClick={handleAddCategory}
                    disabled={addingCat || !newCatName.trim()}
                    className="px-4 py-2 rounded-lg bg-[var(--sf-blue)] hover:bg-[#1a4a82] text-white text-xs font-bold transition disabled:opacity-50"
                  >
                    {addingCat ? <Loader2 size={14} className="animate-spin" /> : 'Add'}
                  </button>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Existing Categories</label>
                <div className="divide-y divide-gray-50 border border-gray-100 rounded-xl overflow-hidden">
                  {categories.length === 0 ? (
                    <p className="p-4 text-center text-xs text-gray-400 italic">No categories yet</p>
                  ) : (
                    categories.map(c => (
                      <div key={c.id} className="px-4 py-2.5 bg-white text-sm text-gray-700 flex justify-between items-center group hover:bg-gray-50 transition-colors">
                        <span className="font-medium">{c.name}</span>
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          {/* We can add delete/edit here later if needed */}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
            <div className="px-6 pb-6 shrink-0">
              <button onClick={() => setCategoryModal(false)} className="w-full py-2.5 rounded-xl border border-gray-200 text-sm font-semibold text-gray-600 hover:bg-gray-50 transition-colors">Close</button>
            </div>
          </div>
        </ModalOverlay>
      )}
    </div>
  )
}

function ModalOverlay({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      {children}
    </div>
  )
}

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">{label}</label>
      {children}
      {error && <p className="text-xs text-red-500">{error}</p>}
    </div>
  )
}

const inputCls = (hasError: boolean) =>
  cn(
    'w-full px-3 py-2.5 text-sm rounded-lg border outline-none transition',
    hasError
      ? 'border-red-400 focus:ring-2 focus:ring-red-400/20'
      : 'border-gray-200 focus:border-[var(--sf-orange)] focus:ring-2 focus:ring-[var(--sf-orange)]/20'
  )
