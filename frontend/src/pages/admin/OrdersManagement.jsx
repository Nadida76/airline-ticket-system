import { useEffect, useMemo, useState } from 'react';
import {
  deleteOrder,
  fetchOrders,
  updateOrder,
} from '../../api/client';
import './Management.css';

const ORDER_STATUS_META = {
  created: {
    label: 'Создан',
    className: 'booking-status-pill booking-status-pill--created',
  },
  reserved: {
    label: 'Ожидает оплаты',
    className: 'booking-status-pill booking-status-pill--reserved',
  },
  paid: {
    label: 'Оплачен',
    className: 'booking-status-pill booking-status-pill--paid',
  },
  ticketed: {
    label: 'Билет оформлен',
    className: 'booking-status-pill booking-status-pill--ticketed',
  },
  cancelled: {
    label: 'Отменён',
    className: 'booking-status-pill booking-status-pill--cancelled',
  },
  refunded: {
    label: 'Возвращён',
    className: 'booking-status-pill booking-status-pill--refunded',
  },
};

const ORDER_STATUSES = [
  { value: 'created', label: 'Создан' },
  { value: 'reserved', label: 'Ожидает оплаты' },
  { value: 'paid', label: 'Оплачен' },
  { value: 'ticketed', label: 'Билет оформлен' },
  { value: 'cancelled', label: 'Отменён' },
  { value: 'refunded', label: 'Возвращён' },
];

const SORT_OPTIONS = [
  { value: 'created_desc', label: 'Сначала новые' },
  { value: 'created_asc', label: 'Сначала старые' },
  { value: 'deadline_asc', label: 'Ближайший дедлайн' },
  { value: 'amount_desc', label: 'Сумма по убыванию' },
  { value: 'amount_asc', label: 'Сумма по возрастанию' },
  { value: 'status', label: 'По статусу' },
  { value: 'order_number', label: 'По номеру заказа' },
];

const PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

const initialEditForm = {
  order_status: 'created',
  payment_deadline: '',
  comment: '',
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

const formatDateTimeInput = (value) => {
  if (!value) return '';
  try {
    const date = new Date(value);
    const pad = (n) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
      date.getHours()
    )}:${pad(date.getMinutes())}`;
  } catch {
    return '';
  }
};

const formatMoney = (amount, currency = 'XOF') => {
  if (amount === null || amount === undefined || amount === '') return '—';
  return `${Number(amount).toLocaleString('ru-RU')} ${currency}`;
};

const getStatusMeta = (status) =>
  ORDER_STATUS_META[String(status || '').toLowerCase()] || {
    label: status || '—',
    className: 'booking-status-pill',
  };

const buildRouteLabel = (order) => {
  const departure =
    order.departure_city ||
    order.flight?.departure_city ||
    order.departure_airport_code ||
    '—';

  const arrival =
    order.arrival_city ||
    order.flight?.arrival_city ||
    order.arrival_airport_code ||
    '—';

  if (departure === '—' && arrival === '—') return 'Маршрут не указан';
  return `${departure} → ${arrival}`;
};

const buildFlightLabel = (order) => {
  return (
    order.flight_number ||
    order.flight?.flight_number ||
    order.route_code ||
    'Рейс не указан'
  );
};

const buildUserLabel = (order) => {
  return order.username || order.user_name || `Пользователь #${order.user_id || '—'}`;
};

const validateEditForm = (formData) => {
  if (!String(formData.order_status || '').trim()) {
    return 'Укажите статус заказа';
  }

  if (
    formData.comment &&
    String(formData.comment).length > 2000
  ) {
    return 'Комментарий слишком длинный';
  }

  return '';
};

const OrdersManagement = () => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('created_desc');
  const [pageSize, setPageSize] = useState(20);
  const [page, setPage] = useState(1);

  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [selectedOrderIds, setSelectedOrderIds] = useState([]);

  const [editForm, setEditForm] = useState(initialEditForm);
  const [bulkStatus, setBulkStatus] = useState('reserved');

  const [saving, setSaving] = useState(false);
  const [bulkLoading, setBulkLoading] = useState(false);

  const [bulkResults, setBulkResults] = useState(null);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const clearMessages = () => {
    setError('');
    setSuccess('');
  };

  const loadOrders = async (searchValue = search) => {
    try {
      setLoading(true);
      setError('');
      const data = await fetchOrders(searchValue || '');
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Не удалось загрузить заказы');
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders('');
  }, []);

  const preparedItems = useMemo(() => {
    return items.map((item) => {
      const statusMeta = getStatusMeta(item.order_status);

      return {
        ...item,
        statusLabel: statusMeta.label,
        statusClassName: statusMeta.className,
        routeLabel: buildRouteLabel(item),
        flightLabel: buildFlightLabel(item),
        userLabel: buildUserLabel(item),
        amountLabel: formatMoney(item.total_amount, item.currency_code || 'XOF'),
      };
    });
  }, [items]);

  const filteredItems = useMemo(() => {
    let data = [...preparedItems];
    const q = search.trim().toLowerCase();

    if (q) {
      data = data.filter((item) =>
        [
          item.id,
          item.order_number,
          item.order_status,
          item.username,
          item.user_name,
          item.userLabel,
          item.routeLabel,
          item.flightLabel,
          item.total_amount,
          item.currency_code,
          item.comment,
        ]
          .join(' ')
          .toLowerCase()
          .includes(q)
      );
    }

    if (statusFilter !== 'all') {
      data = data.filter(
        (item) => String(item.order_status || '').toLowerCase() === statusFilter
      );
    }

    if (sortBy === 'created_desc') {
      data.sort((a, b) => {
        const first = a?.order_date_created_at
          ? new Date(a.order_date_created_at).getTime()
          : 0;
        const second = b?.order_date_created_at
          ? new Date(b.order_date_created_at).getTime()
          : 0;
        return second - first;
      });
    }

    if (sortBy === 'created_asc') {
      data.sort((a, b) => {
        const first = a?.order_date_created_at
          ? new Date(a.order_date_created_at).getTime()
          : 0;
        const second = b?.order_date_created_at
          ? new Date(b.order_date_created_at).getTime()
          : 0;
        return first - second;
      });
    }

    if (sortBy === 'deadline_asc') {
      data.sort((a, b) => {
        const first = a?.payment_deadline
          ? new Date(a.payment_deadline).getTime()
          : Number.MAX_SAFE_INTEGER;
        const second = b?.payment_deadline
          ? new Date(b.payment_deadline).getTime()
          : Number.MAX_SAFE_INTEGER;
        return first - second;
      });
    }

    if (sortBy === 'amount_desc') {
      data.sort((a, b) => Number(b.total_amount || 0) - Number(a.total_amount || 0));
    }

    if (sortBy === 'amount_asc') {
      data.sort((a, b) => Number(a.total_amount || 0) - Number(b.total_amount || 0));
    }

    if (sortBy === 'status') {
      data.sort((a, b) =>
        String(a.order_status || '').localeCompare(String(b.order_status || ''), 'ru')
      );
    }

    if (sortBy === 'order_number') {
      data.sort((a, b) =>
        String(a.order_number || '').localeCompare(String(b.order_number || ''), 'ru')
      );
    }

    return data;
  }, [preparedItems, search, statusFilter, sortBy]);

  const total = filteredItems.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));

  const paginatedItems = useMemo(() => {
    const start = (page - 1) * pageSize;
    return filteredItems.slice(start, start + pageSize);
  }, [filteredItems, page, pageSize]);

  useEffect(() => {
    if (page > pages) {
      setPage(pages);
    }
  }, [page, pages]);

  useEffect(() => {
    if (!filteredItems.length) {
      setSelectedOrderId(null);
      return;
    }

    const exists = filteredItems.some((item) => Number(item.id) === Number(selectedOrderId));
    if (!exists) {
      setSelectedOrderId(filteredItems[0].id);
    }
  }, [filteredItems, selectedOrderId]);

  useEffect(() => {
    setSelectedOrderIds((prev) =>
      prev.filter((id) => filteredItems.some((item) => Number(item.id) === Number(id)))
    );
  }, [filteredItems]);

  const selectedOrder = useMemo(() => {
    return filteredItems.find((item) => Number(item.id) === Number(selectedOrderId)) || null;
  }, [filteredItems, selectedOrderId]);

  useEffect(() => {
    if (!selectedOrder) {
      setEditForm(initialEditForm);
      return;
    }

    setEditForm({
      order_status: selectedOrder.order_status || 'created',
      payment_deadline: formatDateTimeInput(selectedOrder.payment_deadline),
      comment: selectedOrder.comment || '',
    });
  }, [selectedOrder]);

  const visibleIds = paginatedItems.map((item) => item.id);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedOrderIds.includes(id));

  const toggleSelection = (orderId) => {
    setSelectedOrderIds((prev) =>
      prev.includes(orderId)
        ? prev.filter((id) => id !== orderId)
        : [...prev, orderId]
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedOrderIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setSelectedOrderIds((prev) => [...new Set([...prev, ...visibleIds])]);
    }
  };

  const clearBulkSelection = () => {
    setSelectedOrderIds([]);
  };

  const handleSearchSubmit = async (e) => {
    e.preventDefault();
    setSearch(searchInput.trim());
    setPage(1);
    await loadOrders(searchInput.trim());
  };

  const handleEditChange = (e) => {
    const { name, value } = e.target;
    setEditForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSaveOrder = async (e) => {
    e.preventDefault();

    if (!selectedOrder) {
      setError('Сначала выберите заказ');
      return;
    }

    const validationError = validateEditForm(editForm);
    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      setSaving(true);
      clearMessages();

      const payload = {
        order_status: editForm.order_status,
        payment_deadline: editForm.payment_deadline || null,
        comment: editForm.comment?.trim() || null,
      };

      await updateOrder(selectedOrder.id, payload);
      await loadOrders(search);
      setSuccess('Заказ успешно обновлён');
    } catch (err) {
      setError(err.message || 'Не удалось сохранить изменения');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteOrder = async (orderId) => {
    const ok = window.confirm('Удалить заказ?');
    if (!ok) return;

    try {
      clearMessages();
      await deleteOrder(orderId);
      await loadOrders(search);

      if (Number(selectedOrderId) === Number(orderId)) {
        setSelectedOrderId(null);
      }

      setSuccess('Заказ успешно удалён');
    } catch (err) {
      setError(err.message || 'Не удалось удалить заказ');
    }
  };

  const handleBulkStatusUpdate = async () => {
    if (!selectedOrderIds.length) return;

    const ok = window.confirm('Изменить статус выбранных заказов?');
    if (!ok) return;

    try {
      setBulkLoading(true);
      clearMessages();
      setBulkResults(null);

      const results = await Promise.allSettled(
        selectedOrderIds.map(async (orderId) => {
          const target = items.find((item) => Number(item.id) === Number(orderId));

          await updateOrder(orderId, {
            order_status: bulkStatus,
          });

          return {
            order_id: orderId,
            order_number: target?.order_number || null,
            success: true,
            message: 'Статус обновлён',
            status_before: target?.order_status || null,
            status_after: bulkStatus,
          };
        })
      );

      const normalizedResults = results.map((result, index) => {
        const orderId = selectedOrderIds[index];
        const target = items.find((item) => Number(item.id) === Number(orderId));

        if (result.status === 'fulfilled') {
          return result.value;
        }

        return {
          order_id: orderId,
          order_number: target?.order_number || null,
          success: false,
          message: result.reason?.message || 'Ошибка обновления',
          status_before: target?.order_status || null,
          status_after: target?.order_status || null,
        };
      });

      const successCount = normalizedResults.filter((item) => item.success).length;
      const failedCount = normalizedResults.length - successCount;

      setBulkResults({
        total_requested: normalizedResults.length,
        success_count: successCount,
        failed_count: failedCount,
        results: normalizedResults,
      });

      await loadOrders(search);
      setSuccess(
        `Готово: ${successCount} успешно, ${failedCount} с ошибкой`
      );
      clearBulkSelection();
    } catch (err) {
      setError(err.message || 'Не удалось выполнить bulk update');
    } finally {
      setBulkLoading(false);
    }
  };

  const handleBulkDelete = async () => {
    if (!selectedOrderIds.length) return;

    const ok = window.confirm('Удалить выбранные заказы?');
    if (!ok) return;

    try {
      setBulkLoading(true);
      clearMessages();
      setBulkResults(null);

      const results = await Promise.allSettled(
        selectedOrderIds.map(async (orderId) => {
          const target = items.find((item) => Number(item.id) === Number(orderId));

          await deleteOrder(orderId);

          return {
            order_id: orderId,
            order_number: target?.order_number || null,
            success: true,
            message: 'Заказ удалён',
            status_before: target?.order_status || null,
            status_after: null,
          };
        })
      );

      const normalizedResults = results.map((result, index) => {
        const orderId = selectedOrderIds[index];
        const target = items.find((item) => Number(item.id) === Number(orderId));

        if (result.status === 'fulfilled') {
          return result.value;
        }

        return {
          order_id: orderId,
          order_number: target?.order_number || null,
          success: false,
          message: result.reason?.message || 'Ошибка удаления',
          status_before: target?.order_status || null,
          status_after: target?.order_status || null,
        };
      });

      const successCount = normalizedResults.filter((item) => item.success).length;
      const failedCount = normalizedResults.length - successCount;

      setBulkResults({
        total_requested: normalizedResults.length,
        success_count: successCount,
        failed_count: failedCount,
        results: normalizedResults,
      });

      await loadOrders(search);
      setSuccess(
        `Удаление завершено: ${successCount} успешно, ${failedCount} с ошибкой`
      );
      clearBulkSelection();
    } catch (err) {
      setError(err.message || 'Не удалось выполнить bulk delete');
    } finally {
      setBulkLoading(false);
    }
  };

  const stats = useMemo(() => {
    const totalOrders = preparedItems.length;
    const pending = preparedItems.filter((item) =>
      ['created', 'reserved'].includes(String(item.order_status || '').toLowerCase())
    ).length;
    const paid = preparedItems.filter((item) =>
      ['paid', 'ticketed'].includes(String(item.order_status || '').toLowerCase())
    ).length;
    const closed = preparedItems.filter((item) =>
      ['cancelled', 'refunded'].includes(String(item.order_status || '').toLowerCase())
    ).length;

    return {
      totalOrders,
      pending,
      paid,
      closed,
    };
  }, [preparedItems]);

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <div>
          <span className="admin-page-badge">Orders Workspace</span>
          <h1>Управление заказами</h1>
          <p>
            Production-style экран в том же стиле, что и ticket management:
            выбор строк, bulk-операции, рабочая карточка и панель результатов.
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
            <span>Всего заказов</span>
            <strong>{stats.totalOrders}</strong>
          </div>
        </article>

        <article className="stat-card">
          <div>
            <span>Ожидают обработки</span>
            <strong>{stats.pending}</strong>
          </div>
        </article>

        <article className="stat-card">
          <div>
            <span>Оплаченные / ticketed</span>
            <strong>{stats.paid}</strong>
          </div>
        </article>

        <article className="stat-card">
          <div>
            <span>Закрытые</span>
            <strong>{stats.closed}</strong>
          </div>
        </article>
      </section>

      <form className="admin-toolbar" onSubmit={handleSearchSubmit}>
        <div className="admin-toolbar-left">
          <input
            type="text"
            placeholder="Поиск по заказу, пользователю, маршруту, рейсу"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <select
            className="routes-toolbar__select"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">Все статусы</option>
            {ORDER_STATUSES.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>

          <select
            className="routes-toolbar__select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            {SORT_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>

          <select
            className="routes-toolbar__select"
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size} / page
              </option>
            ))}
          </select>

          <button type="submit" className="admin-button">
            Найти
          </button>

          <button
            type="button"
            className="admin-button-secondary"
            onClick={() => loadOrders(search)}
          >
            Обновить
          </button>
        </div>
      </form>

      {(error || success) && (
        <div>
          {error && (
            <div className="admin-notice admin-notice--error">
              <div className="admin-notice__accent" />
              <div className="admin-notice__icon">!</div>
              <div className="admin-notice__content">
                <div className="admin-notice__title">Ошибка</div>
                <div className="admin-notice__text">{error}</div>
              </div>
              <button
                type="button"
                className="admin-notice__close"
                onClick={() => setError('')}
              >
                ×
              </button>
            </div>
          )}

          {success && (
            <div className="admin-notice admin-notice--success">
              <div className="admin-notice__accent" />
              <div className="admin-notice__icon">✓</div>
              <div className="admin-notice__content">
                <div className="admin-notice__title">Готово</div>
                <div className="admin-notice__text">{success}</div>
              </div>
              <button
                type="button"
                className="admin-notice__close"
                onClick={() => setSuccess('')}
              >
                ×
              </button>
            </div>
          )}
        </div>
      )}

      <section className="admin-form-card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: '16px',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            marginBottom: '14px',
          }}
        >
          <div>
            <h2 style={{ marginBottom: '6px' }}>Bulk actions</h2>
            <p style={{ margin: 0, color: '#64748b' }}>
              Массовое изменение статуса и удаление выбранных заказов.
            </p>
          </div>

          <div style={{ color: '#64748b', fontWeight: 700 }}>
            Выбрано: {selectedOrderIds.length}
          </div>
        </div>

        <div className="admin-form-grid">
          <div className="admin-field">
            <label>Новый статус для выбранных заказов</label>
            <select value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value)}>
              {ORDER_STATUSES.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="admin-form-actions">
          <button
            type="button"
            className="admin-button"
            onClick={handleBulkStatusUpdate}
            disabled={!selectedOrderIds.length || bulkLoading}
          >
            Bulk update status
          </button>

          <button
            type="button"
            className="admin-button-secondary"
            onClick={handleBulkDelete}
            disabled={!selectedOrderIds.length || bulkLoading}
          >
            Bulk delete
          </button>

          <button
            type="button"
            className="admin-button-secondary"
            onClick={clearBulkSelection}
            disabled={!selectedOrderIds.length || bulkLoading}
          >
            Сбросить выбор
          </button>
        </div>
      </section>

      {bulkResults && (
        <section className="admin-form-card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: '12px',
              alignItems: 'center',
              marginBottom: '14px',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <h2 style={{ marginBottom: '6px' }}>Результаты bulk-операции</h2>
              <p style={{ margin: 0, color: '#64748b' }}>
                Успешно: {bulkResults.success_count}, ошибок: {bulkResults.failed_count}
              </p>
            </div>

            <button
              type="button"
              className="admin-button-secondary"
              onClick={() => setBulkResults(null)}
            >
              Закрыть
            </button>
          </div>

          <div className="admin-table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Order ID</th>
                  <th>Order Number</th>
                  <th>Было</th>
                  <th>Стало</th>
                  <th>Результат</th>
                  <th>Сообщение</th>
                </tr>
              </thead>
              <tbody>
                {bulkResults.results.map((row) => (
                  <tr key={`${row.order_id}-${row.order_number || 'none'}`}>
                    <td>{row.order_id}</td>
                    <td>{row.order_number || '—'}</td>
                    <td>{row.status_before || '—'}</td>
                    <td>{row.status_after || '—'}</td>
                    <td>
                      <span
                        className={
                          row.success
                            ? 'flight-status-badge flight-status-badge--arrived'
                            : 'flight-status-badge flight-status-badge--cancelled'
                        }
                      >
                        {row.success ? 'OK' : 'ERROR'}
                      </span>
                    </td>
                    <td>{row.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(520px, 1.1fr) minmax(360px, 0.9fr)',
          gap: '22px',
        }}
      >
        <section className="admin-table-card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: '12px',
              alignItems: 'center',
              marginBottom: '16px',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <h2 style={{ marginBottom: '6px' }}>Список заказов</h2>
              <p style={{ margin: 0, color: '#64748b' }}>
                Выберите заказ, чтобы открыть рабочую карточку справа.
              </p>
            </div>

            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                color: '#334155',
                fontWeight: 600,
              }}
            >
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={toggleSelectAllVisible}
              />
              <span>Выбрать все на странице</span>
            </label>
          </div>

          {loading ? (
            <div className="empty-state">Загрузка данных...</div>
          ) : paginatedItems.length === 0 ? (
            <div className="empty-state">Нет данных для отображения</div>
          ) : (
            <>
              <div className="admin-table-wrapper">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th />
                      <th>Заказ</th>
                      <th>Пользователь</th>
                      <th>Маршрут / рейс</th>
                      <th>Сумма</th>
                      <th>Статус</th>
                      <th>Создан</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paginatedItems.map((item) => (
                      <tr
                        key={item.id}
                        style={{
                          background:
                            Number(selectedOrderId) === Number(item.id)
                              ? '#f8fbff'
                              : undefined,
                        }}
                      >
                        <td onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedOrderIds.includes(item.id)}
                            onChange={() => toggleSelection(item.id)}
                          />
                        </td>

                        <td
                          style={{ cursor: 'pointer' }}
                          onClick={() => setSelectedOrderId(item.id)}
                        >
                          <div style={{ display: 'grid', gap: '4px' }}>
                            <strong>{item.order_number || `#${item.id}`}</strong>
                            <span style={{ color: '#64748b', fontSize: '12px' }}>
                              Deadline: {formatDateTime(item.payment_deadline)}
                            </span>
                          </div>
                        </td>

                        <td
                          style={{ cursor: 'pointer' }}
                          onClick={() => setSelectedOrderId(item.id)}
                        >
                          <strong>{item.userLabel}</strong>
                        </td>

                        <td
                          style={{ cursor: 'pointer' }}
                          onClick={() => setSelectedOrderId(item.id)}
                        >
                          <div style={{ display: 'grid', gap: '4px' }}>
                            <strong>{item.routeLabel}</strong>
                            <span style={{ color: '#64748b', fontSize: '12px' }}>
                              {item.flightLabel}
                            </span>
                          </div>
                        </td>

                        <td
                          style={{ cursor: 'pointer' }}
                          onClick={() => setSelectedOrderId(item.id)}
                        >
                          {item.amountLabel}
                        </td>

                        <td
                          style={{ cursor: 'pointer' }}
                          onClick={() => setSelectedOrderId(item.id)}
                        >
                          <span className={item.statusClassName}>{item.statusLabel}</span>
                        </td>

                        <td
                          style={{ cursor: 'pointer' }}
                          onClick={() => setSelectedOrderId(item.id)}
                        >
                          {formatDateTime(item.order_date_created_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="admin-pagination">
                <div className="admin-pagination__info">
                  Показано {paginatedItems.length} из {filteredItems.length}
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

                  <span style={{ color: '#334155', fontWeight: 700 }}>
                    Страница {page} из {pages}
                  </span>

                  <button
                    type="button"
                    className="admin-pagination__btn"
                    disabled={page >= pages}
                    onClick={() => setPage((prev) => Math.min(pages, prev + 1))}
                  >
                    Вперёд
                  </button>
                </div>
              </div>
            </>
          )}
        </section>

        <section className="admin-form-card">
          <h2 style={{ marginBottom: '6px' }}>
            {selectedOrder
              ? `Рабочая карточка заказа #${selectedOrder.id}`
              : 'Рабочая карточка заказа'}
          </h2>
          <p style={{ marginTop: 0, color: '#64748b' }}>
            {selectedOrder
              ? 'Редактирование выбранного заказа и индивидуальные действия.'
              : 'Выберите заказ слева.'}
          </p>

          {!selectedOrder ? (
            <div className="empty-state">Заказ не выбран</div>
          ) : (
            <>
              <div className="admin-form-grid" style={{ marginBottom: '20px' }}>
                <div className="admin-field">
                  <label>Номер заказа</label>
                  <input value={selectedOrder.order_number || `#${selectedOrder.id}`} disabled />
                </div>

                <div className="admin-field">
                  <label>Статус</label>
                  <div style={{ paddingTop: '10px' }}>
                    <span className={selectedOrder.statusClassName}>
                      {selectedOrder.statusLabel}
                    </span>
                  </div>
                </div>

                <div className="admin-field">
                  <label>Пользователь</label>
                  <input value={selectedOrder.userLabel} disabled />
                </div>

                <div className="admin-field">
                  <label>Сумма</label>
                  <input value={selectedOrder.amountLabel} disabled />
                </div>

                <div className="admin-field">
                  <label>Маршрут</label>
                  <input value={selectedOrder.routeLabel} disabled />
                </div>

                <div className="admin-field">
                  <label>Рейс</label>
                  <input value={selectedOrder.flightLabel} disabled />
                </div>

                <div className="admin-field">
                  <label>Создан</label>
                  <input value={formatDateTime(selectedOrder.order_date_created_at)} disabled />
                </div>

                <div className="admin-field">
                  <label>Текущий дедлайн оплаты</label>
                  <input value={formatDateTime(selectedOrder.payment_deadline)} disabled />
                </div>
              </div>

              <form onSubmit={handleSaveOrder}>
                <div className="admin-form-grid">
                  <div className="admin-field">
                    <label>Статус заказа</label>
                    <select
                      name="order_status"
                      value={editForm.order_status}
                      onChange={handleEditChange}
                    >
                      {ORDER_STATUSES.map((item) => (
                        <option key={item.value} value={item.value}>
                          {item.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="admin-field">
                    <label>Новый дедлайн оплаты</label>
                    <input
                      type="datetime-local"
                      name="payment_deadline"
                      value={editForm.payment_deadline}
                      onChange={handleEditChange}
                    />
                  </div>

                  <div className="admin-field" style={{ gridColumn: 'span 2' }}>
                    <label>Комментарий</label>
                    <textarea
                      name="comment"
                      value={editForm.comment}
                      onChange={handleEditChange}
                      rows="5"
                      placeholder="Служебный комментарий по заказу"
                    />
                  </div>
                </div>

                <div className="admin-form-actions">
                  <button
                    type="submit"
                    className="admin-button"
                    disabled={saving}
                  >
                    {saving ? 'Сохранение...' : 'Сохранить изменения'}
                  </button>

                  <button
                    type="button"
                    className="admin-button-secondary"
                    onClick={() => handleDeleteOrder(selectedOrder.id)}
                  >
                    Удалить заказ
                  </button>
                </div>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
};

export default OrdersManagement;