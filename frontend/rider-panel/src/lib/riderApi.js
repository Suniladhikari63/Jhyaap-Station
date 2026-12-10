import { BACKEND_API_URL } from './backendBaseUrl'
import { authActions } from '../store/authStore'

export async function riderRequest(path, options = {}) {
  const token = localStorage.getItem('jhyaap_rider_token')
  const response = await fetch(`${BACKEND_API_URL}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  })
  const result = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 401) {
      await authActions.logout()
      throw new Error('Your rider session has expired. Please sign in again.')
    }
    throw new Error(result.detail || 'The request could not be completed.')
  }
  return result
}

export function getRiderOrders(riderId, status) {
  const query = status ? `?status=${encodeURIComponent(status)}` : ''
  return riderRequest(`/api/v1/orders/rider/${encodeURIComponent(riderId)}${query}`)
}

export function getRiderEarnings(riderId, start, end) {
  const params = new URLSearchParams({
    start_date: start.toISOString(),
    end_date: end.toISOString(),
  })
  return riderRequest(`/api/v1/earnings/rider/${encodeURIComponent(riderId)}?${params}`)
}

export function getRiderTips(start, end) {
  const params = new URLSearchParams({
    start_date: start.toISOString(),
    end_date: end.toISOString(),
  })
  return riderRequest(`/api/v1/earnings/me/tips?${params}`)
}

export function getRiderCollections(riderId) {
  return riderRequest(`/api/v1/earnings/rider/${encodeURIComponent(riderId)}/cash-on-hand`)
}

export function getRiderCollectionLedger() {
  return riderRequest('/api/v1/earnings/me/collections')
}

export function getRiderFinancialRecords(path) {
  return riderRequest(`/api/v1/earnings/me/${path}`)
}

export function submitRiderFinancialRecord(path, payload) {
  return riderRequest(`/api/v1/earnings/me/${path}`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export function getRiderNotifications() {
  return riderRequest('/api/v1/notifications/rider/me')
}

export function markRiderNotificationRead(notificationId) {
  return riderRequest(`/api/v1/notifications/rider/me/${encodeURIComponent(notificationId)}/read`, {
    method: 'PATCH',
  })
}

export function markAllRiderNotificationsRead() {
  return riderRequest('/api/v1/notifications/rider/me/mark-all-read', {
    method: 'POST',
  })
}

export function deleteRiderNotification(notificationId) {
  return riderRequest(`/api/v1/notifications/rider/me/${encodeURIComponent(notificationId)}`, {
    method: 'DELETE',
  })
}

export function getRiderCollectionDue(order) {
  if (String(order?.payment_method || '').toLowerCase() !== 'cod') return 0
  const amount = order.remaining_due ?? (order.payment_status === 'paid' ? 0 : order.total)
  return Math.max(0, Number(amount) || 0)
}
