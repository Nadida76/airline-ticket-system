import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { fetchOperatorNotifications } from '../../api/client';
import './OperatorDashboard.css';

const TYPE_LABELS = {
  booking_expired: 'Истечение срока оплаты брони',
  payment_paid: 'Оплата подтверждена',
  payment_refunded: 'Возврат оплаты',
  payment_deleted: 'Удаление платежа',
  system: 'Системное уведомление',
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

const normalizeStatusLabel = (value) => {
  const normalized = String(value || '').toLowerCase();

  if (normalized === 'sent') return 'Отправлено';
  if (normalized === 'read') return 'Прочитано';
  if (normalized === 'pending') return 'Ожидает';
  if (normalized === 'failed') return 'Ошибка';

  return normalized || 'Отправлено';
};

const getNotificationTitle = (item) => {
  const typeValue = item.notification_type || item.type || 'system';
  const message = String(item.message_text || item.message || item.text || '').toLowerCase();

  if (typeValue !== 'system') {
    return TYPE_LABELS[typeValue] || typeValue;
  }

  if (message.includes('автоматически отменено') && message.includes('оплата не была выполнена')) {
    return 'Истечение срока оплаты брони';
  }

  if (message.includes('оплата') && message.includes('подтвержд')) {
    return 'Оплата подтверждена';
  }

  if (message.includes('возврат')) {
    return 'Возврат оплаты';
  }

  if (message.includes('удален') || message.includes('удалён')) {
    return 'Удаление платежа';
  }

  return 'Системное уведомление';
};

const getNotificationMessage = (item) => {
  const raw =
    item.message_text ||
    item.message ||
    item.text ||
    '—';

  return raw;
};

const getStatusClassName = (value) => {
  const normalized = String(value || '').toLowerCase();

  if (normalized === 'read') return 'notification-badge notification-badge--read';
  if (normalized === 'failed') return 'notification-badge notification-badge--failed';
  if (normalized === 'pending') return 'notification-badge notification-badge--pending';

  return 'notification-badge notification-badge--sent';
};

const OperatorNotificationsPage = () => {
  const [data, setData] = useState({
    recent_orders: [],
    recent_notifications: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = async () => {
    try {
      setLoading(true);
      setError('');

      const response = await fetchOperatorNotifications();

      setData({
        recent_orders: Array.isArray(response?.recent_orders)
          ? response.recent_orders
          : [],
        recent_notifications: Array.isArray(response?.recent_notifications)
          ? response.recent_notifications
          : [],
      });
    } catch (err) {
      setError(err.message || 'Не удалось загрузить уведомления оператора');
      setData({
        recent_orders: [],
        recent_notifications: [],
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  return (
    <div className="operator-dashboard-page">
      <section className="operator-hero">
        <div className="operator-hero__content">
          <span className="operator-badge">Operator Panel</span>
          <h1>Уведомления оператора</h1>
          <p>Последние заказы и системные сообщения из backend.</p>
        </div>
      </section>

      <div className="operator-dashboard">
        <div className="operator-header-card">
          <div>
            <h2>Операционные уведомления</h2>
            <p>Панель показывает последние события по заказам и системным уведомлениям.</p>
          </div>

          <div className="operator-actions">
            <Link to="/operator/orders" className="operator-primary-btn">
              К заказам
            </Link>
            <button
              type="button"
              onClick={loadData}
              className="operator-secondary-btn"
              disabled={loading}
            >
              {loading ? 'Обновление...' : 'Обновить'}
            </button>
          </div>
        </div>

        {error && <div className="message message--error">{error}</div>}

        <section className="operator-section-card">
          <div className="section-head">
            <div>
              <h3>Последние заказы</h3>
              <p>Срез по недавним заказам.</p>
            </div>
          </div>

          {loading ? (
            <div className="operator-empty">
              <div className="operator-empty__icon">⏳</div>
              <h4>Загрузка</h4>
              <p>Подождите, данные обновляются.</p>
            </div>
          ) : data.recent_orders.length === 0 ? (
            <div className="operator-empty">
              <div className="operator-empty__icon">🧾</div>
              <h4>Пока пусто</h4>
              <p>Нет новых заказов.</p>
            </div>
          ) : (
            <div className="operator-bookings-list">
              {data.recent_orders.map((item) => (
                <div
                  key={item.order_id || item.id || item.order_number}
                  className="operator-booking-item"
                >
                  <div>
                    <strong>
                      Заказ #{item.order_number || item.order_id || item.id || '—'}
                    </strong>
                    <p>Статус: {item.status || item.order_status || '—'}</p>
                    {item.created_at && (
                      <p>Создан: {formatDateTime(item.created_at)}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="operator-section-card">
          <div className="section-head">
            <div>
              <h3>Системные уведомления</h3>
              <p>Недавние сообщения и события.</p>
            </div>
          </div>

          {loading ? (
            <div className="operator-empty">
              <div className="operator-empty__icon">⏳</div>
              <h4>Загрузка</h4>
              <p>Подождите, данные обновляются.</p>
            </div>
          ) : data.recent_notifications.length === 0 ? (
            <div className="operator-empty">
              <div className="operator-empty__icon">🔔</div>
              <h4>Уведомлений нет</h4>
              <p>Новых системных сообщений пока нет.</p>
            </div>
          ) : (
            <div className="operator-notifications-list">
              {data.recent_notifications.map((item) => {
                const notificationDate =
                  item.sent_date_at ||
                  item.created_at ||
                  item.date_at ||
                  item.created_on ||
                  null;

                const notificationStatus =
                  item.delivery_status ||
                  item.status ||
                  item.state ||
                  'sent';

                return (
                  <article key={item.id} className="operator-notification-card">
                    <div className="operator-notification-card__top">
                      <div>
                        <h4>{getNotificationTitle(item)}</h4>
                        <span className="operator-notification-card__date">
                          {formatDateTime(notificationDate)}
                        </span>
                      </div>

                      <span className={getStatusClassName(notificationStatus)}>
                        {normalizeStatusLabel(notificationStatus)}
                      </span>
                    </div>

                    <div className="operator-notification-card__message">
                      {getNotificationMessage(item)}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default OperatorNotificationsPage;