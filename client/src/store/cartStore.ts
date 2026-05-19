import { create } from 'zustand'
import type { Product, OrderItem } from '@/types'

interface CartStore {
  items: OrderItem[]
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
            ? { ...i, quantity: i.quantity + 1, subtotal: (i.quantity + 1) * i.product.price }
            : i
        ),
      })
    } else {
      set({ items: [...items, { product, quantity: 1, subtotal: product.price }] })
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
          ? { ...i, quantity: qty, subtotal: qty * i.product.price }
          : i
      ),
    })
  },

  setDiscount: (discount) => set({ discount }),
  clearCart: () => set({ items: [], discount: 0 }),

  subtotal: () => get().items.reduce((sum, i) => sum + i.subtotal, 0),
  tax: () => get().subtotal() * TAX_RATE,
  total: () => {
    const sub = get().subtotal()
    const tax = get().tax()
    const disc = get().discount
    return sub + tax - disc
  },
}))
