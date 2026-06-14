import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchOrders, getOrderDetail } from '../../api/client';
import { useAuth } from '../../contexts/AuthContext';
import NotificationsWidget from '../../components/NotificationsWidget';
import './PassengerDashboard.css';

const STATUS_LABELS = {
  created: 'Создан',
  reserved: 'Ожидается оплата',
  paid: 'Оплачен',
  ticketed: 'Билет оформлен',
  cancelled: 'Отменён',
  refunded: 'Возвращён',
};

const STATUS_CLASS = {
  created: 'status-pill status-pill--created',
  reserved: 'status-pill status-pill--reserved',
  paid: 'status-pill status-pill--paid',
  ticketed: 'status-pill status-pill--ticketed',
  cancelled: 'status-pill status-pill--cancelled',
  refunded: 'status-pill status-pill--refunded',
};

const PassengerDashboard = () => {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const { user } = useAuth();

  useEffect(() => {
    const loadBookings = async () => {
      try {
        setLoading(true);
        setError('');

        const orders = await fetchOrders();
        const details = await Promise.all(
          (Array.isArray(orders) ? orders : []).map((order) => getOrderDetail(order.id))
        );

        setBookings(Array.isArray(details) ? details : []);
      } catch (err) {
        setError(err.message || 'Не удалось загрузить панель пассажира');
      } finally {
        setLoading(false);
      }
    };

    loadBookings();
  }, []);

  const nowTs = Date.now();

  const sortedBookings = useMemo(() => {
    return [...bookings].sort((a, b) => {
      const first = a?.departure_datetime ? new Date(a.departure_datetime).getTime() : 0;
      const second = b?.departure_datetime ? new Date(b.departure_datetime).getTime() : 0;
      return first - second;
    });
  }, [bookings]);

  const upcomingBookings = useMemo(() => {
    return sortedBookings.filter(
      (booking) =>
        booking?.departure_datetime &&
        new Date(booking.departure_datetime).getTime() > nowTs
    );
  }, [sortedBookings, nowTs]);

  const historyBookings = useMemo(() => {
    return [...sortedBookings]
      .filter(
        (booking) =>
          booking?.departure_datetime &&
          new Date(booking.departure_datetime).getTime() <= nowTs
      )
      .reverse();
  }, [sortedBookings, nowTs]);

  const totalSpent = useMemo(() => {
    return bookings.reduce((sum, booking) => {
      const status = String(booking?.order_status || '').toLowerCase();
      if (status === 'cancelled') return sum;
      return sum + Number(booking.total_amount || 0);
    }, 0);
  }, [bookings]);

  const nextFlight = useMemo(() => {
    return upcomingBookings.length ? upcomingBookings[0] : null;
  }, [upcomingBookings]);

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

  const formatPrice = (value, currency = 'XOF') => {
    if (value === null || value === undefined || value === '') return '—';
    return `${Number(value).toLocaleString('ru-RU')} ${currency}`;
  };

  const greetingName = useMemo(() => user?.username || 'Пассажир', [user]);

  const getStatusLabel = (status) => {
    return STATUS_LABELS[String(status || '').toLowerCase()] || status || '—';
  };

  const getStatusClass = (status) => {
    return STATUS_CLASS[String(status || '').toLowerCase()] || 'status-pill';
  };

  return (
    <div className="passenger-page">
      <section className="passenger-hero passenger-hero--enhanced">
        <div className="passenger-hero__content">
          <div className="passenger-hero__intro">
            <span className="passenger-hero__badge">✈️ Passenger Area</span>
            <h1>Панель пассажира</h1>
            <p>
              Следите за ближайшими рейсами, проверяйте историю поездок,
              оплату и уведомления в одном аккуратном интерфейсе.
            </p>

            <div className="passenger-hero__actions">
              <Link to="/my-bookings" className="primary-btn">
                📋 Мои бронирования
              </Link>
              <Link to="/" className="secondary-btn">
                🔍 Найти рейс
              </Link>
              <Link to="/account" className="secondary-btn">
                👤 Аккаунт
              </Link>
            </div>
          </div>

          <div className="passenger-hero-card">
            <div className="passenger-hero-card__avatar">👤</div>
            <div className="passenger-hero-card__meta">
              <h2>{greetingName}</h2>
              <p>{user?.email || 'passenger@airlineapp.dev'}</p>
              <div className="profile-card__chips">
                <div className="chip">🎫 Роль: {user?.role || 'passenger'}</div>
                <div className="chip">📌 Бронирований: {bookings.length}</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <main className="passenger-container">
        {error && <div className="message message--error">{error}</div>}

        <section className="stats-grid stats-grid--enhanced">
          <article className="stat-card stat-card--enhanced">
            <div className="stat-card__icon">🛫</div>
            <div>
              <span>Предстоящие рейсы</span>
              <strong>{loading ? '…' : upcomingBookings.length}</strong>
            </div>
          </article>

          <article className="stat-card stat-card--enhanced">
            <div className="stat-card__icon">🧳</div>
            <div>
              <span>Завершённые поездки</span>
              <strong>{loading ? '…' : historyBookings.length}</strong>
            </div>
          </article>

          <article className="stat-card stat-card--enhanced">
            <div className="stat-card__icon">💳</div>
            <div>
              <span>Общая сумма</span>
              <strong>{loading ? '…' : formatPrice(totalSpent)}</strong>
            </div>
          </article>
        </section>

        <section className="dashboard-feature-grid">
          <div className="dashboard-card dashboard-card--spotlight">
            <div className="section-header">
              <div>
                <h3>✈️ Ближайший рейс</h3>
                <p>Самое важное бронирование на ближайшее время.</p>
              </div>
            </div>

            {loading ? (
              <div className="empty-state">
                <div className="empty-state__icon">⏳</div>
                <h4>Загрузка</h4>
                <p>Подождите, данные обновляются.</p>
              </div>
            ) : !nextFlight ? (
              <div className="empty-state">
                <div className="empty-state__icon">✈️</div>
                <h4>Нет ближайшего рейса</h4>
                <p>Когда появится активное бронирование, оно будет показано здесь.</p>
              </div>
            ) : (
              <div className="next-flight-card">
                <div className="next-flight-card__top">
                  <div>
                    <div className="next-flight-card__route">
                      {nextFlight.departure_city || '—'} 
                      <span className="route-arrow">→</span> 
                      {nextFlight.arrival_city || '—'}
                    </div>
                    <div className="next-flight-card__sub">
                      Рейс: {nextFlight.flight_number || '—'}
                    </div>
                  </div>

                  <div className={getStatusClass(nextFlight.order_status)}>
                    {getStatusLabel(nextFlight.order_status)}
                  </div>
                </div>

                <div className="next-flight-card__grid">
                  <div className="next-flight-card__cell">
                    <span>🕐 Вылет</span>
                    <strong>{formatDateTime(nextFlight.departure_datetime)}</strong>
                  </div>
                  <div className="next-flight-card__cell">
                    <span>🕒 Прилёт</span>
                    <strong>{formatDateTime(nextFlight.arrival_datetime)}</strong>
                  </div>
                  <div className="next-flight-card__cell">
                    <span>💰 Сумма</span>
                    <strong>
                      {formatPrice(nextFlight.total_amount, nextFlight.currency_code || 'XOF')}
                    </strong>
                  </div>
                  <div className="next-flight-card__cell">
                    <span>📋 Заказ</span>
                    <strong>#{nextFlight.order_number || nextFlight.id || '—'}</strong>
                  </div>
                </div>

                <div className="next-flight-card__actions">
                  <Link to={`/orders/${nextFlight.id}/detail`} className="primary-btn">
                    Открыть детали
                  </Link>
                  <Link to="/my-bookings" className="secondary-btn">
                    Все бронирования
                  </Link>
                </div>
              </div>
            )}
          </div>

          <NotificationsWidget
            title="Мои уведомления"
            limit={4}
            targetPath="/notifications"
            compact={true}
            showMarkAsRead={false}
            showViewAllButton={true}
          />
        </section>

        <section className="dashboard-grid">
          <div className="dashboard-card">
            <div className="section-header">
              <div>
                <h3>📅 Предстоящие рейсы</h3>
                <p>Ближайшие бронирования, сохранённые в системе.</p>
              </div>
              <Link to="/my-bookings" className="section-link">
                Смотреть всё →
              </Link>
            </div>

            {loading ? (
              <div className="empty-state">
                <div className="empty-state__icon">⏳</div>
                <h4>Загрузка</h4>
                <p>Подождите, данные обновляются.</p>
              </div>
            ) : upcomingBookings.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state__icon">✈️</div>
                <h4>Нет предстоящих рейсов</h4>
                <p>После оформления заказа активные перелёты появятся здесь.</p>
              </div>
            ) : (
              <div className="booking-list booking-list--enhanced">
                {upcomingBookings.slice(0, 5).map((booking) => (
                  <div className="booking-item booking-item--enhanced" key={booking.id}>
                    <div className="booking-item__top">
                      <div>
                        <strong>
                          {booking.departure_city || '—'} → {booking.arrival_city || '—'}
                        </strong>
                        <div className="booking-item__code">
                          🛩️ Рейс {booking.flight_number || '—'}
                        </div>
                      </div>

                      <div className={getStatusClass(booking.order_status)}>
                        {getStatusLabel(booking.order_status)}
                      </div>
                    </div>

                    <div className="booking-item__meta">
                      <span>📅 {formatDateTime(booking.departure_datetime)}</span>
                      <span>💰 {formatPrice(booking.total_amount, booking.currency_code || 'XOF')}</span>
                    </div>

                    <div className="booking-item__actions">
                      <Link to={`/orders/${booking.id}/detail`} className="mini-link-btn">
                        Детали →
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="dashboard-card">
            <div className="section-header">
              <div>
                <h3>📜 История поездок</h3>
                <p>Последние завершённые или прошлые перелёты.</p>
              </div>
              <Link to="/my-bookings" className="section-link">
                Смотреть всё →
              </Link>
            </div>

            {loading ? (
              <div className="empty-state">
                <div className="empty-state__icon">⏳</div>
                <h4>Загрузка</h4>
                <p>Подождите, данные обновляются.</p>
              </div>
            ) : historyBookings.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state__icon">🧾</div>
                <h4>История пока пуста</h4>
                <p>Завершённые поездки будут отображаться здесь.</p>
              </div>
            ) : (
              <div className="booking-list booking-list--enhanced">
                {historyBookings.slice(0, 5).map((booking) => (
                  <div className="booking-item booking-item--past booking-item--enhanced" key={booking.id}>
                    <div className="booking-item__top">
                      <div>
                        <strong>
                          {booking.departure_city || '—'} → {booking.arrival_city || '—'}
                        </strong>
                        <div className="booking-item__code">
                          🛩️ Рейс {booking.flight_number || '—'}
                        </div>
                      </div>

                      <div className="price-pill">
                        💰 {formatPrice(booking.total_amount, booking.currency_code || 'XOF')}
                      </div>
                    </div>

                    <div className="booking-item__meta">
                      <span>📅 {formatDateTime(booking.departure_datetime)}</span>
                      <span>{getStatusLabel(booking.order_status)}</span>
                    </div>

                    <div className="booking-item__actions">
                      <Link to={`/orders/${booking.id}/detail`} className="mini-link-btn">
                        Детали →
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};

export default PassengerDashboard;