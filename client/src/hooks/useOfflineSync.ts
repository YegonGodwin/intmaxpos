import { useEffect } from 'react'
import { useOfflineStore } from '@/store/offlineStore'

/**
 * Hook to mount offline sync listeners and background heartbeat
 */
export function useOfflineSync() {
  const { init, checkConnectivity, isOnline, pendingCount, syncPendingSales } = useOfflineStore()

  useEffect(() => {
    // 1. Initialize store & listeners
    init()

    // 2. Heartbeat check every 25 seconds to detect dropped connection even without browser offline event
    const interval = setInterval(() => {
      checkConnectivity()
    }, 25000)

    return () => clearInterval(interval)
  }, [init, checkConnectivity])

  return {
    isOnline,
    pendingCount,
    syncPendingSales
  }
}
