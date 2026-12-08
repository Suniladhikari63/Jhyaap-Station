const configuredBackendUrl = import.meta.env.VITE_BACKEND_API_URL || import.meta.env.VITE_API_BASE_URL;

if (import.meta.env.PROD && !configuredBackendUrl) {
  throw new Error('Set VITE_BACKEND_API_URL when building the customer app.');
}

export const BACKEND_API_URL = (configuredBackendUrl || 'http://127.0.0.1:8001').replace(/\/+$/, '');
