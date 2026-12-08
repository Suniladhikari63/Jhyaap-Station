import { useEffect, useState } from 'react'
import { BACKEND_API_URL } from '../lib/backendBaseUrl'

let listeners = new Set()
const RIDER_TOKEN_KEY = 'jhyaap_rider_token'
let state = {
  rider: null,
  loading: true,
  error: null,
  isAvailable: true,
}
let authInitialization = null

function emit() {
  for (const l of listeners) l()
}

function setState(partial) {
  state = { ...state, ...partial }
  emit()
}

async function restoreAuth() {
  const token = localStorage.getItem(RIDER_TOKEN_KEY)
  if (!token) {
    setState({ rider: null, loading: false, error: null, isAvailable: true })
    return
  }

  try {
    const response = await fetch(BACKEND_API_URL + '/api/v1/riders/me', {
      headers: { Authorization: `Bearer ${token}` },
    })
    const result = await response.json().catch(() => ({}))
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        localStorage.removeItem(RIDER_TOKEN_KEY)
        setState({ rider: null, loading: false, error: null, isAvailable: true })
        return
      }
      throw new Error(result.detail || 'Unable to restore rider session.')
    }

    const rider = { ...result, phone: result.phone_number, is_available: result.is_available ?? true }
    setState({
      rider,
      loading: false,
      error: null,
      isAvailable: result.is_available ?? true,
    })
  } catch (err) {
    console.error('Auth init error:', err)
    setState({ rider: null, loading: false, error: err.message, isAvailable: false })
  }
}

function initAuth() {
  if (!authInitialization) {
    authInitialization = restoreAuth().finally(() => {
      authInitialization = null
    })
  }
  return authInitialization
}

export function useAuthStore(selector = (s) => s) {
  const [snap, setSnap] = useState(state)

  useEffect(() => {
    const cb = () => setSnap(state)
    listeners.add(cb)
    return () => listeners.delete(cb)
  }, [])

  return selector(snap)
}

// Backend API-based login flow
export const authActions = {
  initAuth,

  login: async (phone, password) => {
    try {
      setState({ error: null })

      const trimmedPhone = phone.trim()
      const submittedPassword = password

      if (!trimmedPhone || !submittedPassword.trim()) {
        throw new Error('Phone and password are required')
      }

      const response = await fetch(BACKEND_API_URL + '/api/v1/auth/rider-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone_number: trimmedPhone, password: submittedPassword }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.detail || 'Invalid phone number or password')

      const rider = {
        ...result.rider,
        phone: result.rider.phone_number,
        is_available: result.rider.is_available ?? true,
      }
      localStorage.setItem(RIDER_TOKEN_KEY, result.access_token)
      setState({
        rider,
        loading: false,
        error: null,
        isAvailable: result.rider.is_available ?? true,
      })
    } catch (err) {
      setState({ error: err.message })
      throw err
    }
  },

  logout: async () => {
    try {
      localStorage.removeItem(RIDER_TOKEN_KEY)
      setState({ rider: null, loading: false, error: null, isAvailable: true })
    } catch (err) {
      setState({ error: err.message })
      throw err
    }
  },

}

export function getAuthStoreState() {
  return {
    ...state,
    initAuth,
    login: authActions.login,
    logout: authActions.logout,
  }
}
