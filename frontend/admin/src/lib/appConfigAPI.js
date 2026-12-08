import { clearAdminSession } from '@/lib/sessionManager';
import { ADMIN_LOGIN_PATH } from '@/lib/adminRoutes';
import { BACKEND_API_URL as API_BASE, fetchWithTimeout } from '@/lib/backendBaseUrl';

function handleUnauthorized(response) {
  if (response.status === 401 && typeof window !== 'undefined') {
    clearAdminSession();
    window.location.assign(ADMIN_LOGIN_PATH);
  }
}

export async function fetchAppConfig(key) {
  const response = await fetchWithTimeout(`${API_BASE}/api/v1/app-config/${encodeURIComponent(key)}`);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.detail || 'Unable to load campaign from Supabase.');
  return body.data;
}

export async function saveAppConfig(key, data) {
  const token = localStorage.getItem('nightowl_admin_token');
  const response = await fetchWithTimeout(`${API_BASE}/api/v1/app-config/${encodeURIComponent(key)}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ data }),
  });
  const body = await response.json().catch(() => ({}));
  handleUnauthorized(response);
  if (!response.ok) throw new Error(body.detail || 'Unable to save campaign to Supabase.');
  return body.data;
}

export async function uploadPaymentQr(file) {
  const token = localStorage.getItem('nightowl_admin_token');
  const formData = new FormData();
  formData.append('file', file);
  const response = await fetchWithTimeout(`${API_BASE}/api/v1/uploads/payment-qr`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  }, 60_000);
  const body = await response.json().catch(() => ({}));
  handleUnauthorized(response);
  if (!response.ok) throw new Error(body.detail || 'Unable to upload payment QR image.');
  return body.path;
}
