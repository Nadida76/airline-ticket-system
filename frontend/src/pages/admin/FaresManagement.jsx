import { useEffect, useMemo, useState } from 'react';
import {
  createFare,
  deleteFare,
  fetchAdminFlights,
  fetchFares,
  fetchServiceClasses,
  updateFare,
} from '../../api/client';
import './Management.css';

const DEFAULT_PAGE_SIZE = 10;

const initialForm = {
  flight_id: '',
  class_id: '',
  price: '',
  currency_code: 'XOF',
  included_baggage_kg: 0,
  exchange_allowed: false,
  refund_allowed: false,
  fare_rules: '',
};

const normalizeCodePart = (value, fallback) => {
  const raw = String(value || '').trim().toUpperCase();
  const cleaned = raw.replace(/[^A-Z0-9]+/g, '');
  return cleaned || fallback;
};

const buildFareCodePreview = (flight, serviceClass) => {
  if (!flight || !serviceClass) return 'Будет сгенерирован автоматически';

  const flightPart = normalizeCodePart(flight.flight_number, `FL${flight.id}`);
  const classPart = normalizeCodePart(
    serviceClass.class_code || serviceClass.class_name,
    `CL${serviceClass.id}`
  );

  return `FR-${flightPart}-${classPart}`.slice(0, 30);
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

const getComparableString = (value) => String(value || '').toLowerCase();

const FaresManagement = () => {
  const [items, setItems] = useState([]);
  const [flights, setFlights] = useState([]);
  const [serviceClasses, setServiceClasses] = useState([]);

  const [search, setSearch] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState('all');
  const [classFilter, setClassFilter] = useState('all');
  const [rulesFilter, setRulesFilter] = useState('all');

  const [sortBy, setSortBy] = useState('id');
  const [sortDir, setSortDir] = useState('desc');

  const [editingId, setEditingId] = useState(null);
  const [selectedFare, setSelectedFare] = useState(null);

  const [formData, setFormData] = useState(initialForm);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  const loadData = async () => {
    try {
      setLoading(true);
      setError('');

      const [faresData, flightsData, classesData] = await Promise.all([
        fetchFares(),
        fetchAdminFlights(),
        fetchServiceClasses(),
      ]);

      setItems(Array.isArray(faresData) ? faresData : []);
      setFlights(Array.isArray(flightsData) ? flightsData : []);
      setServiceClasses(Array.isArray(classesData) ? classesData : []);
    } catch (err) {
      setError(err.message || 'Не удалось загрузить тарифы');
      setItems([]);
      setFlights([]);
      setServiceClasses([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const flightMap = useMemo(
    () => new Map(flights.map((item) => [Number(item.id), item])),
    [flights]
  );

  const classMap = useMemo(
    () => new Map(serviceClasses.map((item) => [Number(item.id), item])),
    [serviceClasses]
  );

  const selectedFlight = useMemo(
    () => flightMap.get(Number(formData.flight_id)) || null,
    [flightMap, formData.flight_id]
  );

  const selectedClass = useMemo(
    () => classMap.get(Number(formData.class_id)) || null,
    [classMap, formData.class_id]
  );

  const fareCodePreview = useMemo(
    () => buildFareCodePreview(selectedFlight, selectedClass),
    [selectedFlight, selectedClass]
  );

  const flightLabel = (flightId) => {
    const flight = flightMap.get(Number(flightId));
    if (!flight) return `#${flightId}`;

    const route = `${flight.departure_city || '—'} → ${flight.arrival_city || '—'}`;
    const number = flight.flight_number || `#${flight.id}`;

    return `${number} • ${route}`;
  };

  const flightFullLabel = (flightId) => {
    const flight = flightMap.get(Number(flightId));
    if (!flight) return `#${flightId}`;

    const route = `${flight.departure_city || '—'} → ${flight.arrival_city || '—'}`;
    const number = flight.flight_number || `#${flight.id}`;
    const date = flight.departure_datetime
      ? ` • ${formatDateTime(flight.departure_datetime)}`
      : '';

    return `${number} • ${route}${date}`;
  };

  const classLabel = (classId) => {
    const serviceClass = classMap.get(Number(classId));
    if (!serviceClass) return `#${classId}`;

    if (serviceClass.class_code) {
      return `${serviceClass.class_code} • ${serviceClass.class_name}`;
    }

    return serviceClass.class_name || `#${classId}`;
  };

  const getFareFlightText = (item) =>
    item.flight_number || flightLabel(item.flight_id);

  const getFareClassText = (item) => {
    if (item.class_code) {
      return `${item.class_code} • ${item.class_name || classLabel(item.class_id)}`;
    }

    return item.class_name || classLabel(item.class_id);
  };

  const currencyOptions = useMemo(() => {
    const values = new Set();

    items.forEach((item) => {
      if (item.currency_code) values.add(String(item.currency_code).toUpperCase());
    });

    return Array.from(values).sort((a, b) => a.localeCompare(b));
  }, [items]);

  const stats = useMemo(() => {
    const total = items.length;
    const refundable = items.filter((item) => item.refund_allowed).length;
    const exchangeable = items.filter((item) => item.exchange_allowed).length;

    const prices = items
      .map((item) => Number(item.price))
      .filter((price) => Number.isFinite(price) && price > 0);

    const averagePrice =
      prices.length > 0
        ? prices.reduce((sum, value) => sum + value, 0) / prices.length
        : 0;

    return {
      total,
      refundable,
      exchangeable,
      averagePrice,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();

    return items.filter((item) => {
      const flightText = getFareFlightText(item);
      const classText = getFareClassText(item);

      const matchesSearch = q
        ? [
            item.id,
            item.fare_code,
            flightText,
            classText,
            item.currency_code,
            item.fare_rules,
            item.price,
            item.included_baggage_kg,
          ]
            .filter((value) => value !== null && value !== undefined)
            .join(' ')
            .toLowerCase()
            .includes(q)
        : true;

      const matchesCurrency =
        currencyFilter === 'all' ||
        String(item.currency_code || '').toUpperCase() === currencyFilter;

      const matchesClass =
        classFilter === 'all' ||
        Number(item.class_id) === Number(classFilter);

      const matchesRules =
        rulesFilter === 'all' ||
        (rulesFilter === 'refundable' && item.refund_allowed) ||
        (rulesFilter === 'non_refundable' && !item.refund_allowed) ||
        (rulesFilter === 'exchangeable' && item.exchange_allowed) ||
        (rulesFilter === 'non_exchangeable' && !item.exchange_allowed);

      return matchesSearch && matchesCurrency && matchesClass && matchesRules;
    });
  }, [
    items,
    search,
    currencyFilter,
    classFilter,
    rulesFilter,
    flightMap,
    classMap,
  ]);

  const sortedItems = useMemo(() => {
    const next = [...filteredItems];

    const getSortValue = (item) => {
      switch (sortBy) {
        case 'id':
          return Number(item.id || 0);

        case 'fare_code':
          return getComparableString(item.fare_code);

        case 'flight':
          return getComparableString(getFareFlightText(item));

        case 'class':
          return getComparableString(getFareClassText(item));

        case 'price':
          return Number(item.price || 0);

        case 'currency_code':
          return getComparableString(item.currency_code);

        case 'included_baggage_kg':
          return Number(item.included_baggage_kg || 0);

        case 'exchange_allowed':
          return item.exchange_allowed ? 1 : 0;

        case 'refund_allowed':
          return item.refund_allowed ? 1 : 0;

        default:
          return getComparableString(item.fare_code);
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
  }, [search, currencyFilter, classFilter, rulesFilter, sortBy, sortDir, pageSize]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const clearMessages = () => {
    setError('');
    setSuccess('');
  };

  const resetForm = ({ keepMessages = false } = {}) => {
    setEditingId(null);
    setSelectedFare(null);
    setFormData(initialForm);

    if (!keepMessages) {
      clearMessages();
    }
  };

  const handleSort = (field) => {
    setSortBy((prevField) => {
      if (prevField === field) {
        setSortDir((prevDir) => (prevDir === 'asc' ? 'desc' : 'asc'));
        return prevField;
      }

      setSortDir(field === 'id' || field === 'price' ? 'desc' : 'asc');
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
    const { name, value, type, checked } = e.target;

    setFormData((prev) => ({
      ...prev,
      [name]:
        type === 'checkbox'
          ? checked
          : ['flight_id', 'class_id', 'included_baggage_kg'].includes(name)
          ? value === ''
            ? ''
            : Number(value)
          : name === 'currency_code'
          ? String(value || '').toUpperCase()
          : value,
    }));
  };

  const validateForm = () => {
    if (!formData.flight_id) return 'Выберите рейс';
    if (!formData.class_id) return 'Выберите класс обслуживания';

    if (formData.price === '' || Number(formData.price) <= 0) {
      return 'Цена должна быть больше 0';
    }

    if (
      !formData.currency_code ||
      String(formData.currency_code).trim().length !== 3
    ) {
      return 'Код валюты должен содержать 3 символа';
    }

    if (Number(formData.included_baggage_kg) < 0) {
      return 'Включённый багаж не может быть отрицательным';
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
        flight_id: Number(formData.flight_id),
        class_id: Number(formData.class_id),
        price: Number(formData.price),
        currency_code: String(formData.currency_code).trim().toUpperCase(),
        included_baggage_kg: Number(formData.included_baggage_kg || 0),
        exchange_allowed: Boolean(formData.exchange_allowed),
        refund_allowed: Boolean(formData.refund_allowed),
        fare_rules: formData.fare_rules?.trim() || null,
      };

      if (editingId) {
        await updateFare(editingId, payload);
        await loadData();
        resetForm({ keepMessages: true });
        setSuccess('Тариф успешно обновлён');
      } else {
        await createFare(payload);
        await loadData();
        resetForm({ keepMessages: true });
        setSuccess('Тариф успешно создан. Код тарифа сгенерирован автоматически');
      }
    } catch (err) {
      setError(err.message || 'Не удалось сохранить тариф');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = (item) => {
    setEditingId(item.id);
    setSelectedFare(item);

    setFormData({
      flight_id: item.flight_id ?? '',
      class_id: item.class_id ?? '',
      price: item.price ?? '',
      currency_code: item.currency_code || 'XOF',
      included_baggage_kg: item.included_baggage_kg ?? 0,
      exchange_allowed: Boolean(item.exchange_allowed),
      refund_allowed: Boolean(item.refund_allowed),
      fare_rules: item.fare_rules || '',
    });

    clearMessages();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id) => {
    const target = items.find((item) => Number(item.id) === Number(id));

    const confirmText = target?.fare_code
      ? `Удалить тариф ${target.fare_code}?`
      : 'Удалить тариф?';

    if (!window.confirm(confirmText)) return;

    try {
      setDeletingId(id);
      clearMessages();

      await deleteFare(id);

      setItems((prev) => prev.filter((item) => Number(item.id) !== Number(id)));

      if (Number(editingId) === Number(id)) {
        resetForm({ keepMessages: true });
      }

      setSuccess('Тариф успешно удалён');
    } catch (err) {
      setError(err.message || 'Не удалось удалить тариф');
    } finally {
      setDeletingId(null);
    }
  };

  const renderBooleanBadge = (value, positiveText = 'Да', negativeText = 'Нет') => (
    <span
      className={
        value
          ? 'flight-status-badge flight-status-badge--arrived'
          : 'flight-status-badge flight-status-badge--cancelled'
      }
    >
      {value ? positiveText : negativeText}
    </span>
  );

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <div>
          <span className="admin-page-badge">Fare Control</span>
          <h1>Управление тарифами</h1>
          <p>
            Создание и сопровождение тарифов по рейсам, классам обслуживания,
            багажу, правилам обмена и возврата.
          </p>
        </div>

        <button
          type="button"
          className="admin-button-secondary"
          onClick={loadData}
          disabled={loading}
        >
          {loading ? 'Обновление...' : 'Обновить данные'}
        </button>
      </div>

      <section className="admin-stats-grid">
        <article className="stat-card">
          <div>
            <span>Всего тарифов</span>
            <strong>{stats.total}</strong>
          </div>
        </article>

        <article className="stat-card">
          <div>
            <span>Средняя цена</span>
            <strong>{formatMoney(stats.averagePrice, currencyOptions[0] || 'XOF')}</strong>
          </div>
        </article>

        <article className="stat-card">
          <div>
            <span>С возвратом</span>
            <strong>{stats.refundable}</strong>
          </div>
        </article>

        <article className="stat-card">
          <div>
            <span>С обменом</span>
            <strong>{stats.exchangeable}</strong>
          </div>
        </article>
      </section>

      <form
        className="admin-toolbar"
        onSubmit={(e) => {
          e.preventDefault();
          setCurrentPage(1);
        }}
      >
        <div className="admin-toolbar-left">
          <input
            type="text"
            placeholder="Поиск по коду тарифа, рейсу, классу, валюте, правилам"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="admin-toolbar-actions">
          <select
            className="routes-toolbar__select"
            value={currencyFilter}
            onChange={(e) => setCurrencyFilter(e.target.value)}
          >
            <option value="all">Все валюты</option>
            {currencyOptions.map((currency) => (
              <option key={currency} value={currency}>
                {currency}
              </option>
            ))}
          </select>

          <select
            className="routes-toolbar__select"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value)}
          >
            <option value="all">Все классы</option>
            {serviceClasses.map((item) => (
              <option key={item.id} value={item.id}>
                {classLabel(item.id)}
              </option>
            ))}
          </select>

          <select
            className="routes-toolbar__select"
            value={rulesFilter}
            onChange={(e) => setRulesFilter(e.target.value)}
          >
            <option value="all">Все правила</option>
            <option value="refundable">Возврат разрешён</option>
            <option value="non_refundable">Возврат запрещён</option>
            <option value="exchangeable">Обмен разрешён</option>
            <option value="non_exchangeable">Обмен запрещён</option>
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

          <button
            type="button"
            className="admin-button-secondary"
            onClick={() => resetForm()}
          >
            {editingId ? 'Создать новый тариф' : 'Очистить форму'}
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
                ? `Редактирование тарифа #${editingId}`
                : 'Создание тарифа'}
            </h2>
            <p>
              {editingId
                ? 'Измените параметры тарифа и сохраните изменения.'
                : 'Заполните форму, чтобы добавить новый тариф. Код будет создан автоматически по рейсу и классу.'}
            </p>
          </div>

          <div className="fare-preview-chip">
            <span>Код тарифа</span>
            <strong>{editingId ? selectedFare?.fare_code || '—' : fareCodePreview}</strong>
          </div>
        </div>

        {selectedFare && (
          <div className="admin-form-grid" style={{ marginBottom: '20px' }}>
            <div className="admin-field">
              <label>ID тарифа</label>
              <input value={selectedFare.id ?? ''} disabled />
            </div>

            <div className="admin-field">
              <label>Код тарифа</label>
              <input value={selectedFare.fare_code || '—'} disabled />
            </div>

            <div className="admin-field">
              <label>Рейс</label>
              <input
                value={selectedFare.flight_number || flightLabel(selectedFare.flight_id)}
                disabled
              />
            </div>

            <div className="admin-field">
              <label>Класс</label>
              <input
                value={selectedFare.class_name || classLabel(selectedFare.class_id)}
                disabled
              />
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="admin-form-grid">
            <div className="admin-field">
              <label>Рейс</label>
              <select
                name="flight_id"
                value={formData.flight_id}
                onChange={handleChange}
                required
              >
                <option value="">Выберите рейс</option>
                {flights.map((item) => (
                  <option key={item.id} value={item.id}>
                    {flightFullLabel(item.id)}
                  </option>
                ))}
              </select>
            </div>

            <div className="admin-field">
              <label>Класс обслуживания</label>
              <select
                name="class_id"
                value={formData.class_id}
                onChange={handleChange}
                required
              >
                <option value="">Выберите класс</option>
                {serviceClasses.map((item) => (
                  <option key={item.id} value={item.id}>
                    {classLabel(item.id)}
                  </option>
                ))}
              </select>
            </div>

            <div className="admin-field">
              <label>Цена</label>
              <input
                type="number"
                min="0"
                step="0.01"
                name="price"
                value={formData.price}
                onChange={handleChange}
                placeholder="Например: 125000"
                required
              />
            </div>

            <div className="admin-field">
              <label>Валюта</label>
              <input
                type="text"
                maxLength="3"
                name="currency_code"
                value={formData.currency_code}
                onChange={handleChange}
                placeholder="XOF"
                required
                readOnly
              />
            </div>

            <div className="admin-field">
              <label>Включённый багаж, кг</label>
              <input
                type="number"
                min="0"
                step="1"
                name="included_baggage_kg"
                value={formData.included_baggage_kg}
                onChange={handleChange}
                required
              />
            </div>

            <div className="admin-field">
              <label>Параметры тарифа</label>

              <div className="fare-toggle-grid">
                <label className="fare-toggle-card">
                  <input
                    type="checkbox"
                    name="exchange_allowed"
                    checked={formData.exchange_allowed}
                    onChange={handleChange}
                  />
                  <span>
                    <strong>Обмен</strong>
                    <small>Разрешить изменение билета</small>
                  </span>
                </label>

                <label className="fare-toggle-card">
                  <input
                    type="checkbox"
                    name="refund_allowed"
                    checked={formData.refund_allowed}
                    onChange={handleChange}
                  />
                  <span>
                    <strong>Возврат</strong>
                    <small>Разрешить возврат средств</small>
                  </span>
                </label>
              </div>
            </div>

            <div className="admin-field" style={{ gridColumn: 'span 2' }}>
              <label>Правила тарифа</label>
              <textarea
                name="fare_rules"
                value={formData.fare_rules}
                onChange={handleChange}
                rows="4"
                placeholder="Например: возврат запрещён, обмен разрешён со штрафом, багаж 23 кг включён..."
              />
            </div>
          </div>

          <div className="admin-form-actions">
            <button type="submit" className="admin-button" disabled={saving}>
              {saving
                ? 'Сохранение...'
                : editingId
                ? 'Сохранить изменения'
                : 'Создать тариф'}
            </button>

            <button
              type="button"
              className="admin-button-secondary"
              onClick={() => resetForm()}
            >
              Отмена
            </button>
          </div>
        </form>
      </section>

      <section className="admin-table-card">
        <div className="admin-section-header">
          <div>
            <h2>Список тарифов</h2>
            <p>
              Показано {paginatedItems.length} из {sortedItems.length}. Всего в системе:{' '}
              {items.length}.
            </p>
          </div>

          <div className="fare-sort-summary">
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
                    <th>{renderSortHeader('fare_code', 'Код тарифа')}</th>
                    <th>{renderSortHeader('flight', 'Рейс')}</th>
                    <th>{renderSortHeader('class', 'Класс')}</th>
                    <th>{renderSortHeader('price', 'Цена')}</th>
                    <th>{renderSortHeader('currency_code', 'Валюта')}</th>
                    <th>{renderSortHeader('included_baggage_kg', 'Багаж')}</th>
                    <th>{renderSortHeader('exchange_allowed', 'Обмен')}</th>
                    <th>{renderSortHeader('refund_allowed', 'Возврат')}</th>
                    <th>Действия</th>
                  </tr>
                </thead>

                <tbody>
                  {paginatedItems.map((item) => {
                    const isSelected = Number(editingId) === Number(item.id);

                    return (
                      <tr
                        key={item.id}
                        className={isSelected ? 'admin-table-row--selected' : ''}
                      >
                        <td>{item.id}</td>

                        <td>
                          <div className="fare-code-cell">
                            <strong>{item.fare_code || '—'}</strong>
                            {isSelected && <span>редактируется</span>}
                          </div>
                        </td>

                        <td>{item.flight_number || flightLabel(item.flight_id)}</td>

                        <td>{getFareClassText(item)}</td>

                        <td>
                          <strong>{formatMoney(item.price, item.currency_code)}</strong>
                        </td>

                        <td>{item.currency_code || '—'}</td>

                        <td>{Number(item.included_baggage_kg || 0)} кг</td>

                        <td>{renderBooleanBadge(item.exchange_allowed)}</td>

                        <td>{renderBooleanBadge(item.refund_allowed)}</td>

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

export default FaresManagement;