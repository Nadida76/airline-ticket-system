import { useEffect, useMemo, useState } from 'react';
import {
  createAirline,
  deleteAirline,
  fetchAirlines,
  updateAirline,
} from '../../api/client';
import './Management.css';

const DEFAULT_PAGE_SIZE = 10;

const initialCreateForm = {
  airline_name: '',
  iata_code: '',
  icao_code: '',
  country: '',
  contact_phone: '',
  contact_email: '',
};

const initialEditForm = {
  airline_name: '',
  iata_code: '',
  icao_code: '',
  country: '',
  contact_phone: '',
  contact_email: '',
  status: 'active',
};

const STATUS_META = {
  active: {
    label: 'Активна',
    className: 'flight-status-badge flight-status-badge--arrived',
  },
  inactive: {
    label: 'Неактивна',
    className: 'flight-status-badge flight-status-badge--cancelled',
  },
};

const AIRLINE_REFERENCE_OPTIONS = [
  {
    airline_name: 'TAP Air Portugal',
    iata_code: 'TP',
    icao_code: 'TAP',
    country: 'Portugal',
  },
  {
    airline_name: 'Royal Air Maroc',
    iata_code: 'AT',
    icao_code: 'RAM',
    country: 'Morocco',
  },
  {
    airline_name: 'Air Senegal',
    iata_code: 'HC',
    icao_code: 'SZN',
    country: 'Senegal',
  },
  {
    airline_name: 'ASKY Airlines',
    iata_code: 'KP',
    icao_code: 'SKK',
    country: 'Togo',
  },
  {
    airline_name: "Air Côte d'Ivoire",
    iata_code: 'HF',
    icao_code: 'VRE',
    country: "Côte d'Ivoire",
  },
  {
    airline_name: 'Cabo Verde Airlines',
    iata_code: 'VR',
    icao_code: 'TCV',
    country: 'Cabo Verde',
  },
  {
    airline_name: 'Air France',
    iata_code: 'AF',
    icao_code: 'AFR',
    country: 'France',
  },
  {
    airline_name: 'Brussels Airlines',
    iata_code: 'SN',
    icao_code: 'BEL',
    country: 'Belgium',
  },
  {
    airline_name: 'Turkish Airlines',
    iata_code: 'TK',
    icao_code: 'THY',
    country: 'Turkey',
  },
  {
    airline_name: 'Ethiopian Airlines',
    iata_code: 'ET',
    icao_code: 'ETH',
    country: 'Ethiopia',
  },
];

const buildEmailFromAirlineName = (airlineName) => {
  const slug = String(airlineName || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 40);

  if (!slug) return '';

  return `support@${slug}.com`;
};

const shouldAutofillEmail = (currentEmail, previousAirlineName) => {
  if (!currentEmail) return true;

  const previousAutoEmail = buildEmailFromAirlineName(previousAirlineName);

  return currentEmail === previousAutoEmail;
};

const applyAirlineReferenceSelection = (form, fieldName, value) => {
  const next = {
    ...form,
    [fieldName]: value,
  };

  if (fieldName === 'country') {
    const iataIsValid =
      !form.iata_code ||
      AIRLINE_REFERENCE_OPTIONS.some(
        (item) => item.country === value && item.iata_code === form.iata_code
      );

    const icaoIsValid =
      !form.icao_code ||
      AIRLINE_REFERENCE_OPTIONS.some(
        (item) => item.country === value && item.icao_code === form.icao_code
      );

    return {
      ...next,
      iata_code: iataIsValid ? form.iata_code : '',
      icao_code: icaoIsValid ? form.icao_code : '',
    };
  }

  const reference = AIRLINE_REFERENCE_OPTIONS.find(
    (item) => item[fieldName] === value
  );

  if (!reference) return next;

  const canAutofillEmail = shouldAutofillEmail(
    form.contact_email,
    form.airline_name
  );

  return {
    ...next,
    airline_name: form.airline_name || reference.airline_name,
    iata_code: reference.iata_code,
    icao_code: reference.icao_code,
    country: reference.country,
    contact_email: canAutofillEmail
      ? buildEmailFromAirlineName(reference.airline_name)
      : form.contact_email,
  };
};

const getReferenceOptionsByCountry = (country) => {
  if (!country) return AIRLINE_REFERENCE_OPTIONS;

  return AIRLINE_REFERENCE_OPTIONS.filter(
    (item) => item.country === country
  );
};

const normalizeAirlineItems = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.results)) return data.results;
  return [];
};

const normalizeCode = (value, maxLength) =>
  String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, maxLength);

const normalizeText = (value) => String(value || '').trim();

const getStatusMeta = (status) =>
  STATUS_META[String(status || '').toLowerCase()] || {
    label: status || '—',
    className: 'flight-status-badge',
  };

const getComparableString = (value) => String(value || '').toLowerCase();

const AirlinesManagement = () => {
  const [items, setItems] = useState([]);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [countryFilter, setCountryFilter] = useState('all');

  const [sortBy, setSortBy] = useState('id');
  const [sortDir, setSortDir] = useState('desc');

  const [editingId, setEditingId] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);

  const [createForm, setCreateForm] = useState(initialCreateForm);
  const [editForm, setEditForm] = useState(initialEditForm);
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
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

  const loadItems = async (searchValue = '') => {
    try {
      setLoading(true);
      setError('');

      const data = await fetchAirlines(searchValue);
      setItems(normalizeAirlineItems(data));
    } catch (err) {
      setError(err.message || 'Не удалось загрузить авиакомпании');
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadItems();
  }, []);

  const countryOptions = useMemo(() => {
    const values = new Set();

    AIRLINE_REFERENCE_OPTIONS.forEach((item) => {
      if (item.country) values.add(item.country);
    });

    items.forEach((item) => {
      if (item.country) values.add(String(item.country));
    });

    return Array.from(values).sort((a, b) => a.localeCompare(b, 'ru'));
  }, [items]);

  const stats = useMemo(() => {
    const total = items.length;
    const active = items.filter(
      (item) => String(item.status || '').toLowerCase() === 'active'
    ).length;
    const inactive = items.filter(
      (item) => String(item.status || '').toLowerCase() === 'inactive'
    ).length;
    const countries = new Set(
      items.map((item) => item.country).filter(Boolean)
    ).size;

    return {
      total,
      active,
      inactive,
      countries,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();

    return items.filter((item) => {
      const status = String(item.status || '').toLowerCase();
      const country = String(item.country || '');

      const matchesSearch = q
        ? [
            item.id,
            item.airline_name,
            item.iata_code,
            item.icao_code,
            item.country,
            item.contact_phone,
            item.contact_email,
            item.status,
          ]
            .filter((value) => value !== null && value !== undefined)
            .join(' ')
            .toLowerCase()
            .includes(q)
        : true;

      const matchesStatus =
        statusFilter === 'all' || status === statusFilter;

      const matchesCountry =
        countryFilter === 'all' || country === countryFilter;

      return matchesSearch && matchesStatus && matchesCountry;
    });
  }, [items, search, statusFilter, countryFilter]);

  const sortedItems = useMemo(() => {
    const next = [...filteredItems];

    const getSortValue = (item) => {
      switch (sortBy) {
        case 'id':
          return Number(item.id || 0);

        case 'airline_name':
          return getComparableString(item.airline_name);

        case 'iata_code':
          return getComparableString(item.iata_code);

        case 'icao_code':
          return getComparableString(item.icao_code);

        case 'country':
          return getComparableString(item.country);

        case 'contact_phone':
          return getComparableString(item.contact_phone);

        case 'contact_email':
          return getComparableString(item.contact_email);

        case 'status':
          return getComparableString(item.status);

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
  }, [search, statusFilter, countryFilter, sortBy, sortDir, pageSize]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const resetEditForm = ({ keepMessages = false } = {}) => {
    setEditingId(null);
    setSelectedItem(null);
    setEditForm(initialEditForm);

    if (!keepMessages) {
      clearMessages();
    }
  };

  const resetCreateForm = ({ keepMessages = false } = {}) => {
    setCreateForm(initialCreateForm);
    setShowCreateForm(false);

    if (!keepMessages) {
      clearMessages();
    }
  };

  const handleToggleCreateForm = () => {
    setShowCreateForm((prev) => {
      const next = !prev;

      if (!next) {
        setCreateForm(initialCreateForm);
      }

      return next;
    });

    resetEditForm({ keepMessages: true });
    clearMessages();
  };

  const handleSearchSubmit = async (e) => {
    e.preventDefault();
    setCurrentPage(1);
    await loadItems(search);
  };

  const handleSort = (field) => {
    setSortBy((prevField) => {
      if (prevField === field) {
        setSortDir((prevDir) => (prevDir === 'asc' ? 'desc' : 'asc'));
        return prevField;
      }

      setSortDir(field === 'id' ? 'desc' : 'asc');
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

  const handleCreateChange = (e) => {
    const { name, value } = e.target;

    if (['iata_code', 'icao_code', 'country'].includes(name)) {
      setCreateForm((prev) =>
        applyAirlineReferenceSelection(prev, name, value)
      );
      return;
    }

    if (name === 'airline_name') {
      setCreateForm((prev) => {
        const canAutofillEmail = shouldAutofillEmail(
          prev.contact_email,
          prev.airline_name
        );

        return {
          ...prev,
          airline_name: value,
          contact_email: canAutofillEmail
            ? buildEmailFromAirlineName(value)
            : prev.contact_email,
        };
      });
      return;
    }

    setCreateForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleEditChange = (e) => {
    const { name, value } = e.target;

    if (['iata_code', 'icao_code', 'country'].includes(name)) {
      setEditForm((prev) =>
        applyAirlineReferenceSelection(prev, name, value)
      );
      return;
    }

    if (name === 'airline_name') {
      setEditForm((prev) => {
        const canAutofillEmail = shouldAutofillEmail(
          prev.contact_email,
          prev.airline_name
        );

        return {
          ...prev,
          airline_name: value,
          contact_email: canAutofillEmail
            ? buildEmailFromAirlineName(value)
            : prev.contact_email,
        };
      });
      return;
    }

    setEditForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleEdit = (item) => {
    setEditingId(item.id);
    setSelectedItem(item);

    setEditForm({
      airline_name: item.airline_name ?? '',
      iata_code: item.iata_code ?? '',
      icao_code: item.icao_code ?? '',
      country: item.country ?? '',
      contact_phone: item.contact_phone ?? '',
      contact_email: item.contact_email ?? '',
      status: item.status ?? 'active',
    });

    setShowCreateForm(false);
    clearMessages();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const validateCreateForm = () => {
    if (!normalizeText(createForm.airline_name)) {
      return 'Укажите название авиакомпании';
    }

    if (createForm.iata_code && createForm.iata_code.length !== 2) {
      return 'IATA код авиакомпании должен содержать 2 символа';
    }

    if (createForm.icao_code && createForm.icao_code.length !== 3) {
      return 'ICAO код авиакомпании должен содержать 3 символа';
    }

    if (
      createForm.contact_email &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(createForm.contact_email)
    ) {
      return 'Введите корректный email';
    }

    return '';
  };

  const validateEditForm = () => {
    if (!editingId) {
      return 'Сначала выберите авиакомпанию из таблицы для редактирования';
    }

    if (!normalizeText(editForm.airline_name)) {
      return 'Укажите название авиакомпании';
    }

    if (editForm.iata_code && editForm.iata_code.length !== 2) {
      return 'IATA код авиакомпании должен содержать 2 символа';
    }

    if (editForm.icao_code && editForm.icao_code.length !== 3) {
      return 'ICAO код авиакомпании должен содержать 3 символа';
    }

    if (
      editForm.contact_email &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(editForm.contact_email)
    ) {
      return 'Введите корректный email';
    }

    return '';
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();

    try {
      setCreating(true);
      clearMessages();

      const validationError = validateCreateForm();

      if (validationError) {
        setError(validationError);
        return;
      }

      const payload = {
        airline_name: createForm.airline_name.trim(),
        iata_code: createForm.iata_code || null,
        icao_code: createForm.icao_code || null,
        country: createForm.country.trim() || null,
        contact_phone: createForm.contact_phone.trim() || null,
        contact_email: createForm.contact_email.trim() || null,
      };

      await createAirline(payload);

      setSuccess('Авиакомпания успешно создана');
      resetCreateForm({ keepMessages: true });
      await loadItems(search);
    } catch (err) {
      setError(err.message || 'Не удалось создать авиакомпанию');
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateSubmit = async (e) => {
    e.preventDefault();

    try {
      setSaving(true);
      clearMessages();

      const validationError = validateEditForm();

      if (validationError) {
        setError(validationError);
        return;
      }

      const payload = {
        airline_name: editForm.airline_name.trim(),
        iata_code: editForm.iata_code || null,
        icao_code: editForm.icao_code || null,
        country: editForm.country.trim() || null,
        contact_phone: editForm.contact_phone.trim() || null,
        contact_email: editForm.contact_email.trim() || null,
        status: editForm.status,
      };

      const updated = await updateAirline(editingId, payload);

      setItems((prev) =>
        prev.map((item) =>
          Number(item.id) === Number(editingId) ? updated : item
        )
      );

      setSelectedItem(updated);
      setSuccess('Авиакомпания успешно обновлена');
      await loadItems(search);
    } catch (err) {
      setError(err.message || 'Не удалось сохранить изменения');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    const target = items.find((item) => Number(item.id) === Number(id));
    const confirmText = target?.airline_name
      ? `Удалить авиакомпанию "${target.airline_name}"?`
      : 'Удалить авиакомпанию?';

    if (!window.confirm(confirmText)) return;

    try {
      setDeletingId(id);
      clearMessages();

      await deleteAirline(id);

      setItems((prev) =>
        prev.filter((item) => Number(item.id) !== Number(id))
      );

      if (Number(editingId) === Number(id)) {
        resetEditForm({ keepMessages: true });
      }

      setSuccess('Авиакомпания успешно удалена');
    } catch (err) {
      setError(err.message || 'Не удалось удалить авиакомпанию');
    } finally {
      setDeletingId(null);
    }
  };

  const selectedStatusMeta = getStatusMeta(selectedItem?.status);

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <div>
          <span className="admin-page-badge">Airline Directory</span>
          <h1>Управление авиакомпаниями</h1>
          <p>
            Справочник авиаперевозчиков: коды IATA/ICAO, страна, контактные
            данные и текущий статус.
          </p>
        </div>

        <button
          type="button"
          className="admin-button-secondary"
          onClick={() => loadItems(search)}
          disabled={loading}
        >
          {loading ? 'Обновление...' : 'Обновить данные'}
        </button>
      </div>

      <section className="admin-stats-grid">
        <article className="stat-card">
          <div>
            <span>Всего авиакомпаний</span>
            <strong>{stats.total}</strong>
          </div>
        </article>

        <article className="stat-card">
          <div>
            <span>Активные</span>
            <strong>{stats.active}</strong>
          </div>
        </article>

        <article className="stat-card">
          <div>
            <span>Неактивные</span>
            <strong>{stats.inactive}</strong>
          </div>
        </article>

        <article className="stat-card">
          <div>
            <span>Стран</span>
            <strong>{stats.countries}</strong>
          </div>
        </article>
      </section>

      <form className="admin-toolbar" onSubmit={handleSearchSubmit}>
        <div className="admin-toolbar-left">
          <input
            type="text"
            placeholder="Поиск по названию, IATA, ICAO, стране, email"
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
            <option value="active">Активные</option>
            <option value="inactive">Неактивные</option>
          </select>

          <select
            className="routes-toolbar__select"
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
          >
            <option value="all">Все страны</option>
            {countryOptions.map((country) => (
              <option key={country} value={country}>
                {country}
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
            className="admin-button"
            onClick={handleToggleCreateForm}
          >
            {showCreateForm ? 'Скрыть форму' : 'Создать авиакомпанию'}
          </button>

          <button
            type="button"
            className="admin-button-secondary"
            onClick={() => {
              setSearch('');
              setStatusFilter('all');
              setCountryFilter('all');
              setCurrentPage(1);
              loadItems('');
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

      {showCreateForm && (
        <section className="admin-form-card">
          <div className="admin-section-header">
            <div>
              <h2>Создание авиакомпании</h2>
              <p>
                Добавьте перевозчика в справочник. Коды будут сохранены в
                верхнем регистре.
              </p>
            </div>
          </div>

          <form onSubmit={handleCreateSubmit}>
            <div className="admin-form-grid">
              <div className="admin-field">
                <label>Название</label>
                <input
                  name="airline_name"
                  value={createForm.airline_name}
                  onChange={handleCreateChange}
                  placeholder="Например: TAP Air Portugal"
                  required
                  readOnly
                />
              </div>

              <div className="admin-field">
                <label>IATA</label>
                <select
                  name="iata_code"
                  value={createForm.iata_code}
                  onChange={handleCreateChange}
                >
                  <option value="">Выберите IATA</option>

                  {getReferenceOptionsByCountry(createForm.country).map((item) => (
                    <option key={`create-iata-${item.iata_code}`} value={item.iata_code}>
                      {item.iata_code} — {item.airline_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="admin-field">
                <label>ICAO</label>
                <select
                  name="icao_code"
                  value={createForm.icao_code}
                  onChange={handleCreateChange}
                >
                  <option value="">Выберите ICAO</option>

                  {getReferenceOptionsByCountry(createForm.country).map((item) => (
                    <option key={`create-icao-${item.icao_code}`} value={item.icao_code}>
                      {item.icao_code} — {item.airline_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="admin-field">
                <label>Страна</label>
                <select
                  name="country"
                  value={createForm.country}
                  onChange={handleCreateChange}
                >
                  <option value="">Выберите страну</option>

                  {countryOptions.map((country) => (
                    <option key={`create-country-${country}`} value={country}>
                      {country}
                    </option>
                  ))}
                </select>
              </div>

              <div className="admin-field">
                <label>Телефон</label>
                <input
                  name="contact_phone"
                  value={createForm.contact_phone}
                  onChange={handleCreateChange}
                  placeholder="+245 ..."
                />
              </div>

              <div className="admin-field">
                <label>Email</label>
                <input
                  type="email"
                  name="contact_email"
                  value={createForm.contact_email}
                  onChange={handleCreateChange}
                  placeholder="support@airline.com"
                />
              </div>
            </div>

            <div className="admin-form-actions">
              <button
                type="submit"
                className="admin-button"
                disabled={creating}
              >
                {creating ? 'Создание...' : 'Создать авиакомпанию'}
              </button>

              <button
                type="button"
                className="admin-button-secondary"
                onClick={() => resetCreateForm()}
              >
                Отмена
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="admin-form-card">
        <div className="admin-section-header">
          <div>
            <h2>
              {editingId
                ? `Редактирование авиакомпании #${editingId}`
                : 'Рабочая карточка авиакомпании'}
            </h2>
            <p>
              {editingId
                ? 'Измените данные авиакомпании и сохраните изменения.'
                : 'Выберите авиакомпанию в таблице ниже, чтобы открыть форму редактирования.'}
            </p>
          </div>

          {selectedItem && (
            <div className="payment-summary-chip">
              <span>Статус</span>
              <strong>{selectedStatusMeta.label}</strong>
            </div>
          )}
        </div>

        {selectedItem && (
          <div className="admin-form-grid" style={{ marginBottom: '20px' }}>
            <div className="admin-field">
              <label>ID</label>
              <input value={selectedItem.id ?? ''} disabled />
            </div>

            <div className="admin-field">
              <label>Текущее название</label>
              <input value={selectedItem.airline_name || '—'} disabled />
            </div>

            <div className="admin-field">
              <label>Текущие коды</label>
              <input
                value={`${selectedItem.iata_code || '—'} / ${
                  selectedItem.icao_code || '—'
                }`}
                disabled
              />
            </div>

            <div className="admin-field">
              <label>Статус</label>
              <div style={{ paddingTop: '10px' }}>
                <span className={selectedStatusMeta.className}>
                  {selectedStatusMeta.label}
                </span>
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleUpdateSubmit}>
          <div className="admin-form-grid">
            <div className="admin-field">
              <label>Название</label>
              <input
                name="airline_name"
                value={editForm.airline_name}
                onChange={handleEditChange}
                disabled={!editingId}
                readOnly
              />
            </div>

            <div className="admin-field">
              <label>IATA</label>
              <select
                name="iata_code"
                value={editForm.iata_code}
                onChange={handleEditChange}
                disabled={!editingId}
              >
                <option value="">Выберите IATA</option>

                {editForm.iata_code &&
                  !AIRLINE_REFERENCE_OPTIONS.some(
                    (item) => item.iata_code === editForm.iata_code
                  ) && (
                    <option value={editForm.iata_code}>
                      {editForm.iata_code} — текущее значение
                    </option>
                  )}

                {getReferenceOptionsByCountry(editForm.country).map((item) => (
                  <option key={`edit-iata-${item.iata_code}`} value={item.iata_code}>
                    {item.iata_code} — {item.airline_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="admin-field">
              <label>ICAO</label>
              <select
                name="icao_code"
                value={editForm.icao_code}
                onChange={handleEditChange}
                disabled={!editingId}
              >
                <option value="">Выберите ICAO</option>

                {editForm.icao_code &&
                  !AIRLINE_REFERENCE_OPTIONS.some(
                    (item) => item.icao_code === editForm.icao_code
                  ) && (
                    <option value={editForm.icao_code}>
                      {editForm.icao_code} — текущее значение
                    </option>
                  )}

                {getReferenceOptionsByCountry(editForm.country).map((item) => (
                  <option key={`edit-icao-${item.icao_code}`} value={item.icao_code}>
                    {item.icao_code} — {item.airline_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="admin-field">
              <label>Страна</label>
              <select
                name="country"
                value={editForm.country}
                onChange={handleEditChange}
                disabled={!editingId}
              >
                <option value="">Выберите страну</option>

                {editForm.country && !countryOptions.includes(editForm.country) && (
                  <option value={editForm.country}>
                    {editForm.country} — текущее значение
                  </option>
                )}

                {countryOptions.map((country) => (
                  <option key={`edit-country-${country}`} value={country}>
                    {country}
                  </option>
                ))}
              </select>
            </div>

            <div className="admin-field">
              <label>Телефон</label>
              <input
                name="contact_phone"
                value={editForm.contact_phone}
                onChange={handleEditChange}
                disabled={!editingId}
              />
            </div>

            <div className="admin-field">
              <label>Email</label>
              <input
                type="email"
                name="contact_email"
                value={editForm.contact_email}
                onChange={handleEditChange}
                disabled={!editingId}
              />
            </div>

            <div className="admin-field">
              <label>Статус</label>
              <select
                name="status"
                value={editForm.status}
                onChange={handleEditChange}
                disabled={!editingId}
              >
                <option value="active">Активна</option>
                <option value="inactive">Неактивна</option>
              </select>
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
              onClick={() => resetEditForm()}
            >
              {editingId ? 'Сбросить редактирование' : 'Очистить выбор'}
            </button>
          </div>
        </form>
      </section>

      <section className="admin-table-card">
        <div className="admin-section-header">
          <div>
            <h2>Список авиакомпаний</h2>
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
                    <th>{renderSortHeader('airline_name', 'Название')}</th>
                    <th>{renderSortHeader('iata_code', 'IATA')}</th>
                    <th>{renderSortHeader('icao_code', 'ICAO')}</th>
                    <th>{renderSortHeader('country', 'Страна')}</th>
                    <th>{renderSortHeader('contact_phone', 'Телефон')}</th>
                    <th>{renderSortHeader('contact_email', 'Email')}</th>
                    <th>{renderSortHeader('status', 'Статус')}</th>
                    <th>Действия</th>
                  </tr>
                </thead>

                <tbody>
                  {paginatedItems.map((item) => {
                    const statusMeta = getStatusMeta(item.status);
                    const isSelected = Number(editingId) === Number(item.id);

                    return (
                      <tr
                        key={item.id}
                        className={isSelected ? 'admin-table-row--selected' : ''}
                      >
                        <td>{item.id}</td>

                        <td>
                          <strong>{item.airline_name || '—'}</strong>
                        </td>

                        <td>{item.iata_code || '—'}</td>
                        <td>{item.icao_code || '—'}</td>
                        <td>{item.country || '—'}</td>
                        <td>{item.contact_phone || '—'}</td>

                        <td>
                          {item.contact_email ? (
                            <a href={`mailto:${item.contact_email}`}>
                              {item.contact_email}
                            </a>
                          ) : (
                            '—'
                          )}
                        </td>

                        <td>
                          <span className={statusMeta.className}>
                            {statusMeta.label}
                          </span>
                        </td>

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
                  onClick={() =>
                    setCurrentPage((prev) => Math.max(1, prev - 1))
                  }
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

export default AirlinesManagement;