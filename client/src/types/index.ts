export interface Product {
  id: string
  name: string
  price: number
  category: string
  stock: number
  sku?: string
  image?: string
}

export interface OrderItem {
  product: Product
  quantity: number
  subtotal: number
}

export interface Order {
  id: string
  items: OrderItem[]
  total: number
  status: 'pending' | 'completed' | 'cancelled' | 'refunded'
  paymentMethod: 'cash' | 'card' | 'gcash' | 'maya'
  createdAt: string
  cashier: string
  customer?: string
}

export interface Customer {
  id: string
  name: string
  email?: string
  phone?: string
  totalOrders: number
  totalSpent: number
  joinedAt?: string
}

export interface User {
  id: string
  name: string
  role: 'admin' | 'cashier' | 'manager'
  email: string
}
