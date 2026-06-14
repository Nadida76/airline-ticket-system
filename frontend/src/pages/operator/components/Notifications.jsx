import { useMemo, useState } from 'react';
import './Notifications.css';

const TYPE_LABELS = {
  booking_expired: 'Истечение брони',
  payment_paid: 'Оплата подтверждена',
  payment_refunded: 'Возврат',
  payment_deleted: 'Удаление платежа',
  system: 'Системное уведомление',
};

const STATUS_LABELS = {
  sent: 'Отправлено',
  read: 'Прочитано',
  pending: 'Ожидает',
  failed: 'Ошибка',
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

const Notifications = ({ notifications, onRefresh }) => {
  const [activeTab, setActiveTab] = useState('notifications');

  const recentOrders = useMemo(() => {
    return Array.isArray(notifications?.recent_orders)
      ? notifications.recent_orders
      : [];
  }, [notifications]);

  const recentNotifications = useMemo(() => {
    return Array.isArray(notifications?.recent_notifications)
      ? notifications.recent_notifications
      : [];
  }, [notifications]);

  const notificationCount = recentNotifications.length;
  const ordersCount = recentOrders.length;

  const renderNotifications = () => {
    if (!recentNotifications.length) {
      return (
        <div className="op-notify-empty">
          <div className="op-notify-empty__icon">🔔</div>
          <strong>Новых уведомлений нет</strong>
          <p>Когда в системе появятся новые события, они будут показаны здесь.</p>
        </div>
      );
    }

    return (
      <div className="op-notify-list">
        {recentNotifications.slice(0, 5).map((item) => {
          const typeValue =
            item?.notification_type || item?.type || 'system';
          const typeLabel = TYPE_LABELS[typeValue] || typeValue;
          const statusValue =
            item?.delivery_status || item?.status || 'sent';
          const statusLabel = STATUS_LABELS[statusValue] || statusValue;

          return (
            <div key={item.id} className="op-notify-card">
              <div className="op-notify-card__top">
                <div>
                  <strong>{typeLabel}</strong>
                  <span>{formatDateTime(item?.sent_date_at || item?.created_at)}</span>
                </div>

                <div
                  className={`op-notify-badge ${
                    statusValue === 'failed'
                      ? 'op-notify-badge--failed'
                      : statusValue === 'pending'
                      ? 'op-notify-badge--pending'
                      : statusValue === 'read'
                      ? 'op-notify-badge--read'
                      : 'op-notify-badge--sent'
                  }`}
                >
                  {statusLabel}
                </div>
              </div>

              <p>{item?.message_text || item?.message || item?.text || '—'}</p>
            </div>
          );
        })}
      </div>
    );
  };

  const renderOrders = () => {
    if (!recentOrders.length) {
      return (
        <div className="op-notify-empty">
          <div className="op-notify-empty__icon">🧾</div>
          <strong>Последних заказов нет</strong>
          <p>Список заказов появится здесь после загрузки данных backend.</p>
        </div>
      );
    }

    return (
      <div className="op-notify-list">
        {recentOrders.slice(0, 5).map((item) => {
          const statusValue = item?.status || item?.order_status || 'created';

          return (
            <div
              key={item.order_id || item.id || item.order_number}
              className="op-notify-card"
            >
              <div className="op-notify-card__top">
                <div>
                  <strong>
                    Заказ #{item.order_number || item.order_id || item.id || '—'}
                  </strong>
                  <span>{formatDateTime(item?.created_at || item?.order_date_created_at)}</span>
                </div>

                <div className="op-order-status">
                  {statusValue}
                </div>
              </div>

              <p>
                {item?.flight?.departure_city || item?.departure_city || '—'} →{' '}
                {item?.flight?.arrival_city || item?.arrival_city || '—'}
              </p>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <section className="op-notify-panel">
      <div className="op-notify-panel__header">
        <div>
          <span className="op-notify-panel__badge">Operator Feed</span>
          <h3>Операционные события</h3>
          <p>Краткая сводка по уведомлениям и последним заказам.</p>
        </div>

        <button
          type="button"
          className="op-notify-refresh"
          onClick={onRefresh}
        >
          Обновить
        </button>
      </div>

      <div className="op-notify-tabs">
        <button
          type="button"
          className={`op-notify-tab ${activeTab === 'notifications' ? 'op-notify-tab--active' : ''}`}
          onClick={() => setActiveTab('notifications')}
        >
          Уведомления
          <span>{notificationCount}</span>
        </button>

        <button
          type="button"
          className={`op-notify-tab ${activeTab === 'orders' ? 'op-notify-tab--active' : ''}`}
          onClick={() => setActiveTab('orders')}
        >
          Заказы
          <span>{ordersCount}</span>
        </button>
      </div>

      <div className="op-notify-panel__body">
        {activeTab === 'notifications' ? renderNotifications() : renderOrders()}
      </div>
    </section>
  );
};

export default Notifications;