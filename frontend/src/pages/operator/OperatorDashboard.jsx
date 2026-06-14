import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { getOperatorOrders, getOrderStats } from '../../api/operator';
import { useAuth } from '../../contexts/AuthContext';
import NotificationsWidget from '../../components/NotificationsWidget';
import './OperatorDashboard.css';

const STATUS_LABELS = {
  created: 'Создан',
  reserved: 'Ожидает оплаты',
  paid: 'Оплачен',
  ticketed: 'Билет оформлен',
  cancelled: 'Отменён',
  refunded: 'Возвращён',
};

const STATUS_CLASS = {
  created: 'booking-status-pill booking-status-pill--created',
  reserved: 'booking-status-pill booking-status-pill--reserved',
  paid: 'booking-status-pill booking-status-pill--paid',
  ticketed: 'booking-status-pill booking-status-pill--ticketed',
  cancelled: 'booking-status-pill booking-status-pill--cancelled',
  refunded: 'booking-status-pill booking-status-pill--refunded',
};

const formatDateTime = (value) => {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleString('ru-RU', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return value;
  }
};

const formatMoney = (value, currency = 'XOF') => {
  if (value === null || value === undefined || value === '') return '—';
  return `${Number(value)} ${currency}`;
};

const OperatorDashboard = () => {
  const [stats, setStats] = useState({
    total_orders: 0,
    pending_orders: 0,
    paid_orders: 0,
    ticketed_orders: 0,
    cancelled_orders: 0,
  });
  const [latestBookings, setLatestBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { user } = useAuth();

  useEffect(() => {
    const loadDashboard = async () => {
      try {
        setLoading(true);
        setError('');

        const [statsData, ordersData] = await Promise.all([
          getOrderStats(),
          getOperatorOrders({ limit: 5 }),
        ]);

        setStats({
          total_orders: Number(statsData?.total_orders || 0),
          pending_orders: Number(statsData?.pending_orders || 0),
          paid_orders: Number(statsData?.paid_orders || 0),
          ticketed_orders: Number(statsData?.ticketed_orders || 0),
          cancelled_orders: Number(statsData?.cancelled_orders || 0),
        });

        setLatestBookings(Array.isArray(ordersData) ? ordersData : []);
      } catch (err) {
        setError(err.message || 'Не удалось загрузить панель оператора');
      } finally {
        setLoading(false);
      }
    };

    loadDashboard();
  }, []);

  const greeting = useMemo(() => user?.username || 'оператор', [user]);

  const spotlightOrder = useMemo(() => {
    return latestBookings.length ? latestBookings[0] : null;
  }, [latestBookings]);

  const statCards = useMemo(
    () => [
      {
        label: 'Всего заказов',
        value: stats.total_orders,
        icon: '📋',
      },
      {
        label: 'Ожидают обработки',
        value: stats.pending_orders,
        icon: '🕒',
      },
      {
        label: 'Оплачены',
        value: stats.paid_orders,
        icon: '💳',
      },
      {
        label: 'Отменены',
        value: stats.cancelled_orders,
        icon: '❌',
      },
    ],
    [stats]
  );

  const getStatusLabel = (status) =>
    STATUS_LABELS[String(status || '').toLowerCase()] || status || '—';

  const getStatusClass = (status) =>
    STATUS_CLASS[String(status || '').toLowerCase()] || 'booking-status-pill';

  return (
    <div className="operator-dashboard-page">
      <section className="operator-hero operator-hero--enhanced">
        <div className="operator-hero__content operator-hero__content--enhanced">
          <div className="operator-hero__intro">
            <span className="operator-badge">Operator Panel</span>
            <h1>Панель оператора</h1>
            <p>
              Контроль заказов, оперативных событий и рабочих действий в одном
              более удобном интерфейсе.
            </p>

            <div className="operator-hero__actions">
              <Link to="/operator/orders" className="operator-primary-btn">
                Открыть заказы
              </Link>
              <Link to="/operator/notifications" className="operator-secondary-btn">
                Уведомления
              </Link>
              <Link to="/operator/flights-board" className="operator-secondary-btn">
                Панель ожидания
              </Link>
            </div>
          </div>

          <div className="operator-hero-card">
            <div className="operator-hero-card__icon">🎛️</div>
            <div className="operator-hero-card__meta">
              <h2>Здравствуйте, {greeting}</h2>
              <p>Рабочая зона оператора для контроля заказов и пассажирских операций.</p>
              <div className="operator-hero-card__chips">
                <div className="operator-chip">Заказов: {stats.total_orders}</div>
                <div className="operator-chip">К оплате: {stats.pending_orders}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="operator-dashboard">
        {error && <div className="message message--error">{error}</div>}

        <section className="operator-stats-grid operator-stats-grid--enhanced">
          {statCards.map((item) => (
            <article className="stat-card stat-card--enhanced" key={item.label}>
              <div className="stat-card__icon">{item.icon}</div>
              <div>
                <span>{item.label}</span>
                <strong>{loading ? '…' : item.value}</strong>
              </div>
            </article>
          ))}
        </section>

        <section className="operator-feature-grid">
          <div className="operator-section-card operator-section-card--spotlight">
            <div className="section-head">
              <div>
                <h3>Последний активный заказ</h3>
                <p>Быстрый обзор последнего заказа из рабочей выборки.</p>
              </div>
            </div>

            {loading ? (
              <div className="operator-empty">
                <div className="operator-empty__icon">⏳</div>
                <h4>Загрузка</h4>
                <p>Подождите, данные обновляются.</p>
              </div>
            ) : !spotlightOrder ? (
              <div className="operator-empty">
                <div className="operator-empty__icon">🧾</div>
                <h4>Заказов пока нет</h4>
                <p>Когда появятся новые бронирования, они будут показаны здесь.</p>
              </div>
            ) : (
              <div className="operator-spotlight-card">
                <div className="operator-spotlight-card__top">
                  <div>
                    <div className="operator-spotlight-card__number">
                      Заказ #{spotlightOrder.order_number || spotlightOrder.id || '—'}
                    </div>
                    <div className="operator-spotlight-card__route">
                      {spotlightOrder.flight?.departure_city || spotlightOrder.departure_city || '—'}{' '}
                      <span>→</span>{' '}
                      {spotlightOrder.flight?.arrival_city || spotlightOrder.arrival_city || '—'}
                    </div>
                  </div>

                  <div className={getStatusClass(spotlightOrder.order_status)}>
                    {getStatusLabel(spotlightOrder.order_status)}
                  </div>
                </div>

                <div className="operator-spotlight-card__grid">
                  <div className="operator-spotlight-card__cell">
                    <span>Рейс</span>
                    <strong>
                      {spotlightOrder.flight?.flight_number ||
                        spotlightOrder.flight_number ||
                        '—'}
                    </strong>
                  </div>

                  <div className="operator-spotlight-card__cell">
                    <span>Создан</span>
                    <strong>{formatDateTime(spotlightOrder.order_date_created_at || spotlightOrder.created_at)}</strong>
                  </div>

                  <div className="operator-spotlight-card__cell">
                    <span>Сумма</span>
                    <strong>
                      {formatMoney(
                        spotlightOrder.total_amount,
                        spotlightOrder.currency_code || 'XOF'
                      )}
                    </strong>
                  </div>

                  <div className="operator-spotlight-card__cell">
                    <span>Статус</span>
                    <strong>{getStatusLabel(spotlightOrder.order_status)}</strong>
                  </div>
                </div>

                <div className="operator-spotlight-card__actions">
                  <Link to="/operator/orders" className="operator-primary-btn">
                    Открыть заказы
                  </Link>
                  <Link to="/operator/notifications" className="operator-secondary-btn">
                    Открыть уведомления
                  </Link>
                </div>
              </div>
            )}
          </div>

          <NotificationsWidget
            title="Уведомления оператора"
            limit={6}
            targetPath="/operator/notifications"
            compact={true}
            showMarkAsRead={false}
            showViewAllButton={false}
          />
        </section>

        <section className="operator-section-card">
          <div className="section-head">
            <div>
              <h3>Быстрые разделы</h3>
              <p>Переходите к часто используемым действиям.</p>
            </div>
          </div>

          <div className="operator-shortcuts operator-shortcuts--enhanced">
            <Link to="/operator/orders" className="shortcut-card shortcut-card--enhanced">
              <div className="shortcut-card__icon">📋</div>
              <h4>Управление заказами</h4>
              <p>Просмотр заказов, фильтрация, изменение статусов и контроль пассажиров.</p>
            </Link>

            <Link to="/operator/notifications" className="shortcut-card shortcut-card--enhanced">
              <div className="shortcut-card__icon">🔔</div>
              <h4>Уведомления</h4>
              <p>Проверка важных событий, новых заказов и операционных оповещений.</p>
            </Link>

            <Link to="/operator/flights-board" className="shortcut-card shortcut-card--enhanced">
              <div className="shortcut-card__icon">🛫</div>
              <h4>Панель ожидания</h4>
              <p>Имитация табло с рейсами дня и оперативными статусами.</p>
            </Link>

            <Link to="/account" className="shortcut-card shortcut-card--enhanced">
              <div className="shortcut-card__icon">👤</div>
              <h4>Мой аккаунт</h4>
              <p>Просмотр учётной записи и рабочих параметров профиля.</p>
            </Link>
          </div>
        </section>

        <section className="operator-section-card">
          <div className="section-head">
            <div>
              <h3>Последние бронирования</h3>
              <p>Последние заказы из базы данных.</p>
            </div>

            <Link to="/operator/orders" className="section-link">
              Смотреть всё
            </Link>
          </div>

          {loading ? (
            <div className="operator-empty">
              <div className="operator-empty__icon">⏳</div>
              <h4>Загрузка заказов</h4>
              <p>Подождите, данные обновляются.</p>
            </div>
          ) : latestBookings.length === 0 ? (
            <div className="operator-empty">
              <div className="operator-empty__icon">🧾</div>
              <h4>Заказов пока нет</h4>
              <p>После оформления бронирований они появятся в этой панели.</p>
            </div>
          ) : (
            <div className="operator-bookings-list operator-bookings-list--enhanced">
              {latestBookings.map((booking) => (
                <div key={booking.id} className="operator-booking-item operator-booking-item--enhanced">
                  <div className="operator-booking-item__main">
                    <strong>Заказ #{booking.order_number || booking.id || '—'}</strong>
                    <p>
                      {booking.flight?.departure_city || booking.departure_city || '—'} →{' '}
                      {booking.flight?.arrival_city || booking.arrival_city || '—'}
                    </p>
                    <div className="operator-booking-item__meta">
                      <span>
                        Рейс:{' '}
                        {booking.flight?.flight_number || booking.flight_number || '—'}
                      </span>
                      <span>
                        {formatDateTime(booking.order_date_created_at || booking.created_at)}
                      </span>
                    </div>
                  </div>

                  <div className="operator-booking-item__side">
                    <div className={getStatusClass(booking.order_status)}>
                      {getStatusLabel(booking.order_status)}
                    </div>
                    <div className="operator-booking-item__price">
                      {formatMoney(booking.total_amount, booking.currency_code || 'XOF')}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default OperatorDashboard;