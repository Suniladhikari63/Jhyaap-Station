const rolePermissions = {
  super_admin: ['*'],
  owner: ['*'],
  admin: ['*'],
  order_manager: ['orders:read', 'orders:write', 'customers:read', 'riders:read'],
  inventory_manager: ['products:read', 'products:write', 'inventory:write', 'categories:write'],
  marketing_manager: ['marketing:write', 'products:read', 'categories:read'],
  delivery_coordinator: ['orders:read', 'orders:write', 'riders:read', 'riders:write', 'delivery_fees:write'],
  finance_manager: ['reports:read', 'payments:write', 'earnings:read', 'finance:write'],
  customer_support: ['orders:read', 'customers:read', 'notifications:write'],
};

export function hasAdminPermission(role, permission) {
  const permissions = rolePermissions[role] || [];
  return permissions.includes('*') || permissions.includes(permission);
}
