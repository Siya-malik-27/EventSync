import { Navigate, Outlet, useLocation } from 'react-router-dom';
import type { UserRole } from '@eventsync/shared';
import { useAuth } from '../features/auth/useAuth';

export function ProtectedRoute({ roles }: { roles?: UserRole[] }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-[60svh] items-center justify-center">
        <div className="flex items-center gap-3 text-[12px] font-medium text-ink-500">
          <span className="h-2 w-2 animate-pulse rounded-full bg-accent-strong" />
          Restoring your session…
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/account" replace />;
  }

  return <Outlet />;
}
