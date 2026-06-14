import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import './Header.css';

const roleLabel = (role) => {
  switch (role) {
    case 'admin':
      return 'Админ';
    case 'operator':
      return 'Оператор';
    default:
      return 'Пассажир';
  }
};

const Header = () => {
  const navigate = useNavigate();
  const { user, logout, isAuthenticated, isAdmin, isOperator, isPassenger } = useAuth();

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true, state: { message: 'Вы вышли из системы.' } });
  };

  return (
    <header className="header">
      <div className="header-container">
        <Link to="/" className="logo">
          ✈️ Airline System
        </Link>

        <nav className="nav-menu">
          <Link to="/" className="nav-link">Поиск рейсов</Link>

          {isAuthenticated ? (
            <>
              {isPassenger && (
                <>
                  <Link to="/passenger" className="nav-link">Панель пассажира</Link>
                  <Link to="/my-bookings" className="nav-link">Мои бронирования</Link>
                </>
              )}

              <li>
                <NavLink to="/notifications">Уведомления</NavLink>
              </li>

              {isOperator && (
                <>
                  <Link to="/operator" className="nav-link">Панель оператора</Link>
                  <Link to="/operator/notifications" className="nav-link">Уведомления</Link>
                </>
              )}

              {isAdmin && (
                <>
                  <Link to="/admin" className="nav-link admin-link">Админ панель</Link>
                </>
              )}

              <Link to="/account" className="nav-link">Аккаунт</Link>
              <span className="user-name">
                {user?.username} ({roleLabel(user?.role)})
              </span>
              <button onClick={handleLogout} className="logout-btn">Выйти</button>
            </>
          ) : (
            <>
              <Link to="/register" className="nav-link">Регистрация</Link>
              <Link to="/login" className="nav-link">Войти</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
};

export default Header;
