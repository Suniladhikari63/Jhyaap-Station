const CONTAINER_ID = 'jhyaap-action-feedback'

function ensureContainer() {
  if (typeof document === 'undefined') return null

  let container = document.getElementById(CONTAINER_ID)
  if (!container) {
    container = document.createElement('div')
    container.id = CONTAINER_ID
    container.setAttribute('role', 'status')
    container.setAttribute('aria-live', 'polite')
    document.body.appendChild(container)
  }
  return container
}

export function showActionFeedback(message, type = 'success') {
  if (!message || typeof document === 'undefined') return

  const container = ensureContainer()
  if (!container) return

  const toast = document.createElement('div')
  toast.className = `action-feedback action-feedback--${type}`
  toast.textContent = String(message)
  container.appendChild(toast)

  requestAnimationFrame(() => toast.classList.add('action-feedback--visible'))

  window.setTimeout(() => {
    toast.classList.remove('action-feedback--visible')
    window.setTimeout(() => toast.remove(), 180)
  }, 3200)
}

export function installActionFeedbackViewport() {
  if (typeof document === 'undefined') return () => {}

  const updateViewport = () => {
    document.documentElement.style.setProperty('--jhyaap-vh', `${window.innerHeight * 0.01}px`)
  }

  updateViewport()
  window.addEventListener('resize', updateViewport)
  window.addEventListener('orientationchange', updateViewport)

  return () => {
    window.removeEventListener('resize', updateViewport)
    window.removeEventListener('orientationchange', updateViewport)
  }
}
