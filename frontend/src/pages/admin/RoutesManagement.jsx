import { useEffect, useMemo, useState } from 'react';
import {
  createRoute,
  deleteRoute,
  fetchAirports,
  fetchRoutes,
  updateRoute,
} from '../../api/client';
import './Management.css';

const initialCreateForm = {
  departure_airport_id: '',
  arrival_airport_id: '',
  route_code: '',
  distance_km: '',
  estimated_duration_minutes: '',
  is_active: true,
};

const initialEditForm = {
  departure_airport_id: '',
  arrival_airport_id: '',
  route_code: '',
  distance_km: '',
  estimated_duration_minutes: '',
  is_active: true,
};

const toNumberOrNull = (value) => {
  if (value === '' || value === null || value === undefined) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const haversineKm = (lat1, lon1, lat2, lon2) => {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
};

const estimateDurationMinutes = (distanceKm) => {
  if (!distanceKm || distanceKm <= 0) return null;

  const cruiseSpeedKmH = 780;
  const baseGroundOpsMinutes = 35;

  const flightMinutes = (distanceKm / cruiseSpeedKmH) * 60;
  return Math.max(45, Math.round(flightMinutes + baseGroundOpsMinutes));
};

const buildRouteCodePreview = (departureAirport, arrivalAirport) => {
  if (!departureAirport || !arrivalAirport) return '';
  const dep = String(departureAirport.iata_code || '').trim().toUpperCase();
  const arr = String(arrivalAirport.iata_code || '').trim().toUpperCase();
  if (!dep || !arr) return '';
  return `${dep}-${arr}`;
};

const formatDistance = (value) => {
  const parsed = toNumberOrNull(value);
  return parsed === null ? '—' : `${parsed.toLocaleString('ru-RU')} км`;
};

const formatDuration = (value) => {
  const parsed = toNumberOrNull(value);
  if (parsed === null) return '—';

  const hours = Math.floor(parsed / 60);
  const minutes = parsed % 60;

  if (hours > 0) {
    return minutes > 0 ? `${hours} ч ${minutes} мин` : `${hours} ч`;
  }
  return `${minutes} мин`;
};

const getRouteStatusLabel = (isActive) => (isActive ? 'Активен' : 'Неактивен');

const getRouteStatusClass = (isActive) =>
  isActive
    ? 'route-status-badge route-status-badge--active'
    : 'route-status-badge route-status-badge--inactive';

const normalizeText = (value) => String(value || '').trim();

const RoutesManagement = () => {
  const [items, setItems] = useState([]);
  const [airports, setAirports] = useState([]);

  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);

  const [createForm, setCreateForm] = useState(initialCreateForm);
  const [editForm, setEditForm] = useState(initialEditForm);

  const [showCreateForm, setShowCreateForm] = useState(false);

  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('route_code');

  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const clearMessages = () => {
    setError('');
    setSuccess('');
  };

  const loadData = async (searchValue = '') => {
    try {
      setLoading(true);
      setError('');

      const [routesData, airportsData] = await Promise.all([
        fetchRoutes(searchValue),
        fetchAirports(''),
      ]);

      setItems(Array.isArray(routesData) ? routesData : []);
      setAirports(Array.isArray(airportsData) ? airportsData : []);
    } catch (err) {
      setError(err.message || 'Не удалось загрузить маршруты');
      setItems([]);
      setAirports([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const airportMap = useMemo(() => {
    return new Map(airports.map((item) => [Number(item.id), item]));
  }, [airports]);

  const createDepartureAirport = useMemo(
    () => airportMap.get(Number(createForm.departure_airport_id)) || null,
    [airportMap, createForm.departure_airport_id]
  );

  const createArrivalAirport = useMemo(
    () => airportMap.get(Number(createForm.arrival_airport_id)) || null,
    [airportMap, createForm.arrival_airport_id]
  );

  const editDepartureAirport = useMemo(
    () => airportMap.get(Number(editForm.departure_airport_id)) || null,
    [airportMap, editForm.departure_airport_id]
  );

  const editArrivalAirport = useMemo(
    () => airportMap.get(Number(editForm.arrival_airport_id)) || null,
    [airportMap, editForm.arrival_airport_id]
  );

  useEffect(() => {
    if (!createDepartureAirport || !createArrivalAirport) {
      setCreateForm((prev) => ({
        ...prev,
        route_code: '',
        distance_km: '',
        estimated_duration_minutes: '',
      }));
      return;
    }

    if (Number(createDepartureAirport.id) === Number(createArrivalAirport.id)) {
      setCreateForm((prev) => ({
        ...prev,
        route_code: '',
        distance_km: '',
        estimated_duration_minutes: '',
      }));
      return;
    }

    const depLat = toNumberOrNull(createDepartureAirport.latitude);
    const depLon = toNumberOrNull(createDepartureAirport.longitude);
    const arrLat = toNumberOrNull(createArrivalAirport.latitude);
    const arrLon = toNumberOrNull(createArrivalAirport.longitude);

    const routeCode = buildRouteCodePreview(createDepartureAirport, createArrivalAirport);

    let calculatedDistance = '';
    let calculatedDuration = '';

    if (
      depLat !== null &&
      depLon !== null &&
      arrLat !== null &&
      arrLon !== null
    ) {
      const distance = haversineKm(depLat, depLon, arrLat, arrLon);
      const duration = estimateDurationMinutes(distance);

      calculatedDistance = distance;
      calculatedDuration = duration ?? '';
    }

    setCreateForm((prev) => ({
      ...prev,
      route_code: routeCode,
      distance_km: calculatedDistance,
      estimated_duration_minutes: calculatedDuration,
    }));
  }, [createDepartureAirport, createArrivalAirport]);

  useEffect(() => {
    if (!editDepartureAirport || !editArrivalAirport) {
      setEditForm((prev) => ({
        ...prev,
        route_code: '',
        distance_km: '',
        estimated_duration_minutes: '',
      }));
      return;
    }

    if (Number(editDepartureAirport.id) === Number(editArrivalAirport.id)) {
      setEditForm((prev) => ({
        ...prev,
        route_code: '',
        distance_km: '',
        estimated_duration_minutes: '',
      }));
      return;
    }

    const depLat = toNumberOrNull(editDepartureAirport.latitude);
    const depLon = toNumberOrNull(editDepartureAirport.longitude);
    const arrLat = toNumberOrNull(editArrivalAirport.latitude);
    const arrLon = toNumberOrNull(editArrivalAirport.longitude);

    const routeCode = buildRouteCodePreview(editDepartureAirport, editArrivalAirport);

    let calculatedDistance = '';
    let calculatedDuration = '';

    if (
      depLat !== null &&
      depLon !== null &&
      arrLat !== null &&
      arrLon !== null
    ) {
      const distance = haversineKm(depLat, depLon, arrLat, arrLon);
      const duration = estimateDurationMinutes(distance);

      calculatedDistance = distance;
      calculatedDuration = duration ?? '';
    }

    setEditForm((prev) => ({
      ...prev,
      route_code: routeCode,
      distance_km: calculatedDistance,
      estimated_duration_minutes: calculatedDuration,
    }));
  }, [editDepartureAirport, editArrivalAirport]);

  const decorateRoute = (item) => {
    const departureAirport =
      airportMap.get(Number(item.departure_airport_id)) || null;
    const arrivalAirport =
      airportMap.get(Number(item.arrival_airport_id)) || null;

    const departureCity =
      item.departure_city || departureAirport?.city || '—';
    const arrivalCity =
      item.arrival_city || arrivalAirport?.city || '—';

    const departureIata =
      item.departure_iata_code || departureAirport?.iata_code || '—';
    const arrivalIata =
      item.arrival_iata_code || arrivalAirport?.iata_code || '—';

    const routeCode =
      item.route_code ||
      buildRouteCodePreview(departureAirport, arrivalAirport) ||
      '—';

    return {
      ...item,
      departureAirport,
      arrivalAirport,
      departureCity,
      arrivalCity,
      departureIata,
      arrivalIata,
      routeCode,
      isActive: Boolean(item.is_active),
    };
  };

  const preparedItems = useMemo(
    () => items.map(decorateRoute),
    [items, airportMap]
  );

  const filteredItems = useMemo(() => {
    let result = [...preparedItems];
    const q = search.trim().toLowerCase();

    if (q) {
      result = result.filter((item) =>
        [
          item.id,
          item.routeCode,
          item.departureCity,
          item.arrivalCity,
          item.departureIata,
          item.arrivalIata,
          item.departureAirport?.airport_name,
          item.arrivalAirport?.airport_name,
          item.distance_km,
          item.estimated_duration_minutes,
        ]
          .join(' ')
          .toLowerCase()
          .includes(q)
      );
    }

    if (statusFilter === 'active') {
      result = result.filter((item) => item.isActive);
    }

    if (statusFilter === 'inactive') {
      result = result.filter((item) => !item.isActive);
    }

    result.sort((a, b) => {
      if (sortBy === 'route_code') {
        return String(a.routeCode || '').localeCompare(String(b.routeCode || ''), 'ru');
      }

      if (sortBy === 'departure_city') {
        return String(a.departureCity || '').localeCompare(
          String(b.departureCity || ''),
          'ru'
        );
      }

      if (sortBy === 'duration') {
        return Number(a.estimated_duration_minutes || 0) - Number(b.estimated_duration_minutes || 0);
      }

      if (sortBy === 'distance') {
        return Number(a.distance_km || 0) - Number(b.distance_km || 0);
      }

      return 0;
    });

    return result;
  }, [preparedItems, search, statusFilter, sortBy]);

  const stats = useMemo(() => {
    const total = preparedItems.length;
    const active = preparedItems.filter((item) => item.isActive).length;
    const inactive = total - active;

    const distances = preparedItems
      .map((item) => Number(item.distance_km))
      .filter((value) => Number.isFinite(value) && value > 0);

    const avgDistance = distances.length
      ? Math.round(distances.reduce((sum, value) => sum + value, 0) / distances.length)
      : 0;

    return {
      total,
      active,
      inactive,
      avgDistance,
    };
  }, [preparedItems]);

  const resetCreateForm = () => {
    setCreateForm(initialCreateForm);
    setShowCreateForm(false);
  };

  const resetEditForm = () => {
    setEditingId(null);
    setSelectedItem(null);
    setEditForm(initialEditForm);
  };

  const validateForm = (form) => {
    if (!form.departure_airport_id) return 'Выберите аэропорт отправления';
    if (!form.arrival_airport_id) return 'Выберите аэропорт прибытия';

    if (Number(form.departure_airport_id) === Number(form.arrival_airport_id)) {
      return 'Аэропорты отправления и прибытия должны отличаться';
    }

    const distance = toNumberOrNull(form.distance_km);
    if (distance === null || distance <= 0) {
      return 'Расстояние должно быть больше 0';
    }

    const duration = toNumberOrNull(form.estimated_duration_minutes);
    if (duration === null || duration <= 0) {
      return 'Длительность должна быть больше 0';
    }

    return '';
  };

  const handleSearchSubmit = async (e) => {
    e.preventDefault();
    await loadData(search);
  };

  const handleCreateChange = (e) => {
    const { name, value } = e.target;

    if (name === 'departure_airport_id') {
      const nextValue = value === '' ? '' : Number(value);

      setCreateForm((prev) => ({
        ...prev,
        departure_airport_id: nextValue,
        arrival_airport_id:
          Number(prev.arrival_airport_id) === Number(nextValue)
            ? ''
            : prev.arrival_airport_id,
      }));
      return;
    }

    if (name === 'arrival_airport_id') {
      const nextValue = value === '' ? '' : Number(value);

      setCreateForm((prev) => ({
        ...prev,
        arrival_airport_id: nextValue,
        departure_airport_id:
          Number(prev.departure_airport_id) === Number(nextValue)
            ? ''
            : prev.departure_airport_id,
      }));
      return;
    }

    setCreateForm((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleEditChange = (e) => {
    const { name, value } = e.target;

    if (name === 'departure_airport_id') {
      const nextValue = value === '' ? '' : Number(value);

      setEditForm((prev) => ({
        ...prev,
        departure_airport_id: nextValue,
        arrival_airport_id:
          Number(prev.arrival_airport_id) === Number(nextValue)
            ? ''
            : prev.arrival_airport_id,
      }));
      return;
    }

    if (name === 'arrival_airport_id') {
      const nextValue = value === '' ? '' : Number(value);

      setEditForm((prev) => ({
        ...prev,
        arrival_airport_id: nextValue,
        departure_airport_id:
          Number(prev.departure_airport_id) === Number(nextValue)
            ? ''
            : prev.departure_airport_id,
      }));
      return;
    }

    setEditForm((prev) => ({
      ...prev,
      [name]: value,
    }));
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
        departure_airport_id: Number(createForm.departure_airport_id),
        arrival_airport_id: Number(createForm.arrival_airport_id),
        route_code: normalizeText(createForm.route_code) || null,
        distance_km: Number(createForm.distance_km),
        estimated_duration_minutes: Number(createForm.estimated_duration_minutes),
        is_active: Boolean(createForm.is_active),
      };

      await createRoute(payload);
      setSuccess('Маршрут успешно создан');
      resetCreateForm();
      await loadData(search);
    } catch (err) {
      setError(err.message || 'Не удалось создать маршрут');
    } finally {
      setCreating(false);
    }
  };

  const handleEdit = (item) => {
    setEditingId(item.id);
    setSelectedItem(item);

    setEditForm({
      departure_airport_id: item.departure_airport_id ?? '',
      arrival_airport_id: item.arrival_airport_id ?? '',
      route_code: item.routeCode ?? item.route_code ?? '',
      distance_km: item.distance_km ?? '',
      estimated_duration_minutes: item.estimated_duration_minutes ?? '',
      is_active: item.isActive,
    });

    setShowCreateForm(false);
    clearMessages();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleUpdateSubmit = async (e) => {
    e.preventDefault();

    if (!editingId) {
      setError('Сначала выберите маршрут для редактирования');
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
        departure_airport_id: Number(editForm.departure_airport_id),
        arrival_airport_id: Number(editForm.arrival_airport_id),
        route_code: normalizeText(editForm.route_code) || null,
        distance_km: Number(editForm.distance_km),
        estimated_duration_minutes: Number(editForm.estimated_duration_minutes),
        is_active: Boolean(editForm.is_active),
      };

      await updateRoute(editingId, payload);
      setSuccess('Маршрут успешно обновлён');
      await loadData(search);
    } catch (err) {
      setError(err.message || 'Не удалось сохранить изменения');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Удалить маршрут?')) return;

    try {
      clearMessages();
      await deleteRoute(id);
      setItems((prev) => prev.filter((item) => item.id !== id));

      if (editingId === id) {
        resetEditForm();
      }

      setSuccess('Маршрут успешно удалён');
    } catch (err) {
      setError(err.message || 'Не удалось удалить маршрут');
    }
  };

  const renderAirportSelectOptions = (currentValue, excludedAirportId = null) => {
    const currentId = Number(currentValue);
    const excludedId = Number(excludedAirportId);

    return airports
      .filter((airport) => {
        const isActive =
          String(airport.status || 'active').toLowerCase() === 'active';

        const isCurrent = Number(airport.id) === currentId;
        const isExcluded = excludedId && Number(airport.id) === excludedId;

        if (isExcluded && !isCurrent) return false;
        return isActive || isCurrent;
      })
      .sort((a, b) => {
        const left = `${a.city || ''} ${a.airport_name || ''}`;
        const right = `${b.city || ''} ${b.airport_name || ''}`;
        return left.localeCompare(right, 'ru');
      })
      .map((airport) => (
        <option key={airport.id} value={airport.id}>
          {(airport.city || '—')} • {(airport.airport_name || '—')} • {(airport.iata_code || '—')}
        </option>
      ));
  };

  return (
    <div className="admin-page routes-page routes-page--premium">
      <div className="admin-page-header">
        <div>
          <span className="admin-page-badge">Route Directory</span>
          <h1>Управление маршрутами</h1>
          <p>
            Версия с автоматическим расчётом расстояния по координатам аэропортов
            и автоматической подсказкой длительности.
          </p>
        </div>
      </div>

      <section className="routes-stats-grid">
        <article className="routes-stat-card">
          <span>Всего маршрутов</span>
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
          <span>Средняя дистанция</span>
          <strong>{stats.avgDistance ? `${stats.avgDistance} км` : '—'}</strong>
        </article>
      </section>

      <form className="admin-toolbar" onSubmit={handleSearchSubmit}>
        <div className="admin-toolbar-left">
          <input
            type="text"
            placeholder="Поиск по коду, городу, аэропорту, IATA"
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
            <option value="route_code">По коду</option>
            <option value="departure_city">По городу отправления</option>
            <option value="duration">По длительности</option>
            <option value="distance">По расстоянию</option>
          </select>

          <button type="submit" className="admin-button">
            Найти
          </button>

          <button
            type="button"
            className="admin-button-secondary"
            onClick={() => loadData('')}
          >
            Обновить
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
            {showCreateForm ? 'Скрыть создание' : 'Создать маршрут'}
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
                  <h2>Создание маршрута</h2>
                  <p>
                    После выбора пары аэропортов дистанция и длительность
                    подставляются автоматически.
                  </p>
                </div>
              </div>

              <form onSubmit={handleCreateSubmit}>
                <div className="admin-form-grid">
                  <div className="admin-field">
                    <label>Аэропорт отправления</label>
                    <select
                      name="departure_airport_id"
                      value={createForm.departure_airport_id}
                      onChange={handleCreateChange}
                      required
                    >
                      <option value="">Выберите аэропорт</option>
                      {renderAirportSelectOptions(
                        createForm.departure_airport_id,
                        createForm.arrival_airport_id
                      )}
                    </select>
                  </div>

                  <div className="admin-field">
                    <label>Аэропорт прибытия</label>
                    <select
                      name="arrival_airport_id"
                      value={createForm.arrival_airport_id}
                      onChange={handleCreateChange}
                      required
                    >
                      <option value="">Выберите аэропорт</option>
                      {renderAirportSelectOptions(
                        createForm.arrival_airport_id,
                        createForm.departure_airport_id
                      )}
                    </select>
                  </div>

                  <div className="admin-field">
                    <label>Код маршрута</label>
                    <input
                      name="route_code"
                      value={createForm.route_code}
                      placeholder="Например: OXB-LIS"
                      readOnly
                    />
                    <small>Код подставится автоматически</small>
                  </div>

                  <div className="admin-field">
                    <label>Расстояние, км</label>
                    <input
                      type="number"
                      name="distance_km"
                      value={createForm.distance_km}
                      min="0"
                      step="1"
                      required
                      readOnly
                    />
                    <small>Расстояние подставится автоматически</small>
                  </div>

                  <div className="admin-field">
                    <label>Длительность, мин</label>
                    <input
                      type="number"
                      name="estimated_duration_minutes"
                      value={createForm.estimated_duration_minutes}
                      min="1"
                      step="1"
                      required
                      readOnly
                    />
                    <small>Длительность подставится автоматически</small>
                  </div>

                  <div className="admin-field">
                    <label>Активен</label>
                    <select
                      name="is_active"
                      value={String(createForm.is_active)}
                      onChange={(e) =>
                        setCreateForm((prev) => ({
                          ...prev,
                          is_active: e.target.value === 'true',
                        }))
                      }
                    >
                      <option value="true">Да</option>
                      <option value="false">Нет</option>
                    </select>
                  </div>
                </div>

                <div className="airport-preview-card">
                  <div className="airport-preview-card__top">
                    <span className="route-code-badge">
                      {createForm.route_code || 'ROUTE'}
                    </span>
                    <span className={getRouteStatusClass(createForm.is_active)}>
                      {getRouteStatusLabel(createForm.is_active)}
                    </span>
                  </div>

                  <div className="airport-preview-card__title">
                    {createDepartureAirport?.city || 'Город отправления'} →{' '}
                    {createArrivalAirport?.city || 'Город прибытия'}
                  </div>

                  <div className="airport-preview-card__subtitle">
                    {(createDepartureAirport?.airport_name || 'Аэропорт отправления')} •{' '}
                    {(createArrivalAirport?.airport_name || 'Аэропорт прибытия')}
                  </div>

                  <div className="airport-preview-card__meta">
                    <span>{formatDistance(createForm.distance_km)}</span>
                    <span>{formatDuration(createForm.estimated_duration_minutes)}</span>
                  </div>
                </div>

                <div className="admin-form-actions">
                  <button type="submit" className="admin-button" disabled={creating}>
                    {creating ? 'Создание...' : 'Создать маршрут'}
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
                    ? `Редактирование маршрута #${editingId}`
                    : 'Редактирование маршрута'}
                </h2>
                <p>
                  {editingId
                    ? 'Редактирование работает так же, как и создание: параметры маршрута рассчитываются автоматически.'
                    : 'Выберите маршрут справа, чтобы открыть его в редакторе.'}
                </p>
              </div>
            </div>

            {selectedItem && (
              <div className="airport-preview-card">
                <div className="airport-preview-card__top">
                  <span className="route-code-badge">
                    {editForm.route_code || selectedItem.routeCode || selectedItem.route_code || 'ROUTE'}
                  </span>
                  <span className={getRouteStatusClass(Boolean(editForm.is_active))}>
                    {getRouteStatusLabel(Boolean(editForm.is_active))}
                  </span>
                </div>

                <div className="airport-preview-card__title">
                  {editDepartureAirport?.city || selectedItem.departureCity || '—'} →{' '}
                  {editArrivalAirport?.city || selectedItem.arrivalCity || '—'}
                </div>

                <div className="airport-preview-card__subtitle">
                  {editDepartureAirport?.airport_name || selectedItem.departureAirport?.airport_name || '—'} •{' '}
                  {editArrivalAirport?.airport_name || selectedItem.arrivalAirport?.airport_name || '—'}
                </div>

                <div className="airport-preview-card__meta">
                  <span>{formatDistance(editForm.distance_km)}</span>
                  <span>{formatDuration(editForm.estimated_duration_minutes)}</span>
                </div>
              </div>
            )}

            <form onSubmit={handleUpdateSubmit}>
              <div className="admin-form-grid">
                <div className="admin-field">
                  <label>Аэропорт отправления</label>
                  <select
                    name="departure_airport_id"
                    value={editForm.departure_airport_id}
                    onChange={handleEditChange}
                    disabled={!editingId}
                    required
                  >
                    <option value="">Выберите аэропорт</option>
                    {renderAirportSelectOptions(
                      editForm.departure_airport_id,
                      editForm.arrival_airport_id
                    )}
                  </select>
                </div>

                <div className="admin-field">
                  <label>Аэропорт прибытия</label>
                  <select
                    name="arrival_airport_id"
                    value={editForm.arrival_airport_id}
                    onChange={handleEditChange}
                    disabled={!editingId}
                    required
                  >
                    <option value="">Выберите аэропорт</option>
                    {renderAirportSelectOptions(
                      editForm.arrival_airport_id,
                      editForm.departure_airport_id
                    )}
                  </select>
                </div>

                <div className="admin-field">
                  <label>Код маршрута</label>
                  <input
                    name="route_code"
                    value={editForm.route_code}
                    disabled={!editingId}
                    readOnly
                  />
                  <small>Код подставится автоматически</small>
                </div>

                <div className="admin-field">
                  <label>Расстояние, км</label>
                  <input
                    type="number"
                    name="distance_km"
                    value={editForm.distance_km}
                    disabled={!editingId}
                    min="0"
                    step="1"
                    required
                    readOnly
                  />
                  <small>Расстояние подставится автоматически</small>
                </div>

                <div className="admin-field">
                  <label>Длительность, мин</label>
                  <input
                    type="number"
                    name="estimated_duration_minutes"
                    value={editForm.estimated_duration_minutes}
                    disabled={!editingId}
                    min="1"
                    step="1"
                    required
                    readOnly
                  />
                  <small>Длительность подставится автоматически</small>
                </div>

                <div className="admin-field">
                  <label>Активен</label>
                  <select
                    value={String(editForm.is_active)}
                    onChange={(e) =>
                      setEditForm((prev) => ({
                        ...prev,
                        is_active: e.target.value === 'true',
                      }))
                    }
                    disabled={!editingId}
                  >
                    <option value="true">Да</option>
                    <option value="false">Нет</option>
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
              <h2>Список маршрутов</h2>
              <p>Нажмите на карточку, чтобы открыть маршрут в редакторе.</p>
            </div>
            <span className="route-list-count">{filteredItems.length}</span>
          </div>

          {loading ? (
            <div className="empty-state">Загрузка данных...</div>
          ) : filteredItems.length === 0 ? (
            <div className="empty-state">Нет данных для отображения</div>
          ) : (
            <div className="route-card-list">
              {filteredItems.map((item) => (
                <article
                  key={item.id}
                  className={`route-card ${editingId === item.id ? 'route-card--active' : ''}`}
                  onClick={() => handleEdit(item)}
                >
                  <div className="route-card__header">
                    <div className="airport-card__badges">
                      <span className="route-code-badge">{item.routeCode}</span>
                      <span className={getRouteStatusClass(item.isActive)}>
                        {getRouteStatusLabel(item.isActive)}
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

                  <div className="route-card__title">
                    {item.departureCity} → {item.arrivalCity}
                  </div>

                  <div className="route-card__subtitle">
                    {item.departureIata} • {item.departureAirport?.airport_name || '—'} →{' '}
                    {item.arrivalIata} • {item.arrivalAirport?.airport_name || '—'}
                  </div>

                  <div className="route-card__meta">
                    <div className="route-meta-chip">
                      {formatDistance(item.distance_km)}
                    </div>
                    <div className="route-meta-chip">
                      {formatDuration(item.estimated_duration_minutes)}
                    </div>
                    <div className="route-meta-chip">ID: {item.id}</div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};

export default RoutesManagement;