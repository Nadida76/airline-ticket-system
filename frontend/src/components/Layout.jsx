import { useEffect, useMemo, useState } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { fetchNotifications } from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import './Layout.css';

const Layout = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, loading, isAuthenticated, isAdmin, isOperator, isPassenger, logout } = useAuth();

  const [notifications, setNotifications] = useState([]);

  const role = user?.role || 'guest';

  const unreadNotificationsCount = useMemo(() => {
    return notifications.filter((item) => {
      if (item?.read_date_at) return false;
      return String(item?.delivery_status || '').toLowerCase() !== 'read';
    }).length;
  }, [notifications]);

  useEffect(() => {
    const loadNotifications = async () => {
      if (!isAuthenticated) {
        setNotifications([]);
        return;
      }

      try {
        const data = await fetchNotifications();
        setNotifications(Array.isArray(data) ? data : []);
      } catch {
        setNotifications([]);
      }
    };

    loadNotifications();
  }, [isAuthenticated, location.pathname]);

  const handleLogout = async () => {
    await logout();
    navigate('/login', {
      replace: true,
      state: { message: 'Вы вышли из системы.' },
    });
  };

  const isActive = (path) => location.pathname === path;
  const isStartsWith = (path) => location.pathname.startsWith(path);

  const commonLinks = [
    { to: '/', label: 'Поиск рейсов' },
    ...(isAuthenticated ? [{ to: '/account', label: 'Аккаунт' }] : []),
    ...(isPassenger ? [{ to: '/my-bookings', label: 'Мои бронирования' }] : []),
    ...(isAuthenticated && !isOperator && !isAdmin
      ? [{ to: '/notifications', label: 'Уведомления', badge: true }]
      : []),
  ];

  const passengerLinks = [{ to: '/passenger', label: 'Панель пассажира' }];

  const operatorLinks = [
    { to: '/operator', label: 'Панель оператора' },
    { to: '/operator/orders', label: 'Заказы' },
    { to: '/operator/notifications', label: 'Уведомления', badge: true },
  ];

  const adminLinks = [
    { to: '/admin', label: 'Панель администратора' },
    { to: '/admin/users', label: 'Пользователи' },
    { to: '/admin/flights', label: 'Рейсы' },
    { to: '/admin/orders', label: 'Заказы' },
    { to: '/admin/payments', label: 'Платежи' },
    { to: '/admin/tickets', label: 'Билеты' },
    { to: '/admin/routes', label: 'Маршруты' },
    { to: '/admin/fares', label: 'Тарифы' },
    { to: '/admin/airlines', label: 'Авиакомпании' },
    { to: '/admin/airports', label: 'Аэропорты' },
    { to: '/admin/service-classes', label: 'Классы обслуживания' },
    { to: '/admin/notifications', label: 'Уведомления', badge: true },
  ];

  const renderLink = (item, active) => (
    <Link
      key={item.to}
      to={item.to}
      className={`nav-link ${active ? 'active' : ''}`}
    >
      <span>{item.label}</span>
      {item.badge && unreadNotificationsCount > 0 && (
        <span className="nav-link-badge">{unreadNotificationsCount}</span>
      )}
    </Link>
  );

  return (
    <div className="layout-shell">
      <aside className="sidebar">
        <div className="sidebar-top">
          <Link to="/" className="brand">
            <span className="brand-icon">✈</span>
            <div className="brand-text">
              <strong>Airline System</strong>
              <span>Управление авиабилетами</span>
            </div>
          </Link>
        </div>

        <div className="sidebar-sections">
          <div className="nav-section">
            <div className="nav-section-title">Основное</div>
            {commonLinks.map((item) => renderLink(item, isActive(item.to)))}
          </div>

          {isPassenger && (
            <div className="nav-section">
              <div className="nav-section-title">Пассажир</div>
              {passengerLinks.map((item) => renderLink(item, isStartsWith(item.to)))}
            </div>
          )}

          {(isOperator || isAdmin) && (
            <div className="nav-section">
              <div className="nav-section-title">Оператор</div>
              {operatorLinks.map((item) => renderLink(item, isStartsWith(item.to)))}
            </div>
          )}

          {isAdmin && (
            <div className="nav-section">
              <div className="nav-section-title">Администрирование</div>
              {adminLinks.map((item) => renderLink(item, isStartsWith(item.to)))}
            </div>
          )}
        </div>
      </aside>

      <div className="layout-main">
        <header className="topbar">
          <div className="topbar-left">
            <h1 className="page-title">Airline Ticket System Guiné-Bissau</h1>
            <p className="page-subtitle">
              Единая система поиска, бронирования и управления авиаперевозками
            </p>
          </div>

          <div className="topbar-right">
            {loading ? (
              <div className="user-panel">
                <div className="user-meta">
                  <span className="user-role">загрузка</span>
                  <strong className="user-name">Проверка сессии…</strong>
                </div>
              </div>
            ) : user ? (
              <div className="user-panel">
                <div className="user-meta">
                  <span className="user-role">{role}</span>
                  <strong className="user-name">{user.username}</strong>
                </div>
                <button onClick={handleLogout} className="logout-btn">
                  Выйти
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: '10px' }}>
                <Link to="/register" className="login-btn">
                  Регистрация
                </Link>
                <Link to="/login" className="login-btn">
                  Войти
                </Link>
              </div>
            )}
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>

        <footer className="footer">
          <p>© 2026 Airline Ticket System. Все права защищены.</p>
        </footer>
      </div>
    </div>
  );
};

export default Layout;