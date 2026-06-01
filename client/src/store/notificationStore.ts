import { create } from 'zustand'
import api from '@/lib/api'

export interface Notification {
  id: string
  title: string
  message: string
  type: string
  isRead: boolean
  actionLink?: string
  createdAt: string
}

interface NotificationStore {
  notifications: Notification[]
  loading: boolean
  fetchNotifications: (branchId?: string) => Promise<void>
  markAsRead: (id: string) => Promise<void>
  markAllAsRead: (branchId?: string) => Promise<void>
  unreadCount: () => number
}

export const useNotificationStore = create<NotificationStore>((set, get) => ({
  notifications: [],
  loading: false,

  fetchNotifications: async (branchId) => {
    set({ loading: true })
    try {
      const params: any = {}
      if (branchId) params.branchId = branchId
      const { data } = await api.get('/notifications', { params })
      set({ notifications: data })
    } catch (error) {
      console.error('Failed to fetch notifications:', error)
    } finally {
      set({ loading: false })
    }
  },

  markAsRead: async (id) => {
    // Optimistic update
    set((state) => ({
      notifications: state.notifications.map((n) =>
        n.id === id ? { ...n, isRead: true } : n
      )
    }))
    try {
      await api.put(`/notifications/${id}/read`)
    } catch (error) {
      console.error('Failed to mark notification as read:', error)
      // Revert if failed could be implemented here
    }
  },

  markAllAsRead: async (branchId) => {
    set((state) => ({
      notifications: state.notifications.map((n) => ({ ...n, isRead: true }))
    }))
    try {
      const params: any = {}
      if (branchId) params.branchId = branchId
      await api.put('/notifications/mark-all-read', null, { params })
    } catch (error) {
      console.error('Failed to mark all as read:', error)
    }
  },

  unreadCount: () => get().notifications.filter((n) => !n.isRead).length
}))
