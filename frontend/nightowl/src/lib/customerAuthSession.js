export const CUSTOMER_ACCESS_TOKEN_KEY = 'jhyaap_access_token';
export const CUSTOMER_SESSION_KEY = 'jhyaap_session';

export function getCustomerAccessToken() {
  return typeof window === 'undefined'
    ? null
    : window.localStorage.getItem(CUSTOMER_ACCESS_TOKEN_KEY);
}

export function clearCustomerCredentials() {
  window.localStorage.removeItem(CUSTOMER_ACCESS_TOKEN_KEY);
  window.localStorage.removeItem(CUSTOMER_SESSION_KEY);
}

export function handleExpiredCustomerSession() {
  clearCustomerCredentials();
  window.dispatchEvent(new Event('jhyaap:customer-auth-expired'));
}
