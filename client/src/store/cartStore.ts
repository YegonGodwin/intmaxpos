import { create } from 'zustand'
import type { Product, CartItem } from '@/types'

export type DiscountType = 'percentage' | 'fixed'

interface CartStore {
  items: CartItem[]
  discountType: DiscountType
  discountValue: number
  vatEnabled: boolean
  vatRate: number
  setVat: (enabled: boolean, rate?: number) => void
  addItem: (product: Product) => void
  removeItem: (productId: string, unitBarcode?: string) => void
  updateQty: (productId: string, qty: number, unitBarcode?: string) => void
  overridePrice: (productId: string, newPrice: number, reason: string, authorizer: string, unitBarcode?: string) => void
  resetPrice: (productId: string, unitBarcode?: string) => void
  setDiscount: (type: DiscountType, value: number) => void
  clearCart: () => void
  discountAmount: () => number
  total: () => number
  subtotal: () => number
  tax: () => number
}

const DEFAULT_VAT_RATE = 0.16

function toMoney(value: unknown): number {
  const amount = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(amount) ? amount : 0
}

function getItemUnitPrice(item: CartItem): number {
  return item.customPrice !== undefined && item.customPrice !== null
    ? toMoney(item.customPrice)
    : toMoney(item.product.price)
}

function lineSubtotal(item: CartItem): number {
  return item.quantity * getItemUnitPrice(item)
}

export const useCartStore = create<CartStore>((set, get) => ({
  items: [],
  discountType: 'fixed',
  discountValue: 0,
  vatEnabled: false,
  vatRate: DEFAULT_VAT_RATE,

  setVat: (enabled, rate) => set({
    vatEnabled: enabled,
    vatRate: rate !== undefined ? rate : get().vatRate,
  }),

  addItem: (product) => {
    const items = get().items
    const unitBarcode = product.unitInfo?.barcode
    const existing = items.find((i) =>
      i.product.id === product.id && i.unitBarcode === unitBarcode
    )
    if (existing) {
      set({
        items: items.map((i) =>
          (i.product.id === product.id && i.unitBarcode === unitBarcode)
            ? { ...i, quantity: i.quantity + 1, subtotal: (i.quantity + 1) * getItemUnitPrice(i) }
            : i
        ),
      })
    } else {
      set({
        items: [...items, {
          product,
          quantity: 1,
          subtotal: toMoney(product.price),
          originalPrice: toMoney(product.price),
          unitBarcode
        }]
      })
    }
  },

  removeItem: (productId, unitBarcode) =>
    set({ items: get().items.filter((i) => !(i.product.id === productId && i.unitBarcode === unitBarcode)) }),

  updateQty: (productId, qty, unitBarcode) => {
    if (qty <= 0) {
      get().removeItem(productId, unitBarcode)
      return
    }
    set({
      items: get().items.map((i) =>
        (i.product.id === productId && i.unitBarcode === unitBarcode)
          ? { ...i, quantity: qty, subtotal: qty * getItemUnitPrice(i) }
          : i
      ),
    })
  },

  overridePrice: (productId, newPrice, reason, authorizer, unitBarcode) => {
    const parsedPrice = Math.max(0, toMoney(newPrice))
    set({
      items: get().items.map((i) => {
        if (i.product.id === productId && i.unitBarcode === unitBarcode) {
          const original = i.originalPrice ?? toMoney(i.product.price)
          return {
            ...i,
            customPrice: parsedPrice,
            isPriceOverridden: parsedPrice !== original,
            originalPrice: original,
            overrideReason: reason,
            authorizedBy: authorizer,
            subtotal: i.quantity * parsedPrice
          }
        }
        return i
      })
    })
  },

  resetPrice: (productId, unitBarcode) => {
    set({
      items: get().items.map((i) => {
        if (i.product.id === productId && i.unitBarcode === unitBarcode) {
          const orig = i.originalPrice ?? toMoney(i.product.price)
          return {
            ...i,
            customPrice: undefined,
            isPriceOverridden: false,
            overrideReason: undefined,
            authorizedBy: undefined,
            subtotal: i.quantity * orig
          }
        }
        return i
      })
    })
  },

  setDiscount: (type, value) => set({ discountType: type, discountValue: toMoney(value) }),
  clearCart: () => set({ items: [], discountType: 'fixed', discountValue: 0, vatEnabled: false, vatRate: DEFAULT_VAT_RATE }),

  subtotal: () => get().items.reduce((sum, i) => sum + lineSubtotal(i), 0),
  tax: () => get().vatEnabled ? get().subtotal() * get().vatRate : 0,

  discountAmount: () => {
    const { discountType, discountValue } = get()
    const sub = get().subtotal()
    const tax = get().tax()
    const gross = sub + tax
    if (discountType === 'percentage') {
      return Math.min(parseFloat(((discountValue / 100) * gross).toFixed(2)), gross)
    }
    return Math.min(toMoney(discountValue), gross)
  },

  total: () => Math.max(0, get().subtotal() + get().tax() - get().discountAmount()),
}))
