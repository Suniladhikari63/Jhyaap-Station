import { BACKEND_API_URL as API_BASE } from '@/lib/backendBaseUrl';
import { getCustomerAccessToken, handleExpiredCustomerSession } from '@/lib/customerAuthSession';

function getResponseError(body, status) {
  const detail = body?.detail ?? body?.message;
  if (typeof detail === 'string' && detail.trim()) return detail;
  if (Array.isArray(detail)) {
    const messages = detail.map((item) => item?.msg).filter(Boolean);
    if (messages.length) return messages.join('; ');
  }
  if (detail && typeof detail === 'object' && typeof detail.message === 'string' && detail.message.trim()) {
    return detail.message;
  }
  return `API request failed with status ${status}.`;
}

async function request(path, options = {}) {
  const accessToken = getCustomerAccessToken();
  const response = await fetch(API_BASE + path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: 'Bearer ' + accessToken } : {}),
      ...(options.headers || {}),
    },
  });
  let body = {};
  try {
    body = await response.json();
  } catch {
    body = {};
  }
  if (response.status === 401 && accessToken) handleExpiredCustomerSession();
  if (!response.ok) throw new Error(getResponseError(body, response.status));
  return body;
}

export async function getDeliveryFees() {
  return request('/api/v1/delivery-fees');
}

export function getDeliveryQuote(latitude, longitude, signal) {
  const params = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
  });
  return request(`/api/v1/delivery-fees/quote?${params.toString()}`, { signal });
}

export function getPaymentQrCodes() {
  return request('/api/v1/app-config/payment_qr_codes');
}

export function getLoyaltyBalance() {
  return request('/api/v1/customers/me/loyalty');
}

export async function uploadPaymentScreenshot(file) {
  const formData = new FormData();
  formData.append('file', file);
  
  const response = await fetch(API_BASE + '/api/v1/uploads/payment-screenshot', {
    method: 'POST',
    headers: {
      ...(getCustomerAccessToken()
        ? { Authorization: 'Bearer ' + getCustomerAccessToken() }
        : {}),
    },
    body: formData,
  });
  
  const body = await response.json().catch(() => ({}));
  if (response.status === 401 && getCustomerAccessToken()) handleExpiredCustomerSession();
  if (!response.ok) throw new Error(body.detail || body.message || 'Upload failed');
  return body;
}

export function createBackendOrder(order) {
  return request('/api/v1/orders/customer/create', {
    method: 'POST',
    body: JSON.stringify({
      customer_id: order.userId,
      age_confirmed: localStorage.getItem('jhyaap_age_verified') === 'true',
      client_order_id: order.id,
      items: order.items.map((item) => ({
        product_id: item.product?.id || item.id,
        name: item.product?.name || item.name || 'Unknown Product',
        quantity: item.quantity,
        price: Number(item.product?.price ?? item.price),
      })),
      delivery_address: [order.address.label, order.address.street, order.address.area].filter(Boolean).join(', '),
      delivery_notes: order.notes || null,
      payment_method: order.paymentMethod || 'cod',
      delivery_fee_payment_method: order.deliveryFeePaymentMethod || null,
      coupon_code: order.couponCode || null,
      payment_screenshot: order.paymentScreenshot || null,
      customer_phone: order.customerPhone || null, // Include customer phone number
      alternative_phone: order.alternativePhone || null,
      delivery_distance_km: order.deliveryDistanceKm,
      delivery_latitude: Number(order.address?.lat ?? order.address?.latitude),
      delivery_longitude: Number(order.address?.lng ?? order.address?.longitude),
      points_to_redeem: Number(order.pointsRedeemed || 0),
      delivery_fee_payment_amount: order.deliveryFee,
      delivery_location_url: order.address?.locationUrl || null,
    }),
  });
}

export function getBackendOrders() {
  return request('/api/v1/orders');
}

export function getBackendCustomerOrders(customerId) {
  return request('/api/v1/orders/customer/' + encodeURIComponent(customerId));
}
export function getBackendOrderTracking(orderId) {
  return request('/api/v1/orders/' + encodeURIComponent(orderId) + '/tracking');
}
export function getBackendOrderTrackingByNumber(orderNumber, accessToken) {
  const params = new URLSearchParams();
  if (accessToken) params.set('access_token', accessToken);
  const query = params.toString();
  return request('/api/v1/orders/tracking/by-number/' + encodeURIComponent(orderNumber) + (query ? `?${query}` : ''));
}
export function getBackendOrderNotifications(orderId) {
  return request('/api/v1/orders/' + encodeURIComponent(orderId) + '/notifications');
}
export function getDeliveryRating(orderId) {
  return request('/api/v1/orders/' + encodeURIComponent(orderId) + '/rating');
}

export function submitDeliveryRating(orderId, customerId, rating, review) {
  return request('/api/v1/orders/' + encodeURIComponent(orderId) + '/rating', {
    method: 'POST',
    body: JSON.stringify({ customer_id: customerId, rating, review: review || null }),
  });
}

export function validateCoupon(code, orderAmount) {
  return request('/api/v1/coupons/validate', {
    method: 'POST',
    body: JSON.stringify({ code, order_amount: Number(orderAmount) }),
  });
}

export function changeCustomerPassword(customerId, currentPassword, newPassword, token) {
  return request('/api/v1/customers/' + encodeURIComponent(customerId) + '/password', {
    method: 'PUT',
    headers: token ? { Authorization: 'Bearer ' + token } : {},
    body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
  });
}

export function updateCustomerProfile(customerId, updates, token) {
  return request('/api/v1/customers/' + encodeURIComponent(customerId), {
    method: 'PUT',
    headers: token ? { Authorization: 'Bearer ' + token } : {},
    body: JSON.stringify({
      ...(updates.name !== undefined ? { name: updates.name } : {}),
      ...(updates.email !== undefined ? { email: updates.email } : {}),
      ...(updates.address !== undefined ? { address: updates.address } : {}),
    }),
  });
}

export function cancelOrder(orderId) {
  return request('/api/v1/orders/' + encodeURIComponent(orderId) + '/cancel', {
    method: 'DELETE',
  });
}




export function deleteCustomerAccount(customerId, token) {
  return request('/api/v1/customers/' + encodeURIComponent(customerId), {
    method: 'DELETE',
    headers: token ? { Authorization: 'Bearer ' + token } : {},
  });
}
