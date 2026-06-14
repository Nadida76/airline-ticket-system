import { useEffect, useMemo, useState } from 'react';
import {
  createAirport,
  deleteAirport,
  fetchAirports,
  updateAirport,
} from '../../api/client';
import './Management.css';
import {
  AIRPORT_CATALOG,
} from '../../data/airportCatalog'


const initialCreateForm = {
  airport_name: '',
  city: '',
  country: '',
  iata_code: '',
  icao_code: '',
  timezone_name: '',
  latitude: '',
  longitude: '',
  status: 'active',
};

const initialEditForm = {
  airport_name: '',
  city: '',
  country: '',
  iata_code: '',
  icao_code: '',
  timezone_name: '',
  latitude: '',
  longitude: '',
  status: 'active',
};

const normalizeAirportField = (name, value) => {
  if (name === 'iata_code') {
    return String(value || '')
      .toUpperCase()
      .replace(/[^A-Z]/g, '')
      .slice(0, 3);
  }

  if (name === 'icao_code') {
    return String(value || '')
      .toUpperCase()
      .replace(/[^A-Z]/g, '')
      .slice(0, 4);
  }

  return value;
};

const toNumberOrNull = (value) => {
  if (value === '' || value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const formatCoordinate = (value) => {
  const parsed = toNumberOrNull(value);
  if (parsed === null) return '—';
  return parsed.toFixed(5);
};

const getStatusLabel = (status) => {
  return String(status || '').toLowerCase() === 'inactive' ? 'Неактивен' : 'Активен';
};

const getStatusClass = (status) => {
  return String(status || '').toLowerCase() === 'inactive'
    ? 'route-status-badge route-status-badge--inactive'
    : 'route-status-badge route-status-badge--active';
};

const findCatalogMatch = (airport) => {
  if (!airport) return null;

  return (
    AIRPORT_CATALOG.find(
      (item) =>
        String(item.iata_code || '').toUpperCase() ===
          String(airport.iata_code || '').toUpperCase() ||
        (
          String(item.airport_name || '').trim().toLowerCase() ===
            String(airport.airport_name || '').trim().toLowerCase() &&
          String(item.city || '').trim().toLowerCase() ===
            String(airport.city || '').trim().toLowerCase() &&
          String(item.country || '').trim().toLowerCase() ===
            String(airport.country || '').trim().toLowerCase()
        )
    ) || null
  );
};

const AirportsManagement = () => {
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);

  const [createForm, setCreateForm] = useState(initialCreateForm);
  const [editForm, setEditForm] = useState(initialEditForm);

  const [showCreateForm, setShowCreateForm] = useState(false);

  const [createEntryMode, setCreateEntryMode] = useState('catalog');
  const [editEntryMode, setEditEntryMode] = useState('manual');

  const [createCountry, setCreateCountry] = useState('');
  const [createCity, setCreateCity] = useState('');
  const [createAirportName, setCreateAirportName] = useState('');

  const [editCountry, setEditCountry] = useState('');
  const [editCity, setEditCity] = useState('');
  const [editAirportName, setEditAirportName] = useState('');

  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);

  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('city');

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const clearMessages = () => {
    setError('');
    setSuccess('');
  };

  const loadItems = async (searchValue = '') => {
    try {
      setLoading(true);
      setError('');
      const data = await fetchAirports(searchValue);
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Не удалось загрузить аэропорты');
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadItems();
  }, []);

  const countries = useMemo(() => {
    return [...new Set(AIRPORT_CATALOG.map((item) => item.country))]
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, 'ru'));
  }, []);

  const createCities = useMemo(() => {
    if (!createCountry) return [];
    return [...new Set(
      AIRPORT_CATALOG.filter((item) => item.country === createCountry).map((item) => item.city)
    )]
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, 'ru'));
  }, [createCountry]);

  const createAirports = useMemo(() => {
    if (!createCountry || !createCity) return [];
    return AIRPORT_CATALOG.filter(
      (item) => item.country === createCountry && item.city === createCity
    ).sort((a, b) => a.airport_name.localeCompare(b.airport_name, 'ru'));
  }, [createCountry, createCity]);

  const editCities = useMemo(() => {
    if (!editCountry) return [];
    return [...new Set(
      AIRPORT_CATALOG.filter((item) => item.country === editCountry).map((item) => item.city)
    )]
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b, 'ru'));
  }, [editCountry]);

  const editAirports = useMemo(() => {
    if (!editCountry || !editCity) return [];
    return AIRPORT_CATALOG.filter(
      (item) => item.country === editCountry && item.city === editCity
    ).sort((a, b) => a.airport_name.localeCompare(b.airport_name, 'ru'));
  }, [editCountry, editCity]);

  const filteredItems = useMemo(() => {
    let result = [...items];
    const q = search.trim().toLowerCase();

    if (q) {
      result = result.filter((item) =>
        [
          item.id,
          item.airport_name,
          item.city,
          item.country,
          item.iata_code,
          item.icao_code,
          item.timezone_name,
          item.latitude,
          item.longitude,
          item.status,
        ]
          .join(' ')
          .toLowerCase()
          .includes(q)
      );
    }

    if (statusFilter === 'active') {
      result = result.filter(
        (item) => String(item.status || 'active').toLowerCase() === 'active'
      );
    }

    if (statusFilter === 'inactive') {
      result = result.filter(
        (item) => String(item.status || 'active').toLowerCase() === 'inactive'
      );
    }

    result.sort((a, b) => {
      if (sortBy === 'airport_name') {
        return String(a.airport_name || '').localeCompare(
          String(b.airport_name || ''),
          'ru'
        );
      }

      if (sortBy === 'city') {
        return String(a.city || '').localeCompare(String(b.city || ''), 'ru');
      }

      if (sortBy === 'country') {
        return String(a.country || '').localeCompare(String(b.country || ''), 'ru');
      }

      if (sortBy === 'iata_code') {
        return String(a.iata_code || '').localeCompare(
          String(b.iata_code || ''),
          'ru'
        );
      }

      if (sortBy === 'icao_code') {
        return String(a.icao_code || '').localeCompare(
          String(b.icao_code || ''),
          'ru'
        );
      }

      return 0;
    });

    return result;
  }, [items, search, statusFilter, sortBy]);

  const stats = useMemo(() => {
    const total = items.length;
    const active = items.filter(
      (item) => String(item.status || 'active').toLowerCase() === 'active'
    ).length;
    const inactive = total - active;
    const withCoordinates = items.filter(
      (item) =>
        toNumberOrNull(item.latitude) !== null &&
        toNumberOrNull(item.longitude) !== null
    ).length;

    return {
      total,
      active,
      inactive,
      withCoordinates,
    };
  }, [items]);

  const resetEditForm = () => {
    setEditingId(null);
    setSelectedItem(null);
    setEditForm(initialEditForm);
    setEditEntryMode('manual');
    setEditCountry('');
    setEditCity('');
    setEditAirportName('');
  };

  const resetCreateForm = () => {
    setCreateForm(initialCreateForm);
    setCreateEntryMode('catalog');
    setCreateCountry('');
    setCreateCity('');
    setCreateAirportName('');
    setShowCreateForm(false);
  };

  const handleSearchSubmit = async (e) => {
    e.preventDefault();
    await loadItems(search);
  };

  const handleResetSearch = async () => {
    setSearch('');
    setStatusFilter('all');
    setSortBy('city');
    await loadItems('');
  };

  const validateForm = (form) => {
    if (!String(form.airport_name || '').trim()) return 'Введите название аэропорта';
    if (!String(form.city || '').trim()) return 'Введите город';
    if (!String(form.country || '').trim()) return 'Введите страну';

    const iata = String(form.iata_code || '').trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(iata)) {
      return 'IATA должен содержать ровно 3 латинские буквы';
    }

    const icao = String(form.icao_code || '').trim().toUpperCase();
    if (icao && !/^[A-Z]{4}$/.test(icao)) {
      return 'ICAO должен содержать ровно 4 латинские буквы';
    }

    const latitude = toNumberOrNull(form.latitude);
    if (form.latitude !== '' && (latitude === null || latitude < -90 || latitude > 90)) {
      return 'Широта должна быть в диапазоне от -90 до 90';
    }

    const longitude = toNumberOrNull(form.longitude);
    if (
      form.longitude !== '' &&
      (longitude === null || longitude < -180 || longitude > 180)
    ) {
      return 'Долгота должна быть в диапазоне от -180 до 180';
    }

    return '';
  };

  const handleCreateChange = (e) => {
    const { name, value } = e.target;
    setCreateForm((prev) => ({
      ...prev,
      [name]: normalizeAirportField(name, value),
    }));
  };

  const handleEditChange = (e) => {
    const { name, value } = e.target;
    setEditForm((prev) => ({
      ...prev,
      [name]: normalizeAirportField(name, value),
    }));
  };

  const applyCreateCatalogAirport = (airport) => {
    if (!airport) return;

    setCreateForm((prev) => ({
      ...prev,
      airport_name: airport.airport_name || '',
      city: airport.city || '',
      country: airport.country || '',
      iata_code: airport.iata_code || '',
      icao_code: airport.icao_code || '',
      timezone_name: airport.timezone_name || '',
      latitude: airport.latitude ?? '',
      longitude: airport.longitude ?? '',
    }));
  };

  const applyEditCatalogAirport = (airport) => {
    if (!airport) return;

    setEditForm((prev) => ({
      ...prev,
      airport_name: airport.airport_name || '',
      city: airport.city || '',
      country: airport.country || '',
      iata_code: airport.iata_code || '',
      icao_code: airport.icao_code || '',
      timezone_name: airport.timezone_name || '',
      latitude: airport.latitude ?? '',
      longitude: airport.longitude ?? '',
    }));
  };

  const handleCreateCountryChange = (value) => {
    setCreateCountry(value);
    setCreateCity('');
    setCreateAirportName('');

    setCreateForm((prev) => ({
      ...prev,
      country: value || '',
      city: '',
      airport_name: '',
      iata_code: '',
      icao_code: '',
      timezone_name: '',
      latitude: '',
      longitude: '',
    }));
  };

  const handleCreateCityChange = (value) => {
    setCreateCity(value);
    setCreateAirportName('');

    setCreateForm((prev) => ({
      ...prev,
      city: value || '',
      airport_name: '',
      iata_code: '',
      icao_code: '',
      timezone_name: '',
      latitude: '',
      longitude: '',
    }));
  };

  const handleCreateAirportSelect = (airportName) => {
    setCreateAirportName(airportName);
    const airport = createAirports.find((item) => item.airport_name === airportName);
    applyCreateCatalogAirport(airport);
  };

  const handleEditCountryChange = (value) => {
    setEditCountry(value);
    setEditCity('');
    setEditAirportName('');

    setEditForm((prev) => ({
      ...prev,
      country: value || '',
      city: '',
      airport_name: '',
      iata_code: '',
      icao_code: '',
      timezone_name: '',
      latitude: '',
      longitude: '',
    }));
  };

  const handleEditCityChange = (value) => {
    setEditCity(value);
    setEditAirportName('');

    setEditForm((prev) => ({
      ...prev,
      city: value || '',
      airport_name: '',
      iata_code: '',
      icao_code: '',
      timezone_name: '',
      latitude: '',
      longitude: '',
    }));
  };

  const handleEditAirportSelect = (airportName) => {
    setEditAirportName(airportName);
    const airport = editAirports.find((item) => item.airport_name === airportName);
    applyEditCatalogAirport(airport);
  };

  const handleEdit = (item) => {
    setEditingId(item.id);
    setSelectedItem(item);

    const nextForm = {
      airport_name: item.airport_name ?? '',
      city: item.city ?? '',
      country: item.country ?? '',
      iata_code: item.iata_code ?? '',
      icao_code: item.icao_code ?? '',
      timezone_name: item.timezone_name ?? '',
      latitude: item.latitude ?? '',
      longitude: item.longitude ?? '',
      status: item.status ?? 'active',
    };

    setEditForm(nextForm);

    const matchedCatalogAirport = findCatalogMatch(item);

    if (matchedCatalogAirport) {
      setEditEntryMode('catalog');
      setEditCountry(matchedCatalogAirport.country || '');
      setEditCity(matchedCatalogAirport.city || '');
      setEditAirportName(matchedCatalogAirport.airport_name || '');
    } else {
      setEditEntryMode('manual');
      setEditCountry('');
      setEditCity('');
      setEditAirportName('');
    }

    setShowCreateForm(false);
    clearMessages();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();

    const validationError = validateForm(createForm);
    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      setCreating(true);
      clearMessages();

      const payload = {
        airport_name: String(createForm.airport_name).trim(),
        city: String(createForm.city).trim(),
        country: String(createForm.country).trim(),
        iata_code: String(createForm.iata_code).trim().toUpperCase(),
        icao_code: String(createForm.icao_code || '').trim().toUpperCase() || null,
        timezone_name: String(createForm.timezone_name || '').trim() || null,
        latitude: toNumberOrNull(createForm.latitude),
        longitude: toNumberOrNull(createForm.longitude),
        status: createForm.status || 'active',
      };

      await createAirport(payload);
      setSuccess('Аэропорт успешно создан');
      resetCreateForm();
      await loadItems(search);
    } catch (err) {
      setError(err.message || 'Не удалось создать аэропорт');
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateSubmit = async (e) => {
    e.preventDefault();

    if (!editingId) {
      setError('Сначала выберите аэропорт для редактирования');
      return;
    }

    const validationError = validateForm(editForm);
    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      setSaving(true);
      clearMessages();

      const payload = {
        airport_name: String(editForm.airport_name).trim(),
        city: String(editForm.city).trim(),
        country: String(editForm.country).trim(),
        iata_code: String(editForm.iata_code).trim().toUpperCase(),
        icao_code: String(editForm.icao_code || '').trim().toUpperCase() || null,
        timezone_name: String(editForm.timezone_name || '').trim() || null,
        latitude: toNumberOrNull(editForm.latitude),
        longitude: toNumberOrNull(editForm.longitude),
        status: editForm.status || 'active',
      };

      await updateAirport(editingId, payload);
      setSuccess('Аэропорт успешно обновлён');
      await loadItems(search);
    } catch (err) {
      setError(err.message || 'Не удалось сохранить изменения');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Удалить аэропорт?')) return;

    try {
      clearMessages();
      await deleteAirport(id);
      setItems((prev) => prev.filter((item) => item.id !== id));

      if (editingId === id) {
        resetEditForm();
      }

      setSuccess('Аэропорт успешно удалён');
    } catch (err) {
      setError(err.message || 'Не удалось удалить аэропорт');
    }
  };

  const renderCatalogMode = ({
    countryValue,
    cityValue,
    airportNameValue,
    countryOptions,
    cityOptions,
    airportOptions,
    onCountryChange,
    onCityChange,
    onAirportChange,
    form,
    onFormChange,
    disabled,
  }) => (
    <div className="admin-form-grid">
      <div className="admin-field">
        <label>Страна</label>
        <select
          value={countryValue}
          onChange={(e) => onCountryChange(e.target.value)}
          disabled={disabled}
        >
          <option value="">Выберите страну</option>
          {countryOptions.map((country) => (
            <option key={country} value={country}>
              {country}
            </option>
          ))}
        </select>
      </div>

      <div className="admin-field">
        <label>Город</label>
        <select
          value={cityValue}
          onChange={(e) => onCityChange(e.target.value)}
          disabled={disabled || !countryValue}
        >
          <option value="">
            {countryValue ? 'Выберите город' : 'Сначала выберите страну'}
          </option>
          {cityOptions.map((city) => (
            <option key={city} value={city}>
              {city}
            </option>
          ))}
        </select>
      </div>

      <div className="admin-field">
        <label>Аэропорт</label>
        <select
          value={airportNameValue}
          onChange={(e) => onAirportChange(e.target.value)}
          disabled={disabled || !cityValue}
        >
          <option value="">
            {cityValue ? 'Выберите аэропорт' : 'Сначала выберите город'}
          </option>
          {airportOptions.map((airport) => (
            <option
              key={`${airport.iata_code}-${airport.airport_name}`}
              value={airport.airport_name}
            >
              {airport.airport_name}
            </option>
          ))}
        </select>
      </div>

      <div className="admin-field">
        <label>IATA</label>
        <input value={form.iata_code} disabled />
      </div>

      <div className="admin-field">
        <label>ICAO</label>
        <input value={form.icao_code} disabled />
      </div>

      <div className="admin-field">
        <label>Часовой пояс</label>
        <input value={form.timezone_name} disabled />
      </div>

      <div className="admin-field">
        <label>Широта</label>
        <input value={form.latitude} disabled />
      </div>

      <div className="admin-field">
        <label>Долгота</label>
        <input value={form.longitude} disabled />
      </div>

      <div className="admin-field">
        <label>Статус</label>
        <select
          name="status"
          value={form.status}
          onChange={onFormChange}
          disabled={disabled}
        >
          <option value="active">Активен</option>
          <option value="inactive">Неактивен</option>
        </select>
      </div>
    </div>
  );

  const renderManualMode = ({ form, onChange, disabled, isEdit = false }) => (
    <div className="admin-form-grid">
      <div className="admin-field">
        <label>Название аэропорта</label>
        <input
          name="airport_name"
          value={form.airport_name}
          onChange={onChange}
          disabled={disabled}
          required
        />
      </div>

      <div className="admin-field">
        <label>Город</label>
        <input
          name="city"
          value={form.city}
          onChange={onChange}
          disabled={disabled}
          required
        />
      </div>

      <div className="admin-field">
        <label>Страна</label>
        <input
          name="country"
          value={form.country}
          onChange={onChange}
          disabled={disabled}
          required
        />
      </div>

      <div className="admin-field">
        <label>IATA</label>
        <input
          name="iata_code"
          value={form.iata_code}
          onChange={onChange}
          disabled={disabled}
          maxLength={3}
          required
        />
        <small>Ровно 3 латинские буквы</small>
      </div>

      <div className="admin-field">
        <label>ICAO</label>
        <input
          name="icao_code"
          value={form.icao_code}
          onChange={onChange}
          disabled={disabled}
          maxLength={4}
        />
        <small>4 латинские буквы, необязательно</small>
      </div>

      <div className="admin-field">
        <label>Часовой пояс</label>
        <input
          name="timezone_name"
          value={form.timezone_name}
          onChange={onChange}
          disabled={disabled}
          placeholder="Например: Africa/Bissau"
        />
      </div>

      <div className="admin-field">
        <label>Широта (latitude)</label>
        <input
          type="number"
          step="0.000001"
          name="latitude"
          value={form.latitude}
          onChange={onChange}
          disabled={disabled}
        />
      </div>

      <div className="admin-field">
        <label>Долгота (longitude)</label>
        <input
          type="number"
          step="0.000001"
          name="longitude"
          value={form.longitude}
          onChange={onChange}
          disabled={disabled}
        />
      </div>

      <div className="admin-field">
        <label>Статус</label>
        <select
          name="status"
          value={form.status}
          onChange={onChange}
          disabled={disabled}
        >
          <option value="active">Активен</option>
          <option value="inactive">Неактивен</option>
        </select>
      </div>

      {isEdit && selectedItem && (
        <div className="admin-field">
          <label>ID</label>
          <input value={selectedItem.id ?? ''} disabled />
        </div>
      )}
    </div>
  );

  return (
    <div className="admin-page airports-page airports-page--premium">
      <div className="admin-page-header airports-page-header">
        <div>
          <span className="admin-page-badge">Airport Directory</span>
          <h1>Управление аэропортами</h1>
          <p>
            Полная версия с каталогом аэропортов, ручным режимом ввода,
            координатами и статусами.
          </p>
        </div>
      </div>

      <section className="routes-stats-grid">
        <article className="routes-stat-card">
          <span>Всего аэропортов</span>
          <strong>{stats.total}</strong>
        </article>

        <article className="routes-stat-card">
          <span>Активные</span>
          <strong>{stats.active}</strong>
        </article>

        <article className="routes-stat-card">
          <span>Неактивные</span>
          <strong>{stats.inactive}</strong>
        </article>

        <article className="routes-stat-card">
          <span>С координатами</span>
          <strong>{stats.withCoordinates}</strong>
        </article>
      </section>

      <form className="admin-toolbar airports-toolbar" onSubmit={handleSearchSubmit}>
        <div className="admin-toolbar-left">
          <input
            type="text"
            placeholder="Поиск по названию, городу, стране, IATA, ICAO"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="routes-toolbar__actions">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="routes-toolbar__select"
          >
            <option value="all">Все</option>
            <option value="active">Только активные</option>
            <option value="inactive">Только неактивные</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="routes-toolbar__select"
          >
            <option value="city">По городу</option>
            <option value="airport_name">По названию</option>
            <option value="country">По стране</option>
            <option value="iata_code">По IATA</option>
            <option value="icao_code">По ICAO</option>
          </select>

          <button type="submit" className="admin-button">
            Найти
          </button>

          <button
            type="button"
            className="admin-button-secondary"
            onClick={handleResetSearch}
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
            {showCreateForm ? 'Скрыть создание' : 'Создать аэропорт'}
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

      <div className="routes-workspace">
        <div className="routes-form-stack">
          {showCreateForm && (
            <section className="admin-form-card route-panel-card route-panel-card--premium">
              <div className="route-panel-card__head">
                <div>
                  <h2>Создание аэропорта</h2>
                  <p>Можно выбрать из встроенного каталога или ввести вручную.</p>
                </div>
              </div>

              <form onSubmit={handleCreateSubmit}>
                <div className="admin-form-grid" style={{ marginBottom: '18px' }}>
                  <div className="admin-field">
                    <label>Режим ввода</label>
                    <select
                      value={createEntryMode}
                      onChange={(e) => setCreateEntryMode(e.target.value)}
                      disabled={creating}
                    >
                      <option value="catalog">Из каталога</option>
                      <option value="manual">Ручной ввод</option>
                    </select>
                  </div>
                </div>

                {createEntryMode === 'catalog'
                  ? renderCatalogMode({
                      countryValue: createCountry,
                      cityValue: createCity,
                      airportNameValue: createAirportName,
                      countryOptions: countries,
                      cityOptions: createCities,
                      airportOptions: createAirports,
                      onCountryChange: handleCreateCountryChange,
                      onCityChange: handleCreateCityChange,
                      onAirportChange: handleCreateAirportSelect,
                      form: createForm,
                      onFormChange: handleCreateChange,
                      disabled: creating,
                    })
                  : renderManualMode({
                      form: createForm,
                      onChange: handleCreateChange,
                      disabled: creating,
                    })}

                <div className="airport-preview-card">
                  <div className="airport-preview-card__top">
                    <span className="route-code-badge">
                      {createForm.iata_code || 'IATA'}
                    </span>
                    {createForm.icao_code ? (
                      <span className="airport-icao-badge">{createForm.icao_code}</span>
                    ) : null}
                    <span className={getStatusClass(createForm.status)}>
                      {getStatusLabel(createForm.status)}
                    </span>
                  </div>

                  <div className="airport-preview-card__title">
                    {createForm.city || 'Город'} • {createForm.country || 'Страна'}
                  </div>

                  <div className="airport-preview-card__subtitle">
                    {createForm.airport_name || 'Название аэропорта'}
                  </div>

                  <div className="airport-preview-card__meta">
                    <span>TZ: {createForm.timezone_name || '—'}</span>
                    <span>Lat: {formatCoordinate(createForm.latitude)}</span>
                    <span>Lon: {formatCoordinate(createForm.longitude)}</span>
                  </div>
                </div>

                <div className="admin-form-actions">
                  <button type="submit" className="admin-button" disabled={creating}>
                    {creating ? 'Создание...' : 'Создать аэропорт'}
                  </button>

                  <button
                    type="button"
                    className="admin-button-secondary"
                    onClick={resetCreateForm}
                  >
                    Отмена
                  </button>
                </div>
              </form>
            </section>
          )}

          <section className="admin-form-card route-panel-card route-panel-card--premium">
            <div className="route-panel-card__head">
              <div>
                <h2>
                  {editingId
                    ? `Редактирование аэропорта #${editingId}`
                    : 'Редактирование аэропорта'}
                </h2>
                <p>
                  {editingId
                    ? 'Выбранный аэропорт можно редактировать в каталожном или ручном режиме.'
                    : 'Выберите карточку аэропорта справа, чтобы открыть её в редакторе.'}
                </p>
              </div>
            </div>

            {selectedItem && (
              <div className="airport-preview-card">
                <div className="airport-preview-card__top">
                  <span className="route-code-badge">
                    {selectedItem.iata_code || 'IATA'}
                  </span>
                  {selectedItem.icao_code ? (
                    <span className="airport-icao-badge">{selectedItem.icao_code}</span>
                  ) : null}
                  <span className={getStatusClass(selectedItem.status)}>
                    {getStatusLabel(selectedItem.status)}
                  </span>
                </div>

                <div className="airport-preview-card__title">
                  {selectedItem.city || '—'} • {selectedItem.country || '—'}
                </div>

                <div className="airport-preview-card__subtitle">
                  {selectedItem.airport_name || '—'}
                </div>

                <div className="airport-preview-card__meta">
                  <span>TZ: {selectedItem.timezone_name || '—'}</span>
                  <span>Lat: {formatCoordinate(selectedItem.latitude)}</span>
                  <span>Lon: {formatCoordinate(selectedItem.longitude)}</span>
                </div>
              </div>
            )}

            <form onSubmit={handleUpdateSubmit}>
              <div className="admin-form-grid" style={{ marginBottom: '18px' }}>
                <div className="admin-field">
                  <label>Режим ввода</label>
                  <select
                    value={editEntryMode}
                    onChange={(e) => setEditEntryMode(e.target.value)}
                    disabled={!editingId || saving}
                  >
                    <option value="catalog">Из каталога</option>
                    <option value="manual">Ручной ввод</option>
                  </select>
                </div>
              </div>

              {editEntryMode === 'catalog'
                ? renderCatalogMode({
                    countryValue: editCountry,
                    cityValue: editCity,
                    airportNameValue: editAirportName,
                    countryOptions: countries,
                    cityOptions: editCities,
                    airportOptions: editAirports,
                    onCountryChange: handleEditCountryChange,
                    onCityChange: handleEditCityChange,
                    onAirportChange: handleEditAirportSelect,
                    form: editForm,
                    onFormChange: handleEditChange,
                    disabled: !editingId || saving,
                  })
                : renderManualMode({
                    form: editForm,
                    onChange: handleEditChange,
                    disabled: !editingId || saving,
                    isEdit: true,
                  })}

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
                >
                  {editingId ? 'Сбросить редактирование' : 'Очистить выбор'}
                </button>
              </div>
            </form>
          </section>
        </div>

        <section className="admin-table-card route-list-card route-list-card--premium">
          <div className="route-panel-card__head">
            <div>
              <h2>Список аэропортов</h2>
              <p>Нажмите на карточку, чтобы открыть аэропорт в редакторе.</p>
            </div>
            <span className="route-list-count">{filteredItems.length}</span>
          </div>

          {loading ? (
            <div className="empty-state">Загрузка данных...</div>
          ) : filteredItems.length === 0 ? (
            <div className="empty-state">Нет данных для отображения</div>
          ) : (
            <div className="airport-card-list">
              {filteredItems.map((item) => {
                const isSelected = editingId === item.id;

                return (
                  <article
                    key={item.id}
                    className={`airport-card ${isSelected ? 'airport-card--active' : ''}`}
                    onClick={() => handleEdit(item)}
                  >
                    <div className="airport-card__header">
                      <div className="airport-card__badges">
                        <span className="route-code-badge">
                          {item.iata_code || 'IATA'}
                        </span>

                        {item.icao_code ? (
                          <span className="airport-icao-badge">{item.icao_code}</span>
                        ) : null}

                        <span className={getStatusClass(item.status)}>
                          {getStatusLabel(item.status)}
                        </span>
                      </div>

                      <div
                        className="route-card__actions"
                        onClick={(e) => e.stopPropagation()}
                      >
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
                          title="Удалить"
                        >
                          🗑️
                        </button>
                      </div>
                    </div>

                    <div className="airport-card__title">
                      {item.city || '—'}, {item.country || '—'}
                    </div>

                    <div className="airport-card__subtitle">
                      {item.airport_name || '—'}
                    </div>

                    <div className="airport-card__meta">
                      <div className="route-meta-chip">
                        TZ: {item.timezone_name || '—'}
                      </div>
                      <div className="route-meta-chip">
                        Lat: {formatCoordinate(item.latitude)}
                      </div>
                      <div className="route-meta-chip">
                        Lon: {formatCoordinate(item.longitude)}
                      </div>
                      <div className="route-meta-chip">
                        ID: {item.id}
                      </div>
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

export default AirportsManagement;