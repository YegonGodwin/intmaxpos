// ─── Tenant (multi-tenancy) ───────────────────────────────────────────────────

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

// Superadmin full tenant record
export interface Tenant extends TenantConfig {
  id:          string
  isActive:    boolean
  trialEndsAt: string | null
  notes:       string | null
  createdAt:   string
  updatedAt:   string
  _stats?: {
    userCount:    number
    branchCount:  number
    productCount?: number
  }
}

// ─── Core domain types matching backend models ────────────────────────────────

export interface Category {
  id: string
  name: string
}

/** Per-branch slice of a product's stock (opening-stock distribution payload) */
export interface StockAllocation {
  branchId: string
  quantity: number
}

export interface Product {
  id: string
  name: string
  sku: string
  barcode?: string
  barcodeType?: 'manufacturer_gtin' | 'internal' | null
  price: number
  costPrice?: number
  /** Stock in the currently-filtered branch (or global total when unfiltered) */
  stockQuantity: number
  /** Sum of this product's stock across ALL branches (returned when filtered by branch) */
  networkQuantity?: number
  minStockLevel: number
  unit: string
  description?: string
  image?: string
  isActive: boolean
  categoryId?: string
  Category?: Category
  unitInfo?: {
    barcode: string
    expiryDate?: string
    batchNumber?: string
  }
  // legacy alias used in cart/POS
  stock?: number
  category?: string
}

export interface SaleItem {
  id: string
  saleId: string
  productId: string
  quantity: number
  unitPrice: number
  totalPrice: number
  unitBarcode?: string
  Product?: Product
}

export interface Sale {
  id: string
  totalAmount: number
  paymentMethod: 'cash' | 'card' | 'm-pesa' | 'credit' | 'other'
  status: 'completed' | 'refunded' | 'cancelled' | 'partially_paid' | 'unpaid'
  paidAmount: number
  balanceDue: number
  dueDate?: string
  amountTendered?: number
  change?: number
  notes?: string
  discountType?: 'percentage' | 'fixed'
  discountValue?: number
  discountAmount?: number
  taxRate?: number
  taxAmount?: number
  idempotencyKey?: string
  userId: string
  customerId?: string
  createdAt: string
  updatedAt: string
  SaleItems?: SaleItem[]
  User?: { id: string; username: string }
  Customer?: { id: string; name: string; email?: string; phone?: string }
}

export interface Customer {
  id: string
  name: string
  email?: string
  phone?: string
  totalOrders: number
  totalSpent: number
  isActive: boolean
  createdAt: string
  // legacy alias
  joinedAt?: string
}

export interface Supplier {
  id: string
  name: string
  contact: string
  email?: string
  phone: string
  category: string
  outstandingBalance: number
  totalOrders?: number
  isActive: boolean
  createdAt: string
}

export interface Branch {
  id: string
  name: string
  code: string
  managerId?: string
  managerName?: string
  phone?: string
  email?: string
  address?: string
  city?: string
  registerCount: number
  status: 'active' | 'inactive'
  notes?: string
  createdAt: string
  updatedAt: string
}

export interface BranchStaff {
  id: string
  username: string
  email: string
  role: 'superadmin' | 'admin' | 'manager' | 'cashier'
  branchId: string | null
  isActive: boolean
  createdAt: string
}

export interface BranchStats {
  inventory: {
    totalSkus: number
    inventoryValue: number
    lowStockCount: number
    outOfStockCount: number
  }
  sales: {
    todayRevenue: number
    todayOrders: number
    monthRevenue: number
    monthOrders: number
  }
}

export interface PurchaseOrderItem {
  id: string
  purchaseOrderId: string
  productName: string
  sku: string
  quantity: number
  unitCost: number
  totalCost: number
}

export interface PurchaseOrder {
  id: string
  poNumber: string
  supplierId: string
  status: 'draft' | 'sent' | 'partial' | 'received' | 'cancelled'
  totalAmount: number
  expectedAt: string
  notes?: string
  createdAt: string
  PurchaseOrderItems?: PurchaseOrderItem[]
  Supplier?: { id: string; name: string }
}

export interface StockTransferItem {
  id: string
  stockTransferId: string
  productName: string
  sku: string
  quantity: number
}

export interface StockTransfer {
  id: string
  transferNumber: string
  fromBranch: string
  toBranch: string
  status: 'pending' | 'approved' | 'in-transit' | 'completed' | 'rejected' | 'cancelled'
  requestedBy: string
  approvedBy?: string
  completedBy?: string
  rejectedBy?: string
  approvedAt?: string
  dispatchedAt?: string
  completedAt?: string
  rejectedAt?: string
  rejectionReason?: string
  notes?: string
  createdAt: string
  StockTransferItems?: StockTransferItem[]
  Requester?:  { id: string; username: string }
  Approver?:   { id: string; username: string }
  Completer?:  { id: string; username: string }
  Rejecter?:   { id: string; username: string }
}

export interface User {
  id: string
  username: string
  email: string
  role: 'superadmin' | 'admin' | 'manager' | 'cashier'
  isActive: boolean
  hasPin?: boolean
  createdAt: string
}

// ─── M-Pesa (STK Push payment gateway) ────────────────────────────────────────

export type MpesaTransactionStatus =
  | 'pending'
  | 'success'
  | 'failed'
  | 'timeout'
  | 'cancelled'

/** Mirrors the whitelist in server/services/mpesaPaymentService.toPublicJSON */
export interface MpesaTransaction {
  id: string
  saleId: string | null
  phoneNumber: string
  amount: number
  status: MpesaTransactionStatus
  merchantRequestId: string | null
  checkoutRequestId: string | null
  mpesaReceiptNumber: string | null
  resultDesc: string | null
  transactionDate: string | null
  initiatedAt: string
  completedAt: string | null
}

// ─── Cart types (frontend only) ───────────────────────────────────────────────
export interface CartItem {
  product: Product
  quantity: number
  subtotal: number
  unitBarcode?: string
  customPrice?: number
  isPriceOverridden?: boolean
  originalPrice?: number
  overrideReason?: string
  authorizedBy?: string
}

// ─── Security & Audit Log Types ───────────────────────────────────────────────
export type AuditCategory = 'sale' | 'inventory' | 'cash_drawer' | 'auth' | 'settings'
export type AuditSeverity = 'low' | 'medium' | 'high' | 'critical'

export interface AuditLog {
  id: string
  action: string
  category: AuditCategory
  severity: AuditSeverity
  reason: string | null
  details: Record<string, any> | null
  userId: string
  authorizedById: string | null
  branchId: string | null
  tenantId: string | null
  ipAddress: string | null
  createdAt: string
  updatedAt: string
  Performer?: {
    id: string
    username: string
    role: string
    email?: string
  }
  Authorizer?: {
    id: string
    username: string
    role: string
    email?: string
  } | null
  Branch?: {
    id: string
    name: string
    code: string
  } | null
}

export interface PaginatedAuditLogs {
  total: number
  page: number
  totalPages: number
  logs: AuditLog[]
}

export interface AuditStats {
  totalLogs: number
  voidsCount: number
  discountsCount: number
  priceOverridesCount: number
  drawerOpensCount: number
}

// ─── API response wrappers ────────────────────────────────────────────────────
export interface PaginatedProducts {
  total: number
  page: number
  products: Product[]
}

export interface PaginatedSales {
  total: number
  page: number
  sales: Sale[]
}

export interface PaginatedCustomers {
  total: number
  page: number
  customers: Customer[]
}

// ─── Till / Shift Management ──────────────────────────────────────────────────
export interface CashMovement {
  id: string
  type: 'cash_in' | 'cash_out'
  amount: number
  reason: string
  shiftId: string
  userId: string
  createdAt: string
  User?: { id: string; username: string }
}

export interface Shift {
  id: string
  shiftNumber: string
  status: 'open' | 'closed'
  openedAt: string
  closedAt?: string | null
  openingFloat: number
  cashSalesAmount: number
  cardSalesAmount: number
  mpesaSalesAmount: number
  creditSalesAmount: number
  otherSalesAmount: number
  totalSalesCount: number
  totalRefundsAmount: number
  paidInAmount: number
  paidOutAmount: number
  expectedCash: number
  actualCash?: number | null
  cashDifference?: number | null
  notes?: string | null
  branchId: string
  userId: string
  Branch?: Branch
  User?: { id: string; username: string; role: string }
  CashMovements?: CashMovement[]
}

export interface XReport {
  reportType?: string
  shiftId: string
  shiftNumber: string
  status?: string
  openedAt: string
  openedBy?: string
  branchName?: string
  branch?: Branch
  openingFloat: number
  salesCount: number
  cashSalesAmount: number
  cardSalesAmount: number
  mpesaSalesAmount: number
  creditSalesAmount: number
  otherSalesAmount: number
  totalSalesAmount: number
  totalRefundsAmount: number
  totalDiscountAmount: number
  totalTaxAmount: number
  paidInAmount: number
  paidOutAmount: number
  expectedCash: number
  movements?: CashMovement[]
}

export interface ZReport extends XReport {
  closedAt?: string
  cashier?: string
  actualCash: number
  cashDifference: number
  discrepancyStatus: string
}
