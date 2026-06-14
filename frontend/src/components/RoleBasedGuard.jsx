import { useAuth } from '../contexts/AuthContext';

const RoleBasedGuard = ({
  children,
  roles = [],
  allowedRoles = [],
  fallback = null,
}) => {
  const { hasRole, loading, user } = useAuth();

  const finalRoles = allowedRoles.length ? allowedRoles : roles;

  if (loading) {
    return <div className="loading-spinner">Загрузка...</div>;
  }

  if (finalRoles.length === 0) {
    return children;
  }

  if (typeof hasRole === 'function') {
    if (hasRole(finalRoles)) {
      return children;
    }
  } else if (finalRoles.includes(user?.role)) {
    return children;
  }

  return (
    fallback || (
      <div className="access-denied">
        <h2>Доступ запрещён</h2>
        <p>У вас недостаточно прав для просмотра этой страницы.</p>
      </div>
    )
  );
};

export default RoleBasedGuard;