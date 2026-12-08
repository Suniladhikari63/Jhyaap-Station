import { clearAdminSession } from '@/lib/sessionManager';
import { ADMIN_LOGIN_PATH } from '@/lib/adminRoutes';
import { BACKEND_API_URL as API_BASE, fetchWithTimeout } from '@/lib/backendBaseUrl';

async function request(path, options = {}) {
  const adminToken = typeof window !== 'undefined' ? window.localStorage.getItem('nightowl_admin_token') : null;
  const response = await fetchWithTimeout(API_BASE + path, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(adminToken ? { Authorization: 'Bearer ' + adminToken } : {}), ...(options.headers || {}) },
  });
  const body = await response.json().catch(() => ({}));
  if (response.status === 401 && typeof window !== 'undefined') {
    clearAdminSession();
    window.location.assign(ADMIN_LOGIN_PATH);
  }
  if (!response.ok) throw new Error(body.detail || body.message || ('API request failed: ' + response.status));
  return body;
}

export async function getDeliveryFees() {
  return request('/api/v1/delivery-fees');
}

export async function updateDeliveryFee(areaName, data) {
  return request(`/api/v1/delivery-fees/${encodeURIComponent(areaName)}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  });
}

export async function uploadPaymentScreenshot(file) {
  const formData = new FormData();
  formData.append('file', file);
  
  const adminToken = typeof window !== 'undefined' ? window.localStorage.getItem('nightowl_admin_token') : null;
  const response = await fetchWithTimeout(API_BASE + '/api/v1/uploads/payment-screenshot', {
    method: 'POST',
    headers: adminToken ? { Authorization: 'Bearer ' + adminToken } : {},
    body: formData,
  }, 60_000);
  
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.detail || body.message || 'Upload failed');
  return body;
}

export async function getPaymentScreenshot(filename) {
  const path = filename.startsWith('http') ? new URL(filename).pathname : filename;
  const screenshotFilename = decodeURIComponent(path.split('/').filter(Boolean).at(-1) || '');
  const adminToken = typeof window !== 'undefined' ? window.localStorage.getItem('nightowl_admin_token') : null;
  const response = await fetchWithTimeout(
    `${API_BASE}/api/v1/uploads/payment-screenshot/${encodeURIComponent(screenshotFilename)}`,
    { headers: adminToken ? { Authorization: `Bearer ${adminToken}` } : {} },
  );
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.detail || 'Payment screenshot could not be loaded.');
  }
  return response.blob();
}

export async function uploadProductImage(file) {
  const formData = new FormData();
  formData.append('file', file);
  const adminToken = typeof window !== 'undefined' ? window.localStorage.getItem('nightowl_admin_token') : null;
  const response = await fetchWithTimeout(API_BASE + '/api/v1/products/upload-image', {
    method: 'POST',
    headers: adminToken ? { Authorization: 'Bearer ' + adminToken } : {},
    body: formData,
  }, 60_000);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.detail || body.message || 'Image upload failed');
  if (!body.url) throw new Error('The backend did not return an image URL.');
  return body;
}

export function getInventoryMovements(limit = 200) {
  return request(`/api/v1/inventory/movements?limit=${encodeURIComponent(limit)}`);
}

export function createInventoryMovement(movement) {
  return request('/api/v1/inventory/movements', {
    method: 'POST',
    body: JSON.stringify(movement),
  });
}

export function setInventoryStock(productId, stockQuantity, reason) {
  return request(`/api/v1/inventory/products/${encodeURIComponent(productId)}/stock`, {
    method: 'PUT',
    body: JSON.stringify({ stock_quantity: stockQuantity, reason }),
  });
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
        name: item.product?.name || item.name,
        quantity: item.quantity,
        price: Number(item.product?.price ?? item.price),
      })),
      delivery_address: [order.address.label, order.address.street, order.address.area].filter(Boolean).join(', '),
      delivery_notes: order.notes || null,
      payment_method: order.paymentMethod || 'cod',
      payment_screenshot: order.paymentScreenshot || null,
    }),
  });
}

export function getBackendOrders() {
  return request('/api/v1/orders');
}

export function deleteBackendOrder(orderId) {
  return request('/api/v1/orders/' + encodeURIComponent(orderId), { method: 'DELETE' });
}

export function updateBackendOrderStatus(orderId, status) {
  return request('/api/v1/orders/' + encodeURIComponent(orderId) + '/status?status=' + encodeURIComponent(status), { method: 'PATCH' });
}

export function declineBackendOrderAssignment(orderId) {
  return request('/api/v1/orders/' + encodeURIComponent(orderId), {
    method: 'PUT',
    body: JSON.stringify({ status: 'pending', rider_id: null }),
  });
}

export function updateBackendOrderPayment(orderId, paymentStatus, remainingDue) {
  return request('/api/v1/orders/' + encodeURIComponent(orderId), {
    method: 'PUT',
    body: JSON.stringify({ payment_status: paymentStatus, remaining_due: remainingDue }),
  });
}

export function getBackendCustomerOrders(customerId) {
  return request('/api/v1/orders/customer/' + encodeURIComponent(customerId));
}
export function createBackendRider(rider) {
  return request('/api/v1/riders', { method: 'POST', body: JSON.stringify({
    name: rider.name,
    phone_number: rider.phone_number,
    password: rider.password,
    vehicle_type: rider.vehicle_type,
    vehicle_number: rider.vehicle_number,
    status: rider.status || 'active',
    is_available: rider.is_available ?? true,
  }) });
}

export function updateBackendRider(id, rider) {
  return request('/api/v1/riders/' + encodeURIComponent(id), { method: 'PUT', body: JSON.stringify(rider) });
}

export function deleteBackendRider(id) {
  return request('/api/v1/riders/' + encodeURIComponent(id), { method: 'DELETE' });
}

export function assignRiderToOrder(orderId, riderId) {
  return request('/api/v1/orders/' + encodeURIComponent(orderId), { 
    method: 'PUT', 
    body: JSON.stringify({ rider_id: riderId }) 
  });
}

export function getBackendRiders() {
  return request('/api/v1/riders');
}

export function getAdminRiderTrackingLocation(orderId) {
  return request(`/api/v1/tracking/${encodeURIComponent(orderId)}/location/admin`);
}

export function getBackendRider(id) {
  return request('/api/v1/riders/' + encodeURIComponent(id));
}

export function getBackendCoupons() {
  return request('/api/v1/coupons');
}

export function createBackendCoupon(coupon) {
  return request('/api/v1/coupons', { method: 'POST', body: JSON.stringify(coupon) });
}

export function updateBackendCoupon(id, coupon) {
  return request('/api/v1/coupons/' + encodeURIComponent(id), { method: 'PUT', body: JSON.stringify(coupon) });
}

export function deleteBackendCoupon(id) {
  return request('/api/v1/coupons/' + encodeURIComponent(id), { method: 'DELETE' });
}

export function getBackendCustomers() {
  return request('/api/v1/customers');
}
export function getBackendSalesSummary(days = 7) {
  return request('/api/v1/reports/sales/summary?days=' + encodeURIComponent(days));
}

export function getAdminSuppliers() {
  return request('/api/v1/admin-operations/suppliers');
}

export function createAdminSupplier(supplier) {
  return request('/api/v1/admin-operations/suppliers', { method: 'POST', body: JSON.stringify(supplier) });
}

export function updateAdminSupplier(id, supplier) {
  return request(`/api/v1/admin-operations/suppliers/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify(supplier),
  });
}

export function archiveAdminSupplier(id) {
  return request(`/api/v1/admin-operations/suppliers/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function getAdminPurchaseOrders() {
  return request('/api/v1/admin-operations/purchase-orders');
}

export function createAdminPurchaseOrder(order) {
  return request('/api/v1/admin-operations/purchase-orders', { method: 'POST', body: JSON.stringify(order) });
}

export function updateAdminPurchaseOrderStatus(id, status) {
  return request(`/api/v1/admin-operations/purchase-orders/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export function getAdminPosSales() {
  return request('/api/v1/admin-operations/pos-sales');
}

export function createAdminPosSale(sale) {
  return request('/api/v1/admin-operations/pos-sales', { method: 'POST', body: JSON.stringify(sale) });
}

export function getAdminSettlements() {
  return request('/api/v1/admin-operations/settlements');
}

export function createAdminSettlement(settlement) {
  return request('/api/v1/admin-operations/settlements', { method: 'POST', body: JSON.stringify(settlement) });
}

export function updateAdminSettlementStatus(id, status) {
  return request(`/api/v1/admin-operations/settlements/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export function getAdminRiderCodOrders() {
  return request('/api/v1/admin-operations/rider-cod/orders');
}

export function getAdminRiderCodSettlements() {
  return request('/api/v1/admin-operations/rider-cod/settlements');
}

export function createAdminRiderCodSettlement(settlement) {
  return request('/api/v1/admin-operations/rider-cod/settlements', {
    method: 'POST',
    body: JSON.stringify(settlement),
  });
}

export function updateAdminRiderCodSettlementStatus(id, status) {
  return request(`/api/v1/admin-operations/rider-cod/settlements/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export function getAdminRiderCodReport(days = 30) {
  return request(`/api/v1/admin-operations/rider-cod/report?days=${encodeURIComponent(days)}`);
}

export function getAdminPayments({ status, method, order_id, rider_id, limit = 200, offset = 0 } = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ status, method, order_id, rider_id, limit, offset })) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  return request(`/api/v1/admin-operations/payments?${params}`);
}

export function decideAdminPayment(id, decision) {
  return request(`/api/v1/admin-operations/payments/${encodeURIComponent(id)}/decision`, {
    method: 'POST',
    body: JSON.stringify(decision),
  });
}

export function getAdminDeductionRequests({ status, rider_id, limit = 200 } = {}) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ status, rider_id, limit })) {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  }
  return request(`/api/v1/admin-operations/deductions?${params}`);
}

export function decideAdminDeduction(id, decision) {
  return request(`/api/v1/admin-operations/deductions/${encodeURIComponent(id)}/decision`, {
    method: 'POST',
    body: JSON.stringify(decision),
  });
}

export function getAdminFinancialAuditEvents({ limit = 200, entity_type, entity_id } = {}) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (entity_type) params.set('entity_type', entity_type);
  if (entity_id) params.set('entity_id', entity_id);
  return request(`/api/v1/admin-operations/financial-audit-events?${params}`);
}

export function getAdminFinanceEntries() {
  return request('/api/v1/admin-operations/finance-entries');
}

export function createAdminFinanceEntry(entry) {
  return request('/api/v1/admin-operations/finance-entries', { method: 'POST', body: JSON.stringify(entry) });
}

export function updateAdminFinanceEntryStatus(id, status) {
  return request(`/api/v1/admin-operations/finance-entries/${encodeURIComponent(id)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
}

export function getAdminAuditLog(limit = 200) {
  return request(`/api/v1/admin-operations/audit-log?limit=${encodeURIComponent(limit)}`);
}

export function getBackendDailySales(days = 7) {
  return request('/api/v1/reports/sales/daily?days=' + encodeURIComponent(days));
}

export function getBackendPopularProducts(limit = 5) {
  return request('/api/v1/reports/products/popular?limit=' + encodeURIComponent(limit));
}
