import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { hasAdminPermission } from '@/lib/adminPermissions';
import { adminPath } from '@/lib/adminRoutes';

export default function AdminWorkflowLinks({ items }) {
  const { user } = useAuth();
  const visibleItems = items.filter(({ permission, anyPermission }) => (
    permission
      ? hasAdminPermission(user?.role, permission)
      : anyPermission?.some((entry) => hasAdminPermission(user?.role, entry))
  ));

  if (!visibleItems.length) return null;

  return (
    <nav aria-label="Connected workflows" className="flex flex-wrap items-center gap-2 rounded-lg border border-orange-200/70 bg-orange-50/60 px-3 py-2 dark:border-white/10 dark:bg-white/[0.03]">
      <span className="mr-1 text-[10px] font-semibold uppercase tracking-wide text-orange-700 dark:text-orange-300">Next steps</span>
      {visibleItems.map(({ label, path }) => (
        <Link key={path} to={adminPath(path)} className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:border-orange-400 hover:text-orange-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:text-orange-300">
          {label}<ArrowUpRight className="h-3 w-3" />
        </Link>
      ))}
    </nav>
  );
}
