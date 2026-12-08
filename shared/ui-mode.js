export function applyUiMode() {
  if (typeof document === 'undefined') return

  const root = document.documentElement
  const savedTheme = window.localStorage.getItem('theme')
  const preferredTheme = window.matchMedia?.('(prefers-color-scheme: light)').matches
    ? 'light'
    : 'dark'
  const theme = savedTheme || preferredTheme

  root.dataset.theme = theme
  root.style.colorScheme = theme
}
