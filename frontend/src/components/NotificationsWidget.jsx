import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchNotifications, markNotificationAsRead } from '../api/client';
import './NotificationsWidget.css';

const TYPE_LABELS = {
  booking_expired: 'Бронь истекла',
  payment_paid: 'Оплата подтверждена',
  payment_refunded: 'Возврат выполнен',
  payment_deleted: 'Платёж удалён',
  system: 'Системное',
};

const formatDateTime = (value) => {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleString('ru-RU', {
      dateStyle: 'short',
      timeStyle: 'short',
    });
  } catch {
    return value;
  }
};

const isReadNotification = (item) => {
  if (item?.read_date_at) return true;
  return String(item?.delivery_status || '').toLowerCase() === 'read';
};

const NotificationsWidget = ({
  title = 'Последние уведомления',
  limit = 5,
  targetPath = '/notifications',
  compact = false,
  showMarkAsRead = true,
  showViewAllButton = true,
}) => {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);

  useEffect(() => {
    const loadNotifications = async () => {
      try {
        setLoading(true);
        const data = await fetchNotifications();
        setItems(Array.isArray(data) ? data.slice(0, limit) : []);
      } catch {
        setItems([]);
      } finally {
        setLoading(false);
      }
    };

    loadNotifications();
  }, [limit]);

  const unreadCount = useMemo(() => {
    return items.filter((item) => !isReadNotification(item)).length;
  }, [items]);

  const handleMarkAsRead = async (notificationId, event) => {
    event?.stopPropagation();

    try {
      setProcessingId(notificationId);
      const updated = await markNotificationAsRead(notificationId);

      setItems((prev) =>
        prev.map((item) =>
          item.id === notificationId ? { ...item, ...updated } : item
        )
      );
    } catch {
      // ignore in widget
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <section className={`notifications-widget ${compact ? 'notifications-widget--compact' : ''}`}>
      <div className="notifications-widget__header">
        <div>
          <h3>{title}</h3>
          <p>
            Непрочитанных: <strong>{unreadCount}</strong>
          </p>
        </div>

        {showViewAllButton && (
          <button
            type="button"
            className="notifications-widget__all-btn"
            onClick={() => navigate(targetPath)}
          >
            Все уведомления
          </button>
        )}
      </div>

      {loading ? (
        <div className="notifications-widget__empty">
          Загрузка уведомлений...
        </div>
      ) : items.length === 0 ? (
        <div className="notifications-widget__empty">
          Новых уведомлений нет.
        </div>
      ) : (
        <div className="notifications-widget__list">
          {items.map((item) => {
            const isRead = isReadNotification(item);
            const typeLabel =
              TYPE_LABELS[item.notification_type] ||
              item.notification_type ||
              'Уведомление';

            return (
              <article
                key={item.id}
                className={`notifications-widget__item ${
                  isRead
                    ? 'notifications-widget__item--read'
                    : 'notifications-widget__item--unread'
                } ${compact ? 'notifications-widget__item--compact' : ''}`}
                onClick={() => navigate(targetPath)}
              >
                <div className="notifications-widget__item-top">
                  <strong>{typeLabel}</strong>
                  <span>{formatDateTime(item.sent_date_at)}</span>
                </div>

                <p>{item.message_text || '—'}</p>

                {!compact && showMarkAsRead && !isRead && (
                  <div className="notifications-widget__item-actions">
                    <button
                      type="button"
                      disabled={processingId === item.id}
                      onClick={(event) => handleMarkAsRead(item.id, event)}
                    >
                      {processingId === item.id ? '...' : 'Прочитать'}
                    </button>
                  </div>
                )}

                {compact && !isRead && (
                  <div className="notifications-widget__compact-badge">
                    Новое
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};

export default NotificationsWidget;