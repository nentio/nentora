import { useEffect, useEffectEvent } from 'react'

const SEQUENCE_TIMEOUT_MS = 900

let prefix = ''

export function isSequencePending() {
  return prefix !== ''
}

export function isTyping(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))
  )
}

function isInsideOverlay(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    target.closest(
      '[role="dialog"][data-state="open"], [role="alertdialog"], [role="menu"], [role="listbox"]',
    ) !== null
  )
}

export function useShortcuts(bindings: Record<string, () => void>) {
  const run = useEffectEvent((keys: string) => {
    const action = bindings[keys]
    action?.()
    return action !== undefined
  })

  useEffect(() => {
    let timer = 0

    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented) return
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        if (run('mod+k')) event.preventDefault()
        return
      }
      if (event.metaKey || event.ctrlKey || event.altKey) return
      if (isTyping(event.target) || isInsideOverlay(event.target)) return
      const keys = prefix ? `${prefix} ${event.key}` : event.key
      clearTimeout(timer)
      if (event.key === 'g' && !prefix) {
        prefix = 'g'
        timer = window.setTimeout(() => {
          prefix = ''
        }, SEQUENCE_TIMEOUT_MS)
        return
      }
      prefix = ''
      if (run(keys)) event.preventDefault()
    }

    window.addEventListener('keydown', onKeyDown)
    return () => {
      prefix = ''
      clearTimeout(timer)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])
}
