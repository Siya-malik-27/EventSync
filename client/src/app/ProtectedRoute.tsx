import { Navigate, Outlet, useLocation } from 'react-router-dom';
import type { UserRole } from '@eventsync/shared';
import { useAuth } from '../features/auth/useAuth';

export function ProtectedRoute({ roles }: { roles?: UserRole[] }) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-[60svh] items-center justify-center">
        <div className="flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.2em] text-ivory-400">
          <span className="h-2 w-2 animate-pulse bg-coral-500" />
          Restoring your session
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
