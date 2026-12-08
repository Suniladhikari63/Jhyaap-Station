import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { ADMIN_BASE_PATH, ADMIN_LOGIN_PATH } from '@/lib/adminRoutes';
import { hasAdminPermission } from '@/lib/adminPermissions';

export default function ProtectedRoute({ children, requiredRole = null, requiredPermission = null, requiredAnyPermission = [], requiredPermissions = [] }) {
  const { isAuthenticated, loading, user, hasRole } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#C9A84C]"></div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to={ADMIN_LOGIN_PATH} replace />;
  }

  if (requiredRole && !hasRole(requiredRole)) {
    return <Navigate to={ADMIN_BASE_PATH} replace state={{ accessDenied: true }} />;
  }

  if (requiredPermission && !hasAdminPermission(user?.role, requiredPermission)) {
    return <Navigate to={ADMIN_BASE_PATH} replace state={{ accessDenied: true }} />;
  }
  if (requiredAnyPermission.length && !requiredAnyPermission.some((permission) => hasAdminPermission(user?.role, permission))) {
    return <Navigate to={ADMIN_BASE_PATH} replace state={{ accessDenied: true }} />;
  }
  if (requiredPermissions.some((permission) => !hasAdminPermission(user?.role, permission))) {
    return <Navigate to={ADMIN_BASE_PATH} replace state={{ accessDenied: true }} />;
  }

  return children ? children : <Outlet />;
}
