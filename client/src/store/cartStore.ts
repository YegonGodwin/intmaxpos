import { create } from 'zustand'
import type { Product, CartItem } from '@/types'

interface CartStore {
  items: CartItem[]
  discount: number
  addItem: (product: Product) => void
  removeItem: (productId: string) => void
  updateQty: (productId: string, qty: number) => void
  setDiscount: (discount: number) => void
  clearCart: () => void
  total: () => number
  subtotal: () => number
  tax: () => number
}

const TAX_RATE = 0.12

function toMoney(value: unknown): number {
  const amount = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(amount) ? amount : 0
}

function lineSubtotal(item: CartItem): number {
  return item.quantity * toMoney(item.product.price)
}

export const useCartStore = create<CartStore>((set, get) => ({
  items: [],
  discount: 0,

  addItem: (product) => {
    const items = get().items
    const existing = items.find((i) => i.product.id === product.id)
    if (existing) {
      set({
        items: items.map((i) =>
          i.product.id === product.id
            ? { ...i, quantity: i.quantity + 1, subtotal: (i.quantity + 1) * toMoney(i.product.price) }
            : i
        ),
      })
    } else {
      set({ items: [...items, { product, quantity: 1, subtotal: toMoney(product.price) }] })
    }
  },

  removeItem: (productId) =>
    set({ items: get().items.filter((i) => i.product.id !== productId) }),

  updateQty: (productId, qty) => {
    if (qty <= 0) {
      get().removeItem(productId)
      return
    }
    set({
      items: get().items.map((i) =>
        i.product.id === productId
          ? { ...i, quantity: qty, subtotal: qty * toMoney(i.product.price) }
          : i
      ),
    })
  },

  setDiscount: (discount) => set({ discount: toMoney(discount) }),
  clearCart: () => set({ items: [], discount: 0 }),

  subtotal: () => get().items.reduce((sum, i) => sum + lineSubtotal(i), 0),
  tax: () => get().subtotal() * TAX_RATE,
  total: () => {
    const sub = get().subtotal()
    const tax = get().tax()
    const disc = toMoney(get().discount)
    return Math.max(0, sub + tax - disc)
  },
}))
