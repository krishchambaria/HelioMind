import { Navigate, Outlet } from 'react-router-dom';
import LoadingState from '../components/LoadingState';
import { useAuth } from '../hooks/useAuth';

export default function PublicOnlyRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-helio-bg">
        <LoadingState label="Checking session…" />
      </div>
    );
  }
  if (user) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}
