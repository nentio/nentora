import type { Schemas } from './api/client'

type Theme = Schemas['Theme']

const STORAGE_KEY = 'nentora-theme'
const prefersDark = matchMedia('(prefers-color-scheme: dark)')

let current: Theme = 'system'

function render() {
  const dark = current === 'dark' || (current === 'system' && prefersDark.matches)
  document.documentElement.classList.toggle('dark', dark)
}

prefersDark.addEventListener('change', render)

export function applyTheme(theme: Theme) {
  current = theme
  localStorage.setItem(STORAGE_KEY, theme)
  render()
}
