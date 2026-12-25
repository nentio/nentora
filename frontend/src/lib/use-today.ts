import { useSyncExternalStore } from 'react'
import { toIso } from './dates'

const CHECK_INTERVAL_MS = 30_000

function subscribe(notify: () => void) {
  const timer = setInterval(notify, CHECK_INTERVAL_MS)
  document.addEventListener('visibilitychange', notify)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', notify)
  }
}

export function useToday() {
  return useSyncExternalStore(subscribe, () => toIso(new Date()))
}
