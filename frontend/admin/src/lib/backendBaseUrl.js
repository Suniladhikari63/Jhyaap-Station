const configuredBackendUrl = import.meta.env.VITE_BACKEND_API_URL || import.meta.env.VITE_API_BASE_URL;

if (import.meta.env.PROD && !configuredBackendUrl) {
  throw new Error('Set VITE_BACKEND_API_URL when building the Admin app.');
}

export const BACKEND_API_URL = (configuredBackendUrl || 'http://127.0.0.1:8001').replace(/\/+$/, '');

const DEFAULT_API_TIMEOUT_MS = 10_000;

export async function fetchWithTimeout(input, options = {}, timeoutMs = DEFAULT_API_TIMEOUT_MS) {
  const controller = new AbortController();
  const callerSignal = options.signal;
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const abortFromCaller = () => controller.abort();

  if (callerSignal?.aborted) {
    abortFromCaller();
  } else {
    callerSignal?.addEventListener('abort', abortFromCaller, { once: true });
  }

  try {
    return await fetch(input, { ...options, signal: controller.signal });
  } catch (error) {
    if (timedOut) {
      const method = String(options.method || 'GET').toUpperCase();
      const guidance = ['GET', 'HEAD'].includes(method)
        ? 'Check your connection and try again.'
        : 'The change may have completed; refresh the data before retrying.';
      throw new Error(`Request timed out after ${Math.ceil(timeoutMs / 1000)} seconds. ${guidance}`);
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
    callerSignal?.removeEventListener('abort', abortFromCaller);
  }
}
