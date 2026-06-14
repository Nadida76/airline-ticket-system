import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';

const getHomeByRole = (user) => {
  if (!user?.role) return '/';

  switch (user.role) {
    case 'admin':
      return '/admin';
    case 'operator':
      return '/operator';
    case 'passenger':
      return '/passenger';
    default:
      return '/';
  }
};

const ProtectedRoute = ({ children, roles = [] }) => {
  const { user, loading, isAuthenticated, hasRole } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div
        style={{
          minHeight: '50vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: '#64748b',
          fontSize: '16px',
        }}
      >
        Проверка авторизации...
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: location }}
      />
    );
  }

  if (Array.isArray(roles) && roles.length > 0 && !hasRole(roles)) {
    return (
      <Navigate
        to={getHomeByRole(user)}
        replace
      />
    );
  }

  return children;
};

export default ProtectedRoute;