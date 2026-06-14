import { useEffect, useMemo, useState } from 'react';
import {
  createAdminNotification,
  deleteAdminNotification,
  fetchAdminNotifications,
  fetchUsers,
  updateAdminNotification,
} from '../../api/client';
import './Management.css';

const NOTIFICATION_TYPES = {
  system: 'Системное',
  booking_expired: 'Бронь истекла',
  order_created: 'Заказ создан',
  payment_paid: 'Оплата подтверждена',
  payment_refunded: 'Возврат выполнен',
  ticket_issued: 'Билет оформлен',
  ticket_voided: 'Билет аннулирован',
  ticket_refunded: 'Билет возвращён',
  checkin: 'Регистрация',
  security: 'Безопасность',
};

const DELIVERY_STATUSES = {
  queued: 'В очереди',
  sent: 'Отправлено',
  delivered: 'Доставлено',
  read: 'Прочитано',
  failed: 'Ошибка',
};

const initialCreateForm = {
  user_id: '',
  notification_type: 'system',
  message_text: '',
  delivery_status: 'sent',
};

const initialEditForm = {
  notification_type: 'system',
  message_text: '',
  delivery_status: 'sent',
  read_date_at: '',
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

const toDateTimeLocal = (value) => {
  if (!value) return '';

  try {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';

    return date.toISOString().slice(0, 16);
  } catch {
    return '';
  }
};

const truncateText = (value, maxLength = 90) => {
  const text = String(value || '').trim();

  if (!text) return '—';
  if (text.length <= maxLength) return text;

  return `${text.slice(0, maxLength)}...`;
};

const getTypeLabel = (type) => NOTIFICATION_TYPES[type] || type || '—';

const getStatusLabel = (status) => DELIVERY_STATUSES[status] || status || '—';

const isSystemNotification = (item) =>
  String(item?.notification_type || '').toLowerCase() === 'system';

const getUserLabel = (item) => {
  if (item?.username) return item.username;
  if (item?.user_username) return item.user_username;
  if (item?.full_name) return item.full_name;
  if (item?.user_full_name) return item.user_full_name;
  if (item?.email) return item.email;
  if (item?.user_email) return item.user_email;

  return 'Пользователь не указан';
};

const getUserSubLabel = (item) => {
  if (item?.email && item?.username) return item.email;
  if (item?.user_email && item?.user_username) return item.user_email;

  return '';
};

const getStatusClassName = (status) => {
  const normalized = String(status || '').toLowerCase();

  if (normalized === 'read' || normalized === 'delivered') {
    return 'flight-status-badge flight-status-badge--arrived';
  }

  if (normalized === 'failed') {
    return 'flight-status-badge flight-status-badge--cancelled';
  }

  if (normalized === 'queued') {
    return 'flight-status-badge flight-status-badge--delayed';
  }

  return 'flight-status-badge flight-status-badge--scheduled';
};

const NotificationsManagement = () => {
  const [items, setItems] = useState([]);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [editingId, setEditingId] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);

  const [createForm, setCreateForm] = useState(initialCreateForm);
  const [editForm, setEditForm] = useState(initialEditForm);
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [userSearch, setUserSearch] = useState('');
  const [userOptions, setUserOptions] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [usersLoading, setUsersLoading] = useState(false);

  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const clearMessages = () => {
    setError('');
    setSuccess('');
  };

  const loadItems = async (overrides = {}) => {
    try {
      setLoading(true);
      setError('');

      const targetSearch = overrides.search ?? search;
      const targetType = overrides.typeFilter ?? typeFilter;
      const targetStatus = overrides.statusFilter ?? statusFilter;

      const data = await fetchAdminNotifications({
        search: targetSearch || undefined,
        notification_type: targetType !== 'all' ? targetType : undefined,
        delivery_status: targetStatus !== 'all' ? targetStatus : undefined,
      });

      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setItems([]);
      setError(err.message || 'Не удалось загрузить уведомления');
    } finally {
      setLoading(false);
    }
  };

  const loadUsers = async (query) => {
    const q = String(query || '').trim();

    if (q.length < 2) {
      setUserOptions([]);
      return;
    }

    try {
      setUsersLoading(true);
      const data = await fetchUsers(q);
      setUserOptions(Array.isArray(data) ? data : []);
    } catch {
      setUserOptions([]);
    } finally {
      setUsersLoading(false);
    }
  };

  useEffect(() => {
    loadItems({
      search: '',
      typeFilter: 'all',
      statusFilter: 'all',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadUsers(userSearch);
    }, 350);

    return () => window.clearTimeout(timer);
  }, [userSearch]);

  const stats = useMemo(() => {
    const total = items.length;

    const unread = items.filter(
      (item) =>
        !item.read_date_at &&
        String(item.delivery_status || '').toLowerCase() !== 'read'
    ).length;

    const failed = items.filter(
      (item) => String(item.delivery_status || '').toLowerCase() === 'failed'
    ).length;

    const read = items.filter(
      (item) =>
        item.read_date_at ||
        String(item.delivery_status || '').toLowerCase() === 'read'
    ).length;

    return {
      total,
      unread,
      read,
      failed,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();

    return items.filter((item) => {
      if (typeFilter !== 'all' && item.notification_type !== typeFilter) {
        return false;
      }

      if (statusFilter !== 'all' && item.delivery_status !== statusFilter) {
        return false;
      }

      if (!q) return true;

      return [
        item.id,
        item.user_id,
        item.username,
        item.full_name,
        item.email,
        item.notification_type,
        getTypeLabel(item.notification_type),
        item.delivery_status,
        getStatusLabel(item.delivery_status),
        item.message_text,
        item.order_number,
        item.ticket_number,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [items, search, typeFilter, statusFilter]);

  const totalPages = useMemo(() => {
    return Math.max(1, Math.ceil(filteredItems.length / pageSize));
  }, [filteredItems.length, pageSize]);

  const paginatedItems = useMemo(() => {
    const safePage = Math.min(page, totalPages);
    const start = (safePage - 1) * pageSize;
    return filteredItems.slice(start, start + pageSize);
  }, [filteredItems, page, pageSize, totalPages]);

  useEffect(() => {
    setPage(1);
  }, [search, typeFilter, statusFilter, pageSize]);

  const resetEditForm = () => {
    setEditingId(null);
    setSelectedItem(null);
    setEditForm(initialEditForm);
  };

  const resetCreateForm = () => {
    setCreateForm(initialCreateForm);
    setUserSearch('');
    setUserOptions([]);
    setSelectedUser(null);
    setShowCreateForm(false);
  };

  const handleSearchSubmit = async (e) => {
    e.preventDefault();

    const nextSearch = searchInput.trim();
    setSearch(nextSearch);
    setPage(1);

    await loadItems({
      search: nextSearch,
      typeFilter,
      statusFilter,
    });
  };

  const handleRefresh = async () => {
    await loadItems({
      search,
      typeFilter,
      statusFilter,
    });
  };

  const handleResetFilters = async () => {
    setSearchInput('');
    setSearch('');
    setTypeFilter('all');
    setStatusFilter('all');
    setPage(1);

    await loadItems({
      search: '',
      typeFilter: 'all',
      statusFilter: 'all',
    });
  };

  const handleCreateChange = (e) => {
    const { name, value } = e.target;

    setCreateForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleEditChange = (e) => {
    const { name, value } = e.target;

    setEditForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSelectUser = (user) => {
    setSelectedUser(user);
    setCreateForm((prev) => ({
      ...prev,
      user_id: user.id,
    }));

    setUserSearch(
      user.username ||
        user.full_name ||
        user.email ||
        `Пользователь #${user.id}`
    );

    setUserOptions([]);
  };

  const handleEdit = (item) => {
    if (isSystemNotification(item)) {
      setError('Системные уведомления нельзя редактировать');
      setSuccess('');
      return;
    }

    setEditingId(item.id);
    setSelectedItem(item);

    setEditForm({
      notification_type: item.notification_type ?? 'system',
      message_text: item.message_text ?? '',
      delivery_status: item.delivery_status ?? 'sent',
      read_date_at: toDateTimeLocal(item.read_date_at),
    });

    setShowCreateForm(false);
    clearMessages();

    window.scrollTo({
      top: 0,
      behavior: 'smooth',
    });
  };

  const validateCreateForm = () => {
    const userId = Number(createForm.user_id);

    if (!Number.isInteger(userId) || userId <= 0) {
      return 'Найдите и выберите пользователя из списка';
    }

    if (!selectedUser) {
      return 'Выберите пользователя из результатов поиска';
    }

    if (!String(createForm.message_text || '').trim()) {
      return 'Введите текст уведомления';
    }

    if (String(createForm.message_text || '').trim().length < 5) {
      return 'Текст уведомления слишком короткий';
    }

    return '';
  };

  const validateEditForm = () => {
    if (selectedItem && isSystemNotification(selectedItem)) {
      return 'Системные уведомления нельзя редактировать';
    }

    if (!String(editForm.message_text || '').trim()) {
      return 'Введите текст уведомления';
    }

    if (String(editForm.message_text || '').trim().length < 5) {
      return 'Текст уведомления слишком короткий';
    }

    return '';
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();

    const validationError = validateCreateForm();

    if (validationError) {
      setError(validationError);
      setSuccess('');
      return;
    }

    try {
      setCreating(true);
      clearMessages();

      const payload = {
        user_id: Number(createForm.user_id),
        notification_type: createForm.notification_type,
        message_text: createForm.message_text.trim(),
        delivery_status: createForm.delivery_status,
      };

      await createAdminNotification(payload);

      setSuccess('Уведомление успешно создано');
      resetCreateForm();

      await loadItems({
        search,
        typeFilter,
        statusFilter,
      });
    } catch (err) {
      setError(err.message || 'Не удалось создать уведомление');
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateSubmit = async (e) => {
    e.preventDefault();

    if (!editingId) {
      setError('Сначала выберите уведомление из таблицы для редактирования');
      setSuccess('');
      return;
    }

    const validationError = validateEditForm();

    if (validationError) {
      setError(validationError);
      setSuccess('');
      return;
    }

    try {
      setSaving(true);
      clearMessages();

      const payload = {
        notification_type: editForm.notification_type,
        message_text: editForm.message_text.trim(),
        delivery_status: editForm.delivery_status,
        read_date_at: editForm.read_date_at || null,
      };

      const updated = await updateAdminNotification(editingId, payload);

      setItems((prev) =>
        prev.map((item) =>
          item.id === editingId ? { ...item, ...updated } : item
        )
      );

      setSelectedItem((prev) => (prev ? { ...prev, ...updated } : prev));
      setSuccess('Уведомление успешно обновлено');

      await loadItems({
        search,
        typeFilter,
        statusFilter,
      });
    } catch (err) {
      setError(err.message || 'Не удалось сохранить изменения');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item) => {
    if (isSystemNotification(item)) {
      setError('Системные уведомления нельзя удалить');
      setSuccess('');
      return;
    }

    const ok = window.confirm(
      `Удалить уведомление #${item.id}? Это действие нельзя отменить.`
    );

    if (!ok) return;

    try {
      setDeletingId(item.id);
      clearMessages();

      await deleteAdminNotification(item.id);

      setItems((prev) => prev.filter((row) => row.id !== item.id));

      if (editingId === item.id) {
        resetEditForm();
      }

      setSuccess('Уведомление успешно удалено');
    } catch (err) {
      setError(err.message || 'Не удалось удалить уведомление');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <div>
          <span className="admin-page-badge">Notification Center</span>
          <h1>Управление уведомлениями</h1>
          <p>
            Администратор видит все уведомления системы, может создавать сообщения
            для конкретного пользователя и управлять статусами доставки.
          </p>
        </div>
      </div>

      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          gap: '16px',
        }}
      >
        <article className="stat-card">
          <div>
            <span>Всего уведомлений</span>
            <strong>{stats.total}</strong>
          </div>
        </article>

        <article className="stat-card">
          <div>
            <span>Новые</span>
            <strong>{stats.unread}</strong>
          </div>
        </article>

        <article className="stat-card">
          <div>
            <span>Прочитанные</span>
            <strong>{stats.read}</strong>
          </div>
        </article>

        <article className="stat-card">
          <div>
            <span>Ошибки доставки</span>
            <strong>{stats.failed}</strong>
          </div>
        </article>
      </section>

      <form className="admin-toolbar" onSubmit={handleSearchSubmit}>
        <div className="admin-toolbar-left">
          <input
            type="text"
            placeholder="Поиск по пользователю, типу, статусу, заказу, билету или тексту"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <select
            className="routes-toolbar__select"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
          >
            <option value="all">Все типы</option>
            {Object.entries(NOTIFICATION_TYPES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>

          <select
            className="routes-toolbar__select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">Все статусы</option>
            {Object.entries(DELIVERY_STATUSES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>

          <select
            className="routes-toolbar__select"
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
          >
            <option value={10}>10 на странице</option>
            <option value={20}>20 на странице</option>
            <option value={50}>50 на странице</option>
          </select>

          <button type="submit" className="admin-button" disabled={loading}>
            Найти
          </button>

          <button
            type="button"
            className="admin-button-secondary"
            onClick={handleRefresh}
            disabled={loading}
          >
            Обновить
          </button>

          <button
            type="button"
            className="admin-button-secondary"
            onClick={handleResetFilters}
            disabled={loading}
          >
            Сбросить
          </button>

          <button
            type="button"
            className="admin-button"
            onClick={() => {
              setShowCreateForm((prev) => !prev);
              resetEditForm();
              clearMessages();
            }}
          >
            {showCreateForm ? 'Скрыть создание' : 'Создать'}
          </button>
        </div>
      </form>

      {(error || success) && (
        <div style={{ marginBottom: '16px' }}>
          {error && <div className="message message--error">{error}</div>}
          {success && <div className="message message--success">{success}</div>}
        </div>
      )}

      {showCreateForm && (
        <section className="admin-form-card">
          <h2>Создание уведомления</h2>
          <p style={{ marginTop: 0, color: '#64748b' }}>
            Найдите пользователя по имени, email или телефону, затем выберите его
            из списка. Уведомление будет привязано к выбранному пользователю.
          </p>

          <form onSubmit={handleCreateSubmit}>
            <div className="admin-form-grid">
              <div className="admin-field" style={{ position: 'relative' }}>
                <label>Пользователь</label>
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => {
                    setUserSearch(e.target.value);
                    setSelectedUser(null);
                    setCreateForm((prev) => ({
                      ...prev,
                      user_id: '',
                    }));
                  }}
                  placeholder="Введите имя, email или телефон"
                  required
                />

                {usersLoading && (
                  <div style={{ marginTop: '8px', color: '#64748b' }}>
                    Поиск пользователей...
                  </div>
                )}

                {!usersLoading && userOptions.length > 0 && (
                  <div
                    style={{
                      position: 'absolute',
                      zIndex: 20,
                      top: '76px',
                      left: 0,
                      right: 0,
                      maxHeight: '240px',
                      overflowY: 'auto',
                      background: '#fff',
                      border: '1px solid #d9e3f0',
                      borderRadius: '14px',
                      boxShadow: '0 16px 36px rgba(15, 23, 42, 0.12)',
                    }}
                  >
                    {userOptions.map((user) => (
                      <button
                        key={user.id}
                        type="button"
                        onClick={() => handleSelectUser(user)}
                        style={{
                          width: '100%',
                          border: 0,
                          background: 'transparent',
                          textAlign: 'left',
                          padding: '12px 14px',
                          cursor: 'pointer',
                          borderBottom: '1px solid #f1f5f9',
                        }}
                      >
                        <strong>
                          {user.username ||
                            user.full_name ||
                            user.email ||
                            `Пользователь #${user.id}`}
                        </strong>
                        <div style={{ color: '#64748b', fontSize: '12px' }}>
                          {user.email || 'Email не указан'}
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {selectedUser && (
                  <div
                    style={{
                      marginTop: '8px',
                      color: '#166534',
                      fontWeight: 700,
                      fontSize: '13px',
                    }}
                  >
                    Выбран: {selectedUser.username || selectedUser.email}
                  </div>
                )}
              </div>

              <div className="admin-field">
                <label>Тип уведомления</label>
                <select
                  name="notification_type"
                  value={createForm.notification_type}
                  onChange={handleCreateChange}
                >
                  {Object.entries(NOTIFICATION_TYPES).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="admin-field">
                <label>Статус доставки</label>
                <select
                  name="delivery_status"
                  value={createForm.delivery_status}
                  onChange={handleCreateChange}
                >
                  {Object.entries(DELIVERY_STATUSES).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="admin-field" style={{ gridColumn: 'span 2' }}>
                <label>Текст уведомления</label>
                <textarea
                  name="message_text"
                  value={createForm.message_text}
                  onChange={handleCreateChange}
                  rows="5"
                  placeholder="Например: Оплата по заказу успешно подтверждена."
                  required
                  style={{
                    resize: 'vertical',
                    padding: '12px',
                    borderRadius: '14px',
                    border: '1px solid #d9e3f0',
                  }}
                />
              </div>
            </div>

            <div className="admin-form-actions">
              <button type="submit" className="admin-button" disabled={creating}>
                {creating ? 'Создание...' : 'Создать уведомление'}
              </button>

              <button
                type="button"
                className="admin-button-secondary"
                onClick={resetCreateForm}
                disabled={creating}
              >
                Отмена
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="admin-form-card">
        <h2>
          {editingId
            ? `Редактирование уведомления #${editingId}`
            : 'Редактирование уведомления'}
        </h2>

        <p style={{ marginTop: 0, color: '#64748b' }}>
          {editingId
            ? 'Измените тип, текст или статус доставки выбранного уведомления.'
            : 'Выберите уведомление в таблице ниже, чтобы открыть форму редактирования.'}
        </p>

        {selectedItem && (
          <div className="admin-form-grid" style={{ marginBottom: '20px' }}>
            <div className="admin-field">
              <label>ID</label>
              <input value={selectedItem.id ?? ''} disabled />
            </div>

            <div className="admin-field">
              <label>Пользователь</label>
              <input value={getUserLabel(selectedItem)} disabled />
            </div>

            <div className="admin-field">
              <label>Дата отправки</label>
              <input value={formatDateTime(selectedItem.sent_date_at)} disabled />
            </div>
          </div>
        )}

        <form onSubmit={handleUpdateSubmit}>
          <div className="admin-form-grid">
            <div className="admin-field">
              <label>Тип уведомления</label>
              <select
                name="notification_type"
                value={editForm.notification_type}
                onChange={handleEditChange}
                disabled={!editingId}
              >
                {Object.entries(NOTIFICATION_TYPES).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="admin-field">
              <label>Статус доставки</label>
              <select
                name="delivery_status"
                value={editForm.delivery_status}
                onChange={handleEditChange}
                disabled={!editingId}
              >
                {Object.entries(DELIVERY_STATUSES).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="admin-field">
              <label>Дата прочтения</label>
              <input
                type="datetime-local"
                name="read_date_at"
                value={editForm.read_date_at}
                onChange={handleEditChange}
                disabled={!editingId}
              />
            </div>

            <div className="admin-field" style={{ gridColumn: 'span 2' }}>
              <label>Текст уведомления</label>
              <textarea
                name="message_text"
                value={editForm.message_text}
                onChange={handleEditChange}
                disabled={!editingId}
                rows="5"
                style={{
                  resize: 'vertical',
                  padding: '12px',
                  borderRadius: '14px',
                  border: '1px solid #d9e3f0',
                }}
              />
            </div>
          </div>

          <div className="admin-form-actions">
            <button
              type="submit"
              className="admin-button"
              disabled={saving || !editingId}
            >
              {saving ? 'Сохранение...' : 'Сохранить изменения'}
            </button>

            <button
              type="button"
              className="admin-button-secondary"
              onClick={resetEditForm}
              disabled={saving}
            >
              {editingId ? 'Сбросить редактирование' : 'Очистить выбор'}
            </button>
          </div>
        </form>
      </section>

      <section className="admin-table-card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: '12px',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            marginBottom: '16px',
          }}
        >
          <div>
            <h2 style={{ marginBottom: '6px' }}>Список уведомлений</h2>
            <p style={{ margin: 0, color: '#64748b' }}>
              Показано: {paginatedItems.length} из {filteredItems.length}
            </p>
          </div>
        </div>

        {loading ? (
          <div className="empty-state">Загрузка данных...</div>
        ) : filteredItems.length === 0 ? (
          <div className="empty-state">Нет данных для отображения</div>
        ) : (
          <>
            <div className="admin-table-wrapper">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Пользователь</th>
                    <th>Тип</th>
                    <th>Текст</th>
                    <th>Статус</th>
                    <th>Отправка</th>
                    <th>Прочтение</th>
                    <th>Действия</th>
                  </tr>
                </thead>

                <tbody>
                  {paginatedItems.map((item) => {
                    const systemLocked = isSystemNotification(item);

                    return (
                      <tr
                        key={item.id}
                        style={{
                          background:
                            Number(editingId) === Number(item.id)
                              ? '#f8fbff'
                              : undefined,
                        }}
                      >
                        <td>{item.id}</td>

                        <td>
                          <div style={{ display: 'grid', gap: '4px' }}>
                            <strong>{getUserLabel(item)}</strong>

                            {getUserSubLabel(item) && (
                              <span
                                style={{
                                  color: '#64748b',
                                  fontSize: '12px',
                                }}
                              >
                                {getUserSubLabel(item)}
                              </span>
                            )}
                          </div>
                        </td>

                        <td>{getTypeLabel(item.notification_type)}</td>

                        <td title={item.message_text || ''}>
                          {truncateText(item.message_text)}
                        </td>

                        <td>
                          <span className={getStatusClassName(item.delivery_status)}>
                            {getStatusLabel(item.delivery_status)}
                          </span>
                        </td>

                        <td>{formatDateTime(item.sent_date_at)}</td>

                        <td>{formatDateTime(item.read_date_at)}</td>

                        <td>
                          <div className="admin-actions">
                            <button
                              type="button"
                              className="admin-icon-button"
                              onClick={() => handleEdit(item)}
                              disabled={systemLocked}
                              title={
                                systemLocked
                                  ? 'Системные уведомления нельзя редактировать'
                                  : 'Редактировать'
                              }
                            >
                              ✏️
                            </button>

                            <button
                              type="button"
                              className="admin-icon-button delete"
                              onClick={() => handleDelete(item)}
                              disabled={deletingId === item.id || systemLocked}
                              title={
                                systemLocked
                                  ? 'Системные уведомления нельзя удалить'
                                  : 'Удалить'
                              }
                            >
                              {deletingId === item.id ? '...' : '🗑️'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="admin-pagination">
              <div className="admin-pagination__info">
                Страница {Math.min(page, totalPages)} из {totalPages}
              </div>

              <div className="admin-pagination__controls">
                <button
                  type="button"
                  className="admin-pagination__btn"
                  disabled={page <= 1}
                  onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                >
                  Назад
                </button>

                <button
                  type="button"
                  className="admin-pagination__btn"
                  disabled={page >= totalPages}
                  onClick={() =>
                    setPage((prev) => Math.min(totalPages, prev + 1))
                  }
                >
                  Вперёд
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
};

export default NotificationsManagement;