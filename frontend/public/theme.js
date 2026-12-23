const theme = localStorage.getItem('nentora-theme') ?? 'system'
const prefersDark = matchMedia('(prefers-color-scheme: dark)').matches
document.documentElement.classList.toggle('dark', theme === 'dark' || (theme === 'system' && prefersDark))
