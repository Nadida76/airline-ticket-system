import { useEffect, useMemo, useState } from 'react';
import {
  deleteMyNotification,
  fetchMyNotifications,
  markMyNotificationAsRead,
} from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import './NotificationsPage.css';

const TYPE_META = {
  booking_expired: {
    label: 'Бронь истекла',
    icon: '⏰',
    tone: 'warning',
  },
  payment_paid: {
    label: 'Оплата подтверждена',
    icon: '✓',
    tone: 'success',
  },
  payment_refunded: {
    label: 'Возврат выполнен',
    icon: '↩',
    tone: 'info',
  },
  payment_deleted: {
    label: 'Платёж удалён',
    icon: '!',
    tone: 'danger',
  },
  order_created: {
    label: 'Заказ создан',
    icon: '✈',
    tone: 'info',
  },
  ticket_issued: {
    label: 'Билет оформлен',
    icon: '🎫',
    tone: 'success',
  },
  system: {
    label: 'Системное',
    icon: '🔔',
    tone: 'neutral',
  },
};

const FILTER_TABS = [
  { value: 'all', label: 'Все' },
  { value: 'unread', label: 'Новые' },
  { value: 'read', label: 'Прочитанные' },
];

const getTypeMeta = (type) =>
  TYPE_META[type] || {
    label: type || 'Уведомление',
    icon: '🔔',
    tone: 'neutral',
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

const formatRelativeDate = (value) => {
  if (!value) return '';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';

  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMinutes < 1) return 'только что';
  if (diffMinutes < 60) return `${diffMinutes} мин назад`;
  if (diffHours < 24) return `${diffHours} ч назад`;
  if (diffDays < 7) return `${diffDays} дн назад`;

  return formatDateTime(value);
};

const isReadNotification = (item) => {
  if (item?.read_date_at) return true;
  return String(item?.delivery_status || '').toLowerCase() === 'read';
};

const getNotificationDate = (item) =>
  item?.sent_date_at || item?.created_at || item?.notification_date_created_at;

const isOwnNotification = (item, userId) => {
  if (!userId) return false;

  /*
    Если backend уже отдаёт только уведомления текущего пользователя,
    поля user_id может не быть. В таком случае не скрываем запись.
  */
  if (item?.user_id === undefined || item?.user_id === null) return true;

  return Number(item.user_id) === Number(userId);
};

const NotificationsPage = ({
  title = 'Уведомления',
  subtitle = 'Ваши личные уведомления по бронированиям, оплатам, билетам и системным событиям.',
  showDelete = true,
}) => {
  const { user } = useAuth();

  const [items, setItems] = useState([]);
  const [searchInput, setSearchInput] = useState('');
  const [activeTab, setActiveTab] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');

  const [loading, setLoading] = useState(true);
  const [processingId, setProcessingId] = useState(null);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const clearMessages = () => {
    setError('');
    setSuccess('');
  };

  const loadNotifications = async () => {
    if (!user?.id) {
      setItems([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError('');

      /*
        Важно: fetchNotifications должен обращаться к backend endpoint,
        который возвращает только уведомления текущего пользователя.
        Например: GET /notifications/my
      */
      const data = await fetchMyNotifications();
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setItems([]);
      setError(err.message || 'Не удалось загрузить уведомления');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const ownItems = useMemo(() => {
    return items.filter((item) => isOwnNotification(item, user?.id));
  }, [items, user?.id]);

  const sortedItems = useMemo(() => {
    return [...ownItems].sort((a, b) => {
      const aRead = isReadNotification(a);
      const bRead = isReadNotification(b);

      if (aRead !== bRead) {
        return aRead ? 1 : -1;
      }

      const aDate = new Date(getNotificationDate(a) || 0).getTime();
      const bDate = new Date(getNotificationDate(b) || 0).getTime();

      return bDate - aDate;
    });
  }, [ownItems]);

  const unreadCount = useMemo(
    () => ownItems.filter((item) => !isReadNotification(item)).length,
    [ownItems]
  );

  const readCount = useMemo(
    () => ownItems.filter((item) => isReadNotification(item)).length,
    [ownItems]
  );

  const paymentCount = useMemo(
    () =>
      ownItems.filter((item) =>
        String(item.notification_type || '').startsWith('payment_')
      ).length,
    [ownItems]
  );

  const typeOptions = useMemo(() => {
    const types = new Set();

    ownItems.forEach((item) => {
      if (item.notification_type) {
        types.add(item.notification_type);
      }
    });

    return Array.from(types);
  }, [ownItems]);

  const filteredItems = useMemo(() => {
    const q = searchInput.trim().toLowerCase();

    return sortedItems.filter((item) => {
      const isRead = isReadNotification(item);
      const typeMeta = getTypeMeta(item.notification_type);

      if (activeTab === 'unread' && isRead) return false;
      if (activeTab === 'read' && !isRead) return false;

      if (typeFilter !== 'all' && item.notification_type !== typeFilter) {
        return false;
      }

      if (!q) return true;

      return [
        item.notification_type,
        item.message_text,
        item.title,
        item.order_number,
        item.ticket_number,
        typeMeta.label,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [sortedItems, searchInput, activeTab, typeFilter]);

  const handleMarkAsRead = async (item) => {
    if (!isOwnNotification(item, user?.id)) {
      setError('Это уведомление недоступно текущему пользователю');
      return;
    }

    try {
      setProcessingId(item.id);
      clearMessages();

      const updated = await markMyNotificationAsRead(item.id);

      setItems((prev) =>
        prev.map((notification) =>
          notification.id === item.id
            ? {
                ...notification,
                ...updated,
                delivery_status: updated?.delivery_status || 'read',
                read_date_at: updated?.read_date_at || new Date().toISOString(),
              }
            : notification
        )
      );

      setSuccess('Уведомление отмечено как прочитанное');
    } catch (err) {
      setError(err.message || 'Не удалось отметить уведомление как прочитанное');
    } finally {
      setProcessingId(null);
    }
  };

  const handleMarkAllAsRead = async () => {
    const unreadItems = ownItems.filter((item) => !isReadNotification(item));

    if (!unreadItems.length) {
      setSuccess('Новых уведомлений нет');
      return;
    }

    try {
      setProcessingId('all');
      clearMessages();

      const results = await Promise.allSettled(
        unreadItems.map((item) => markNotificationAsRead(item.id))
      );

      const successIds = unreadItems
        .filter((_, index) => results[index].status === 'fulfilled')
        .map((item) => item.id);

      setItems((prev) =>
        prev.map((item) =>
          successIds.includes(item.id)
            ? {
                ...item,
                delivery_status: 'read',
                read_date_at: item.read_date_at || new Date().toISOString(),
              }
            : item
        )
      );

      const failedCount = results.filter((item) => item.status === 'rejected').length;

      if (failedCount > 0) {
        setError(`Часть уведомлений не удалось обновить: ${failedCount}`);
      } else {
        setSuccess('Все уведомления отмечены как прочитанные');
      }
    } catch (err) {
      setError(err.message || 'Не удалось отметить все уведомления');
    } finally {
      setProcessingId(null);
    }
  };

  const handleDelete = async (item) => {
    if (!isOwnNotification(item, user?.id)) {
      setError('Это уведомление недоступно текущему пользователю');
      return;
    }

    const confirmed = window.confirm('Удалить это уведомление?');
    if (!confirmed) return;

    try {
      setProcessingId(item.id);
      clearMessages();

      await deleteMyNotification(item.id);

      setItems((prev) =>
        prev.filter((notification) => notification.id !== item.id)
      );

      setSuccess('Уведомление удалено');
    } catch (err) {
      setError(err.message || 'Не удалось удалить уведомление');
    } finally {
      setProcessingId(null);
    }
  };

  if (!user?.id) {
    return (
      <div className="notifications-page">
        <main className="notifications-auth-state">
          <div className="notifications-auth-card">
            <div className="notifications-auth-card__icon">🔒</div>
            <h1>Войдите в систему</h1>
            <p>
              Уведомления доступны только авторизованному пользователю. После входа
              здесь будут отображаться только ваши личные сообщения.
            </p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="notifications-page">
      <section className="notifications-hero">
        <div className="notifications-hero__content">
          <div>
            <span className="notifications-hero__badge">
              Airline Ticket System
            </span>
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>

          <div className="notifications-user-card">
            <span>Текущий пользователь</span>
            <strong>{user.username || user.email || `ID ${user.id}`}</strong>
            <small>Показываются только ваши уведомления</small>
          </div>
        </div>
      </section>

      <main className="notifications-container">
        <section className="notifications-dashboard">
          <article className="notifications-stat-card">
            <span>Всего</span>
            <strong>{ownItems.length}</strong>
            <p>личных уведомлений</p>
          </article>

          <article className="notifications-stat-card notifications-stat-card--accent">
            <span>Новые</span>
            <strong>{unreadCount}</strong>
            <p>требуют внимания</p>
          </article>

          <article className="notifications-stat-card">
            <span>Прочитанные</span>
            <strong>{readCount}</strong>
            <p>уже обработаны</p>
          </article>

          <article className="notifications-stat-card">
            <span>Платежи</span>
            <strong>{paymentCount}</strong>
            <p>связаны с оплатой</p>
          </article>
        </section>

        <section className="notifications-control-card">
          <div className="notifications-tabs">
            {FILTER_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                className={`notifications-tab ${
                  activeTab === tab.value ? 'is-active' : ''
                }`}
                onClick={() => setActiveTab(tab.value)}
              >
                {tab.label}
                {tab.value === 'unread' && unreadCount > 0 && (
                  <span>{unreadCount}</span>
                )}
              </button>
            ))}
          </div>

          <div className="notifications-toolbar">
            <div className="notifications-search">
              <span>⌕</span>
              <input
                type="text"
                placeholder="Поиск по тексту, типу, заказу или билету"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
              />
            </div>

            <select
              className="notifications-type-filter"
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
            >
              <option value="all">Все типы</option>
              {typeOptions.map((type) => (
                <option key={type} value={type}>
                  {getTypeMeta(type).label}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="notifications-secondary-btn"
              onClick={loadNotifications}
              disabled={loading || processingId === 'all'}
            >
              {loading ? 'Обновление...' : 'Обновить'}
            </button>

            <button
              type="button"
              className="notifications-primary-btn"
              onClick={handleMarkAllAsRead}
              disabled={!unreadCount || loading || processingId === 'all'}
            >
              {processingId === 'all'
                ? 'Сохранение...'
                : 'Прочитать все'}
            </button>
          </div>

          {(error || success) && (
            <div className="notifications-messages">
              {error && (
                <div className="notifications-message notifications-message--error">
                  {error}
                </div>
              )}

              {success && (
                <div className="notifications-message notifications-message--success">
                  {success}
                </div>
              )}
            </div>
          )}
        </section>

        <section className="notifications-list-card">
          {loading ? (
            <div className="notifications-skeleton-list">
              {[1, 2, 3].map((item) => (
                <div className="notifications-skeleton" key={item} />
              ))}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="notifications-empty">
              <div className="notifications-empty__icon">🔔</div>
              <h3>Уведомления не найдены</h3>
              <p>
                Список пуст или ни одно уведомление не подходит под текущий
                фильтр.
              </p>
            </div>
          ) : (
            <div className="notifications-list">
              {filteredItems.map((item) => {
                const isRead = isReadNotification(item);
                const typeMeta = getTypeMeta(item.notification_type);
                const notificationDate = getNotificationDate(item);

                return (
                  <article
                    key={item.id}
                    className={`notification-card notification-card--${typeMeta.tone} ${
                      isRead
                        ? 'notification-card--read'
                        : 'notification-card--unread'
                    }`}
                  >
                    <div className="notification-card__icon-wrap">
                      <div className="notification-card__icon">
                        {typeMeta.icon}
                      </div>
                    </div>

                    <div className="notification-card__body">
                      <div className="notification-card__top">
                        <div>
                          <div className="notification-card__type">
                            {typeMeta.label}
                          </div>

                          <div className="notification-card__date">
                            {formatRelativeDate(notificationDate)}
                            {notificationDate && (
                              <span>
                                {' '}
                                • {formatDateTime(notificationDate)}
                              </span>
                            )}
                          </div>
                        </div>

                        <span
                          className={`notification-status ${
                            isRead
                              ? 'notification-status--read'
                              : 'notification-status--unread'
                          }`}
                        >
                          {isRead ? 'Прочитано' : 'Новое'}
                        </span>
                      </div>

                      <div className="notification-card__message">
                        {item.message_text || '—'}
                      </div>

                      <div className="notification-card__meta">
                        {item.order_number && (
                          <span>Заказ: {item.order_number}</span>
                        )}

                        {item.ticket_number && (
                          <span>Билет: {item.ticket_number}</span>
                        )}

                        <span>ID: {item.id}</span>

                        <span>
                          Доставка: {item.delivery_status || '—'}
                        </span>
                      </div>

                      <div className="notification-card__actions">
                        {!isRead && (
                          <button
                            type="button"
                            className="notification-btn"
                            disabled={processingId === item.id}
                            onClick={() => handleMarkAsRead(item)}
                          >
                            {processingId === item.id
                              ? 'Сохранение...'
                              : 'Отметить как прочитанное'}
                          </button>
                        )}

                        {showDelete && (
                          <button
                            type="button"
                            className="notification-btn notification-btn--ghost-danger"
                            disabled={processingId === item.id}
                            onClick={() => handleDelete(item)}
                          >
                            {processingId === item.id
                              ? 'Удаление...'
                              : 'Удалить'}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};

export default NotificationsPage;