import { useEffect, useMemo, useState } from 'react';
import { deletePayment, fetchPayments, updatePayment } from '../../api/client';
import './Management.css';

const DEFAULT_PAGE_SIZE = 10;

const initialForm = {
  transaction_id: '',
  payment_status: 'pending',
  payment_date_at: '',
  provider_name: '',
  provider_response: '',
};

const PAYMENT_STATUS_META = {
  pending: {
    label: 'Ожидает',
    className: 'flight-status-badge flight-status-badge--delayed',
  },
  paid: {
    label: 'Оплачен',
    className: 'flight-status-badge flight-status-badge--arrived',
  },
  failed: {
    label: 'Ошибка',
    className: 'flight-status-badge flight-status-badge--cancelled',
  },
  cancelled: {
    label: 'Отменён',
    className: 'flight-status-badge flight-status-badge--cancelled',
  },
  refunded: {
    label: 'Возвращён',
    className: 'flight-status-badge flight-status-badge--scheduled',
  },
};

const getPaymentStatusMeta = (status) =>
  PAYMENT_STATUS_META[String(status || '').toLowerCase()] || {
    label: status || '—',
    className: 'flight-status-badge',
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

const formatMoney = (amount, currency = 'XOF') => {
  const value = Number(amount || 0);

  try {
    return new Intl.NumberFormat('ru-RU', {
      style: 'currency',
      currency: currency || 'XOF',
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${value.toLocaleString('ru-RU')} ${currency || ''}`.trim();
  }
};

const getComparableString = (value) => String(value || '').toLowerCase();

const buildOrderLabel = (payment) =>
  payment.order_number || `#${payment.order_id || '—'}`;

const normalizePaymentItems = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.results)) return data.results;
  return [];
};

const PaymentsManagement = () => {
  const [items, setItems] = useState([]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [methodFilter, setMethodFilter] = useState('all');
  const [providerFilter, setProviderFilter] = useState('all');

  const [sortBy, setSortBy] = useState('id');
  const [sortDir, setSortDir] = useState('desc');

  const [editingId, setEditingId] = useState(null);
  const [selectedPayment, setSelectedPayment] = useState(null);
  const [formData, setFormData] = useState(initialForm);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  const clearMessages = () => {
    setError('');
    setSuccess('');
  };

  const loadPayments = async (searchValue = '') => {
    try {
      setLoading(true);
      setError('');

      const data = await fetchPayments(searchValue);
      setItems(normalizePaymentItems(data));
    } catch (err) {
      setError(err.message || 'Не удалось загрузить платежи');
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPayments();
  }, []);

  const methodOptions = useMemo(() => {
    const values = new Set();

    items.forEach((item) => {
      if (item.payment_method) values.add(String(item.payment_method));
    });

    return Array.from(values).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const providerOptions = useMemo(() => {
    const values = new Set();

    items.forEach((item) => {
      if (item.provider_name) values.add(String(item.provider_name));
    });

    return Array.from(values).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const stats = useMemo(() => {
    const total = items.length;
    const paid = items.filter(
      (item) => String(item.payment_status).toLowerCase() === 'paid'
    ).length;
    const pending = items.filter(
      (item) => String(item.payment_status).toLowerCase() === 'pending'
    ).length;
    const problem = items.filter((item) =>
      ['failed', 'cancelled'].includes(String(item.payment_status).toLowerCase())
    ).length;

    const currencyGroups = items.reduce((acc, item) => {
      const currency = item.currency_code || 'XOF';
      const amount = Number(item.amount || 0);

      if (!acc[currency]) acc[currency] = 0;
      if (Number.isFinite(amount)) acc[currency] += amount;

      return acc;
    }, {});

    const mainCurrency = Object.keys(currencyGroups)[0] || 'XOF';
    const totalAmount = currencyGroups[mainCurrency] || 0;
    const hasManyCurrencies = Object.keys(currencyGroups).length > 1;

    return {
      total,
      paid,
      pending,
      problem,
      totalAmount,
      mainCurrency,
      hasManyCurrencies,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();

    return items.filter((item) => {
      const status = String(item.payment_status || '').toLowerCase();
      const method = String(item.payment_method || '');
      const provider = String(item.provider_name || '');

      const matchesSearch = q
        ? [
            item.id,
            item.order_id,
            item.order_number,
            item.payment_method,
            item.amount,
            item.currency_code,
            item.transaction_id,
            item.payment_status,
            item.payment_date_at,
            item.provider_name,
            item.provider_response,
          ]
            .filter((value) => value !== null && value !== undefined)
            .join(' ')
            .toLowerCase()
            .includes(q)
        : true;

      const matchesStatus = statusFilter === 'all' || status === statusFilter;

      const matchesMethod =
        methodFilter === 'all' || method === methodFilter;

      const matchesProvider =
        providerFilter === 'all' || provider === providerFilter;

      return matchesSearch && matchesStatus && matchesMethod && matchesProvider;
    });
  }, [items, search, statusFilter, methodFilter, providerFilter]);

  const sortedItems = useMemo(() => {
    const next = [...filteredItems];

    const getSortValue = (item) => {
      switch (sortBy) {
        case 'id':
          return Number(item.id || 0);

        case 'order':
          return getComparableString(buildOrderLabel(item));

        case 'method':
          return getComparableString(item.payment_method);

        case 'amount':
          return Number(item.amount || 0);

        case 'currency':
          return getComparableString(item.currency_code);

        case 'transaction_id':
          return getComparableString(item.transaction_id);

        case 'status':
          return getComparableString(item.payment_status);

        case 'payment_date_at': {
          const date = item.payment_date_at ? new Date(item.payment_date_at) : null;
          return date && !Number.isNaN(date.getTime()) ? date.getTime() : 0;
        }

        case 'provider':
          return getComparableString(item.provider_name);

        default:
          return Number(item.id || 0);
      }
    };

    next.sort((a, b) => {
      const aValue = getSortValue(a);
      const bValue = getSortValue(b);

      if (typeof aValue === 'number' && typeof bValue === 'number') {
        return sortDir === 'asc' ? aValue - bValue : bValue - aValue;
      }

      const result = String(aValue).localeCompare(String(bValue), 'ru', {
        numeric: true,
        sensitivity: 'base',
      });

      return sortDir === 'asc' ? result : -result;
    });

    return next;
  }, [filteredItems, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedItems.length / pageSize));

  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedItems.slice(start, start + pageSize);
  }, [sortedItems, currentPage, pageSize]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, methodFilter, providerFilter, sortBy, sortDir, pageSize]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const resetForm = ({ keepMessages = false } = {}) => {
    setEditingId(null);
    setSelectedPayment(null);
    setFormData(initialForm);

    if (!keepMessages) {
      clearMessages();
    }
  };

  const handleSearchSubmit = async (e) => {
    e.preventDefault();
    setCurrentPage(1);
    await loadPayments(search);
  };

  const handleSort = (field) => {
    setSortBy((prevField) => {
      if (prevField === field) {
        setSortDir((prevDir) => (prevDir === 'asc' ? 'desc' : 'asc'));
        return prevField;
      }

      setSortDir(
        ['id', 'amount', 'payment_date_at'].includes(field) ? 'desc' : 'asc'
      );

      return field;
    });
  };

  const renderSortHeader = (field, label) => {
    const active = sortBy === field;
    const arrow = active ? (sortDir === 'asc' ? '↑' : '↓') : '↕';

    return (
      <button
        type="button"
        className={`admin-sort-button ${active ? 'admin-sort-button--active' : ''}`}
        onClick={() => handleSort(field)}
      >
        <span>{label}</span>
        <strong>{arrow}</strong>
      </button>
    );
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleEdit = (item) => {
    setEditingId(item.id);
    setSelectedPayment(item);

    setFormData({
      transaction_id: item.transaction_id ?? '',
      payment_status: item.payment_status ?? 'pending',
      payment_date_at: item.payment_date_at
        ? new Date(item.payment_date_at).toISOString().slice(0, 16)
        : '',
      provider_name: item.provider_name ?? '',
      provider_response: item.provider_response ?? '',
    });

    clearMessages();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id) => {
    const target = items.find((item) => Number(item.id) === Number(id));
    const confirmText = target?.transaction_id
      ? `Удалить платёж с транзакцией ${target.transaction_id}?`
      : 'Удалить платёж?';

    if (!window.confirm(confirmText)) return;

    try {
      setDeletingId(id);
      clearMessages();

      await deletePayment(id);

      setItems((prev) => prev.filter((item) => Number(item.id) !== Number(id)));

      if (Number(editingId) === Number(id)) {
        resetForm({ keepMessages: true });
      }

      setSuccess('Платёж успешно удалён');
    } catch (err) {
      setError(err.message || 'Не удалось удалить платёж');
    } finally {
      setDeletingId(null);
    }
  };

  const validateForm = () => {
    if (!editingId) {
      return 'Сначала выберите платёж из таблицы для редактирования';
    }

    if (!formData.payment_status) {
      return 'Укажите статус платежа';
    }

    if (
      formData.payment_status === 'paid' &&
      !String(formData.transaction_id || '').trim()
    ) {
      return 'Для оплаченного платежа желательно указать Transaction ID';
    }

    return '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      setSaving(true);
      clearMessages();

      const validationError = validateForm();

      if (validationError) {
        setError(validationError);
        return;
      }

      const payload = {
        transaction_id: formData.transaction_id.trim() || null,
        payment_status: formData.payment_status,
        payment_date_at: formData.payment_date_at || null,
        provider_name: formData.provider_name.trim() || null,
        provider_response: formData.provider_response.trim() || null,
      };

      const updated = await updatePayment(editingId, payload);

      setItems((prev) =>
        prev.map((item) => (Number(item.id) === Number(editingId) ? updated : item))
      );

      setSelectedPayment(updated);
      setSuccess('Изменения по платежу сохранены');
      await loadPayments(search);
    } catch (err) {
      setError(err.message || 'Не удалось сохранить изменения');
    } finally {
      setSaving(false);
    }
  };

  const selectedStatusMeta = getPaymentStatusMeta(selectedPayment?.payment_status);

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <div>
          <span className="admin-page-badge">Payment Control</span>
          <h1>Управление платежами</h1>
          <p>
            Контроль оплат, статусов транзакций, провайдеров и ручная сверка
            платежей по заказам.
          </p>
        </div>

        <button
          type="button"
          className="admin-button-secondary"
          onClick={() => loadPayments(search)}
          disabled={loading}
        >
          {loading ? 'Обновление...' : 'Обновить данные'}
        </button>
      </div>

      <section className="admin-stats-grid">
        <article className="stat-card">
          <div>
            <span>Всего платежей</span>
            <strong>{stats.total}</strong>
          </div>
        </article>

        <article className="stat-card">
          <div>
            <span>Оплачено</span>
            <strong>{stats.paid}</strong>
          </div>
        </article>

        <article className="stat-card">
          <div>
            <span>Ожидает</span>
            <strong>{stats.pending}</strong>
          </div>
        </article>

        <article className="stat-card">
          <div>
            <span>Сумма</span>
            <strong>
              {formatMoney(stats.totalAmount, stats.mainCurrency)}
              {stats.hasManyCurrencies ? '*' : ''}
            </strong>
          </div>
        </article>
      </section>

      <form className="admin-toolbar" onSubmit={handleSearchSubmit}>
        <div className="admin-toolbar-left">
          <input
            type="text"
            placeholder="Поиск по заказу, транзакции, статусу, провайдеру"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="admin-toolbar-actions">
          <select
            className="routes-toolbar__select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">Все статусы</option>
            <option value="pending">Ожидает</option>
            <option value="paid">Оплачен</option>
            <option value="failed">Ошибка</option>
            <option value="cancelled">Отменён</option>
            <option value="refunded">Возвращён</option>
          </select>

          <select
            className="routes-toolbar__select"
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
          >
            <option value="all">Все методы</option>
            {methodOptions.map((method) => (
              <option key={method} value={method}>
                {method}
              </option>
            ))}
          </select>

          <select
            className="routes-toolbar__select"
            value={providerFilter}
            onChange={(e) => setProviderFilter(e.target.value)}
          >
            <option value="all">Все провайдеры</option>
            {providerOptions.map((provider) => (
              <option key={provider} value={provider}>
                {provider}
              </option>
            ))}
          </select>

          <select
            className="routes-toolbar__select"
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
          >
            <option value={10}>10 строк</option>
            <option value={20}>20 строк</option>
            <option value={50}>50 строк</option>
          </select>

          <button type="submit" className="admin-button">
            Найти
          </button>

          <button
            type="button"
            className="admin-button-secondary"
            onClick={() => {
              setSearch('');
              setStatusFilter('all');
              setMethodFilter('all');
              setProviderFilter('all');
              setCurrentPage(1);
              loadPayments('');
            }}
          >
            Сбросить
          </button>
        </div>
      </form>

      {(error || success) && (
        <div style={{ marginBottom: '16px' }}>
          {error && <div className="message message--error">{error}</div>}
          {success && <div className="message message--success">{success}</div>}
        </div>
      )}

      <section className="admin-form-card">
        <div className="admin-section-header">
          <div>
            <h2>
              {editingId
                ? `Редактирование платежа #${editingId}`
                : 'Рабочая карточка платежа'}
            </h2>
            <p>
              {editingId
                ? 'Измените допустимые поля выбранного платежа и сохраните изменения.'
                : 'Выберите платёж в таблице ниже, чтобы открыть форму редактирования.'}
            </p>
          </div>

          {selectedPayment && (
            <div className="payment-summary-chip">
              <span>Статус платежа</span>
              <strong>{selectedStatusMeta.label}</strong>
            </div>
          )}
        </div>

        {selectedPayment && (
          <div className="admin-form-grid" style={{ marginBottom: '20px' }}>
            <div className="admin-field">
              <label>ID платежа</label>
              <input value={selectedPayment.id ?? ''} disabled />
            </div>

            <div className="admin-field">
              <label>Заказ</label>
              <input value={buildOrderLabel(selectedPayment)} disabled />
            </div>

            <div className="admin-field">
              <label>Способ оплаты</label>
              <input value={selectedPayment.payment_method || '—'} disabled />
            </div>

            <div className="admin-field">
              <label>Сумма</label>
              <input
                value={formatMoney(
                  selectedPayment.amount,
                  selectedPayment.currency_code || 'XOF'
                )}
                disabled
              />
            </div>

            <div className="admin-field">
              <label>Текущий статус</label>
              <div style={{ paddingTop: '10px' }}>
                <span className={selectedStatusMeta.className}>
                  {selectedStatusMeta.label}
                </span>
              </div>
            </div>

            <div className="admin-field">
              <label>Дата оплаты</label>
              <input value={formatDateTime(selectedPayment.payment_date_at)} disabled />
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="admin-form-grid">
            <div className="admin-field">
              <label>Transaction ID</label>
              <input
                name="transaction_id"
                value={formData.transaction_id}
                onChange={handleChange}
                disabled={!editingId}
                placeholder="Например: TRX-2026-0001"
              />
            </div>

            <div className="admin-field">
              <label>Статус</label>
              <select
                name="payment_status"
                value={formData.payment_status}
                onChange={handleChange}
                disabled={!editingId}
              >
                <option value="pending">Ожидает</option>
                <option value="paid">Оплачен</option>
                <option value="failed">Ошибка</option>
                <option value="cancelled">Отменён</option>
                <option value="refunded">Возвращён</option>
              </select>
            </div>

            <div className="admin-field">
              <label>Дата оплаты</label>
              <input
                type="datetime-local"
                name="payment_date_at"
                value={formData.payment_date_at}
                onChange={handleChange}
                disabled={!editingId}
              />
            </div>

            <div className="admin-field">
              <label>Провайдер</label>
              <input
                name="provider_name"
                value={formData.provider_name}
                onChange={handleChange}
                disabled={!editingId}
                placeholder="Например: VISA, Stripe, Orange Money"
              />
            </div>

            <div className="admin-field" style={{ gridColumn: 'span 2' }}>
              <label>Ответ провайдера</label>
              <textarea
                name="provider_response"
                value={formData.provider_response}
                onChange={handleChange}
                disabled={!editingId}
                rows="4"
                placeholder="Служебный ответ платёжного провайдера или комментарий оператора"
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
              onClick={() => resetForm()}
            >
              {editingId ? 'Сбросить редактирование' : 'Очистить выбор'}
            </button>
          </div>
        </form>
      </section>

      <section className="admin-table-card">
        <div className="admin-section-header">
          <div>
            <h2>Список платежей</h2>
            <p>
              Показано {paginatedItems.length} из {sortedItems.length}. Всего в
              системе: {items.length}.
            </p>
          </div>

          <div className="payment-sort-summary">
            Сортировка: <strong>{sortBy}</strong> {sortDir === 'asc' ? '↑' : '↓'}
          </div>
        </div>

        {loading ? (
          <div className="empty-state">Загрузка данных...</div>
        ) : sortedItems.length === 0 ? (
          <div className="empty-state">Нет данных для отображения</div>
        ) : (
          <>
            <div className="admin-table-wrapper">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{renderSortHeader('id', 'ID')}</th>
                    <th>{renderSortHeader('order', 'Заказ')}</th>
                    <th>{renderSortHeader('method', 'Метод')}</th>
                    <th>{renderSortHeader('amount', 'Сумма')}</th>
                    <th>{renderSortHeader('transaction_id', 'Transaction ID')}</th>
                    <th>{renderSortHeader('status', 'Статус')}</th>
                    <th>{renderSortHeader('payment_date_at', 'Дата оплаты')}</th>
                    <th>{renderSortHeader('provider', 'Провайдер')}</th>
                    <th>Действия</th>
                  </tr>
                </thead>

                <tbody>
                  {paginatedItems.map((item) => {
                    const statusMeta = getPaymentStatusMeta(item.payment_status);
                    const isSelected = Number(editingId) === Number(item.id);

                    return (
                      <tr
                        key={item.id}
                        className={isSelected ? 'admin-table-row--selected' : ''}
                      >
                        <td>{item.id}</td>

                        <td>
                          <strong>{buildOrderLabel(item)}</strong>
                        </td>

                        <td>{item.payment_method || '—'}</td>

                        <td>
                          <strong>{formatMoney(item.amount, item.currency_code)}</strong>
                        </td>

                        <td>
                          <span className="payment-transaction-cell">
                            {item.transaction_id || '—'}
                          </span>
                        </td>

                        <td>
                          <span className={statusMeta.className}>
                            {statusMeta.label}
                          </span>
                        </td>

                        <td>{formatDateTime(item.payment_date_at)}</td>

                        <td>{item.provider_name || '—'}</td>

                        <td>
                          <div className="admin-actions">
                            <button
                              type="button"
                              className="admin-icon-button"
                              onClick={() => handleEdit(item)}
                              title="Редактировать"
                            >
                              ✏️
                            </button>

                            <button
                              type="button"
                              className="admin-icon-button delete"
                              onClick={() => handleDelete(item.id)}
                              disabled={deletingId === item.id}
                              title="Удалить"
                            >
                              {deletingId === item.id ? '…' : '🗑️'}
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
                Страница {currentPage} из {totalPages}
              </div>

              <div className="admin-pagination__controls">
                <button
                  type="button"
                  className="admin-pagination__btn"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                >
                  Назад
                </button>

                <button
                  type="button"
                  className="admin-pagination__btn"
                  disabled={currentPage >= totalPages}
                  onClick={() =>
                    setCurrentPage((prev) => Math.min(totalPages, prev + 1))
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

export default PaymentsManagement;