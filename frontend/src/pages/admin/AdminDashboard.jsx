import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchAdminDashboardStats } from '../../api/client';
import NotificationsWidget from '../../components/NotificationsWidget';
import './AdminDashboard.css';
import './Management.css';

const menu = [
  { key: 'users', to: '/admin/users', title: 'Пользователи', icon: '👥', desc: 'Управление учетными записями и ролями' },
  { key: 'flights', to: '/admin/flights', title: 'Рейсы', icon: '🛫', desc: 'Расписание и доступные рейсы' },
  { key: 'orders', to: '/admin/orders', title: 'Заказы', icon: '📋', desc: 'Бронирования и статусы заказов' },
  { key: 'payments', to: '/admin/payments', title: 'Платежи', icon: '💳', desc: 'Проведенные и ожидающие платежи' },
  { key: 'tickets', to: '/admin/tickets', title: 'Билеты', icon: '🎫', desc: 'Оформленные авиабилеты' },
  { key: 'routes', to: '/admin/routes', title: 'Маршруты', icon: '🗺️', desc: 'Маршруты между аэропортами' },
  { key: 'fares', to: '/admin/fares', title: 'Тарифы', icon: '💰', desc: 'Тарифы и условия перевозки' },
  { key: 'airlines', to: '/admin/airlines', title: 'Авиакомпании', icon: '✈️', desc: 'Список авиакомпаний' },
  { key: 'airports', to: '/admin/airports', title: 'Аэропорты', icon: '🏢', desc: 'Справочник аэропортов' },
  { key: 'service_classes', to: '/admin/service-classes', title: 'Классы обслуживания', icon: '💺', desc: 'Эконом, бизнес и другие классы' },
  { key: 'notifications', to: '/admin/notifications', title: 'Уведомления', icon: '🔔', desc: 'Системные и пользовательские уведомления' },
];

const AdminDashboard = () => {
  const [stats, setStats] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadStats = async () => {
      try {
        setLoading(true);
        setError('');
        const data = await fetchAdminDashboardStats();
        setStats(data || {});
      } catch (err) {
        setError(err.message || 'Не удалось загрузить статистику администратора');
        setStats({});
      } finally {
        setLoading(false);
      }
    };

    loadStats();
  }, []);

  const topStats = useMemo(
    () => [
      { label: 'Пользователи', value: stats.users ?? 0, icon: '👥' },
      { label: 'Рейсы', value: stats.flights ?? 0, icon: '🛫' },
      { label: 'Заказы', value: stats.orders ?? 0, icon: '📋' },
      { label: 'Билеты', value: stats.tickets ?? 0, icon: '🎫' },
    ],
    [stats]
  );

  const spotlightCards = useMemo(
    () => [
      {
        title: 'Платежи',
        value: stats.payments ?? 0,
        subtitle: 'Контроль проведённых и ожидающих платежей',
        to: '/admin/payments',
      },
      {
        title: 'Уведомления',
        value: stats.notifications ?? 0,
        subtitle: 'Системные и пользовательские уведомления',
        to: '/admin/notifications',
      },
    ],
    [stats]
  );

  return (
    <div className="admin-dashboard">
      <section className="admin-hero admin-hero--enhanced">
        <div className="admin-hero__content admin-hero__content--enhanced">
          <div className="admin-hero__intro">
            <span className="admin-hero__badge">Admin Panel</span>
            <h1>Панель администратора</h1>
            <p>
              Централизованное управление справочниками, заказами, платежами,
              уведомлениями и перевозками в одном интерфейсе.
            </p>

            <div className="admin-hero__actions">
              <Link to="/admin/orders" className="admin-primary-btn">
                Открыть заказы
              </Link>
              <Link to="/admin/users" className="admin-secondary-btn">
                Пользователи
              </Link>
              <Link to="/admin/notifications" className="admin-secondary-btn">
                Уведомления
              </Link>
            </div>
          </div>

          <div className="admin-hero-card">
            <div className="admin-hero-card__icon">🛡️</div>
            <div className="admin-hero-card__meta">
              <h2>Центр управления</h2>
              <p>Общий обзор ключевых сущностей системы и быстрый переход к важным разделам.</p>
              <div className="admin-hero-card__chips">
                <span className="admin-chip">Заказов: {stats.orders ?? 0}</span>
                <span className="admin-chip">Уведомлений: {stats.notifications ?? 0}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <main className="admin-dashboard-container">
        {error && (
          <div className="message message--error" style={{ marginBottom: '16px' }}>
            {error}
          </div>
        )}

        <section className="admin-stats-grid admin-stats-grid--enhanced">
          {topStats.map((item) => (
            <div className="admin-stat-card admin-stat-card--enhanced" key={item.label}>
              <div className="admin-stat-card__icon">{item.icon}</div>
              <div>
                <div className="admin-stat-value">{loading ? '…' : item.value}</div>
                <div className="admin-stat-label">{item.label}</div>
              </div>
            </div>
          ))}
        </section>

        <section className="admin-feature-grid">
          <div className="admin-feature-card">
            <div className="admin-feature-card__header">
              <div>
                <h3>Ключевые показатели</h3>
                <p>Самые важные сущности, требующие внимания администратора.</p>
              </div>
            </div>

            <div className="admin-spotlight-grid">
              {spotlightCards.map((item) => (
                <Link key={item.to} to={item.to} className="admin-spotlight-card">
                  <div className="admin-spotlight-card__top">
                    <h4>{item.title}</h4>
                    <span>{loading ? '…' : item.value}</span>
                  </div>
                  <p>{item.subtitle}</p>
                </Link>
              ))}
            </div>
          </div>

          <NotificationsWidget
            title="Системные уведомления"
            limit={6}
            targetPath="/admin/notifications"
            compact={true}
            showMarkAsRead={false}
            showViewAllButton={false}
          />
        </section>

        <section className="admin-dashboard-grid admin-dashboard-grid--enhanced">
          {menu.map((item) => (
            <Link key={item.to} to={item.to} className="admin-dashboard-card admin-dashboard-card--enhanced">
              <div className="admin-dashboard-card__icon-wrap">
                <div className="admin-dashboard-card__icon">{item.icon}</div>
              </div>
              <h3>{item.title}</h3>
              <p>{item.desc}</p>
              <div className="admin-dashboard-card__meta">
                {loading ? 'Загрузка…' : `Записей: ${stats[item.key] ?? 0}`}
              </div>
            </Link>
          ))}
        </section>
      </main>
    </div>
  );
};

export default AdminDashboard;