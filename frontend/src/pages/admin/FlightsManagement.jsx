import { useEffect, useMemo, useState } from 'react';
import {
  createFlight,
  deleteFlight,
  fetchAdminFlights,
  fetchAirlines,
  fetchAircrafts,
  fetchRoutes,
  updateFlight,
} from '../../api/client';
import './Management.css';

const FLIGHT_STATUS_OPTIONS = [
  { value: 'scheduled', label: 'Запланирован' },
  { value: 'boarding', label: 'Посадка' },
  { value: 'departed', label: 'Вылетел' },
  { value: 'arrived', label: 'Прибыл' },
  { value: 'delayed', label: 'Задержан' },
  { value: 'cancelled', label: 'Отменён' },
];

const FLIGHT_STATUS_LABELS = Object.fromEntries(
  FLIGHT_STATUS_OPTIONS.map((item) => [item.value, item.label])
);

const FLIGHT_STATUS_CLASSNAMES = {
  scheduled: 'flight-status-badge flight-status-badge--scheduled',
  boarding: 'flight-status-badge flight-status-badge--boarding',
  departed: 'flight-status-badge flight-status-badge--departed',
  arrived: 'flight-status-badge flight-status-badge--arrived',
  delayed: 'flight-status-badge flight-status-badge--delayed',
  cancelled: 'flight-status-badge flight-status-badge--cancelled',
};

const initialForm = {
  airline_id: '',
  route_id: '',
  aircraft_id: '',
  departure_datetime: '',
  arrival_datetime: '',
  total_seats: 0,
  available_seats: 0,
  flight_status: 'scheduled',
};

const getFlightStatusClassName = (status) =>
  FLIGHT_STATUS_CLASSNAMES[status] || 'flight-status-badge';

const getFlightNumberLabel = (flightNumber) => flightNumber || '—';

const getSeatsBadgeClassName = (availableSeats, totalSeats) => {
  const available = Number(availableSeats) || 0;
  const total = Number(totalSeats) || 0;

  if (total <= 0) return 'seats-badge';

  const percentAvailable = (available / total) * 100;

  if (percentAvailable <= 10) {
    return 'seats-badge seats-badge--critical';
  }

  if (percentAvailable <= 35) {
    return 'seats-badge seats-badge--warning';
  }

  return 'seats-badge seats-badge--normal';
};

const getSeatsBadgeLabel = (availableSeats, totalSeats) => {
  const available = Number(availableSeats) || 0;
  const total = Number(totalSeats) || 0;
  return `${available} / ${total}`;
};

const getNowLocalInputValue = () => {
  const now = new Date();
  now.setSeconds(0, 0);
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
};

const toDateTimeLocalValue = (value) => {
  if (!value) return '';
  try {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
  } catch {
    return '';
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

const getRouteDistanceKm = (route) => {
  if (!route) return null;

  const candidates = [
    route.distance_km,
    route.distance,
    route.route_distance_km,
    route.length_km,
  ];

  for (const value of candidates) {
    const numeric = Number(value);
    if (Number.isFinite(numeric) && numeric > 0) {
      return numeric;
    }
  }

  return null;
};

const getRouteDurationMinutes = (route, aircraft) => {
  if (!route) return null;

  const directDurationCandidates = [
    route.estimated_duration_minutes,
    route.duration_minutes,
  ];

  for (const value of directDurationCandidates) {
    const numeric = Number(value);
    if (Number.isFinite(numeric) && numeric > 0) {
      return Math.round(numeric);
    }
  }

  const distanceKm = getRouteDistanceKm(route);
  if (!distanceKm) return null;

  const aircraftSpeedCandidates = [
    aircraft?.cruise_speed_kmh,
    aircraft?.average_speed_kmh,
    aircraft?.speed_kmh,
  ];

  let speedKmh = 800;
  for (const value of aircraftSpeedCandidates) {
    const numeric = Number(value);
    if (Number.isFinite(numeric) && numeric > 0) {
      speedKmh = numeric;
      break;
    }
  }

  const taxiAndBufferMinutes = 35;
  const pureFlightMinutes = (distanceKm / speedKmh) * 60;

  return Math.max(30, Math.round(pureFlightMinutes + taxiAndBufferMinutes));
};

const addMinutesToLocalDateTime = (localDateTimeString, minutesToAdd) => {
  if (!localDateTimeString || !Number.isFinite(minutesToAdd)) return '';

  const baseDate = new Date(localDateTimeString);
  if (Number.isNaN(baseDate.getTime())) return '';

  const calculated = new Date(baseDate.getTime() + minutesToAdd * 60 * 1000);
  const local = new Date(calculated.getTime() - calculated.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
};

const formatDurationLabel = (minutes) => {
  if (!Number.isFinite(minutes) || minutes <= 0) return '—';

  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;

  if (hours > 0 && mins > 0) return `${hours} ч ${mins} мин`;
  if (hours > 0) return `${hours} ч`;
  return `${mins} мин`;
};

const FlightsManagement = () => {
  const [items, setItems] = useState([]);
  const [airlines, setAirlines] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [aircrafts, setAircrafts] = useState([]);
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [selectedFlight, setSelectedFlight] = useState(null);
  const [originalDateValues, setOriginalDateValues] = useState({
    departure_datetime: '',
    arrival_datetime: '',
  });
  const [formData, setFormData] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const showNotice = (type, title, text = '') => {
    setNotice({
      id: Date.now(),
      type,
      title,
      text,
    });
  };

  const clearNotice = () => {
    setNotice(null);
  };

  useEffect(() => {
    if (!notice) return;

    const timer = setTimeout(() => {
      setNotice(null);
    }, 5000);

    return () => clearTimeout(timer);
  }, [notice]);

  const loadFlights = async (searchValue = '', showLoadMessage = false) => {
    try {
      setLoading(true);
      setError('');

      const [flightsData, airlinesData, routesData, aircraftsData] = await Promise.all([
        fetchAdminFlights(searchValue),
        fetchAirlines(),
        fetchRoutes(),
        fetchAircrafts(),
      ]);

      const flights = Array.isArray(flightsData) ? flightsData : [];
      const airlinesList = Array.isArray(airlinesData) ? airlinesData : [];
      const routesList = Array.isArray(routesData) ? routesData : [];
      const aircraftsList = Array.isArray(aircraftsData) ? aircraftsData : [];

      setItems(flights);
      setAirlines(airlinesList);
      setRoutes(routesList);
      setAircrafts(aircraftsList);

      if (showLoadMessage) {
        showNotice('info', 'Данные обновлены', `Загружено рейсов: ${flights.length}`);
      }
    } catch (err) {
      const message = err.message || 'Не удалось загрузить рейсы';
      setError(message);
      setItems([]);
      setAirlines([]);
      setRoutes([]);
      setAircrafts([]);
      showNotice('error', 'Ошибка загрузки', message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFlights();
  }, []);

  const airlineMap = useMemo(
    () => new Map(airlines.map((item) => [Number(item.id), item])),
    [airlines]
  );

  const routeMap = useMemo(
    () => new Map(routes.map((item) => [Number(item.id), item])),
    [routes]
  );

  const aircraftMap = useMemo(
    () => new Map(aircrafts.map((item) => [Number(item.id), item])),
    [aircrafts]
  );

  const selectedRoute = useMemo(
    () => routeMap.get(Number(formData.route_id)) || null,
    [routeMap, formData.route_id]
  );

  const selectedAircraft = useMemo(
    () => aircraftMap.get(Number(formData.aircraft_id)) || null,
    [aircraftMap, formData.aircraft_id]
  );

  const calculatedDurationMinutes = useMemo(
    () => getRouteDurationMinutes(selectedRoute, selectedAircraft),
    [selectedRoute, selectedAircraft]
  );

  const calculatedArrivalDateTime = useMemo(() => {
    if (!formData.departure_datetime) return '';
    if (!calculatedDurationMinutes) return '';
    return addMinutesToLocalDateTime(formData.departure_datetime, calculatedDurationMinutes);
  }, [formData.departure_datetime, calculatedDurationMinutes]);

  useEffect(() => {
    if (!calculatedArrivalDateTime) return;
    if (!formData.departure_datetime || !formData.route_id || !formData.aircraft_id) return;

    setFormData((prev) => {
      if (prev.arrival_datetime === calculatedArrivalDateTime) {
        return prev;
      }

      return {
        ...prev,
        arrival_datetime: calculatedArrivalDateTime,
      };
    });

    if (calculatedDurationMinutes) {
      showNotice(
        'info',
        'Время прилёта рассчитано',
        `Ориентировочная длительность полёта: ${formatDurationLabel(calculatedDurationMinutes)}`
      );
    }
  }, [
    calculatedArrivalDateTime,
    calculatedDurationMinutes,
    formData.departure_datetime,
    formData.route_id,
    formData.aircraft_id,
  ]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) => JSON.stringify(item).toLowerCase().includes(q));
  }, [items, search]);

  const totalPages = useMemo(
    () => Math.max(1, Math.ceil(filteredItems.length / pageSize)),
    [filteredItems.length, pageSize]
  );

  const paginatedItems = useMemo(() => {
    const startIndex = (currentPage - 1) * pageSize;
    const endIndex = startIndex + pageSize;
    return filteredItems.slice(startIndex, endIndex);
  }, [filteredItems, currentPage, pageSize]);

  const visiblePages = useMemo(() => {
    const pages = [];
    const start = Math.max(1, currentPage - 2);
    const end = Math.min(totalPages, currentPage + 2);

    for (let i = start; i <= end; i += 1) {
      pages.push(i);
    }

    return pages;
  }, [currentPage, totalPages]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, pageSize]);

  const resetForm = () => {
    setEditingId(null);
    setSelectedFlight(null);
    setOriginalDateValues({
      departure_datetime: '',
      arrival_datetime: '',
    });
    setFormData(initialForm);
    setError('');
    setCurrentPage(1);
  };

  const handleSearchSubmit = async (e) => {
    e.preventDefault();
    setCurrentPage(1);
    await loadFlights(search, true);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;

    if (name === 'aircraft_id') {
      const nextAircraftId = value === '' ? '' : Number(value);
      const aircraft = aircraftMap.get(Number(nextAircraftId));

      setFormData((prev) => ({
        ...prev,
        aircraft_id: nextAircraftId,
        total_seats: aircraft ? aircraft.seats_count : 0,
        available_seats: aircraft ? aircraft.seats_count : 0,
      }));

      if (aircraft) {
        showNotice(
          'info',
          'Самолёт выбран',
          `Установлено мест: ${aircraft.seats_count}. Тип: ${aircraft.aircraft_name}`
        );
      }

      return;
    }

    if (name === 'available_seats') {
      const nextValue = value === '' ? '' : Number(value);
      const maxSeats = Number(formData.total_seats) || 0;

      setFormData((prev) => ({
        ...prev,
        available_seats:
          nextValue === ''
            ? ''
            : Math.max(0, Math.min(nextValue, maxSeats)),
      }));
      return;
    }

    setFormData((prev) => ({
      ...prev,
      [name]:
        ['airline_id', 'route_id'].includes(name)
          ? value === ''
            ? ''
            : Number(value)
          : value,
    }));
  };

  const handleEdit = (item) => {
    const departureLocal = toDateTimeLocalValue(item.departure_datetime);
    const arrivalLocal = toDateTimeLocalValue(item.arrival_datetime);

    setEditingId(item.id);
    setSelectedFlight(item);
    setOriginalDateValues({
      departure_datetime: departureLocal,
      arrival_datetime: arrivalLocal,
    });

    const matchedAircraft =
      aircrafts.find((a) => Number(a.id) === Number(item.aircraft_id)) ||
      aircrafts.find(
        (a) =>
          a.aircraft_name === item.aircraft_type ||
          `${a.aircraft_code} • ${a.aircraft_name}` === item.aircraft_type
      );

    setFormData({
      airline_id: item.airline_id ?? '',
      route_id: item.route_id ?? '',
      aircraft_id: matchedAircraft?.id ?? item.aircraft_id ?? '',
      departure_datetime: departureLocal,
      arrival_datetime: arrivalLocal,
      total_seats: item.total_seats ?? 0,
      available_seats: item.available_seats ?? 0,
      flight_status: item.flight_status ?? 'scheduled',
    });

    setError('');
    showNotice('info', 'Режим редактирования', `Открыт рейс #${item.id} для редактирования`);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Удалить рейс?')) return;

    try {
      setError('');
      await deleteFlight(id);
      setItems((prev) => prev.filter((item) => item.id !== id));

      if (editingId === id) {
        resetForm();
      }

      showNotice('success', 'Рейс удалён', `Рейс #${id} был удалён`);
    } catch (err) {
      const message = err.message || 'Не удалось удалить рейс';
      setError(message);
      showNotice('error', 'Ошибка удаления', message);
    }
  };

  const validateFlightForm = () => {
    const now = new Date();
    const departure = new Date(formData.departure_datetime);
    const arrival = new Date(formData.arrival_datetime);

    if (!formData.airline_id) return 'Выберите авиакомпанию';
    if (!formData.route_id) return 'Выберите маршрут';
    if (!formData.aircraft_id) return 'Выберите самолёт';
    if (!formData.departure_datetime) return 'Укажите дату и время вылета';

    const departureWasChanged =
      !editingId || formData.departure_datetime !== originalDateValues.departure_datetime;

    if (departureWasChanged && departure < now) {
      return 'Дата и время вылета не могут быть в прошлом';
    }

    if (!calculatedDurationMinutes) {
      return 'Для выбранного маршрута нет данных о расстоянии или длительности полёта';
    }

    if (!formData.arrival_datetime) {
      return 'Система не смогла автоматически рассчитать время прилёта';
    }

    if (arrival <= departure) {
      return 'Дата и время прилёта должны быть позже даты и времени вылета';
    }

    if (Number(formData.total_seats) <= 0) {
      return 'Количество мест должно быть больше 0';
    }

    if (formData.available_seats === '' || Number(formData.available_seats) < 0) {
      return 'Количество свободных мест не может быть отрицательным';
    }

    if (Number(formData.available_seats) > Number(formData.total_seats)) {
      return 'Свободных мест не может быть больше, чем всего мест';
    }

    return '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    try {
      setSaving(true);
      setError('');

      const validationError = validateFlightForm();
      if (validationError) {
        setError(validationError);
        showNotice('error', 'Проверка формы', validationError);
        setSaving(false);
        return;
      }

      const payload = {
        airline_id: Number(formData.airline_id),
        route_id: Number(formData.route_id),
        aircraft_id: Number(formData.aircraft_id),
        departure_datetime: formData.departure_datetime,
        arrival_datetime: formData.arrival_datetime,
        total_seats: Number(formData.total_seats),
        available_seats: Number(formData.available_seats),
        flight_status: formData.flight_status,
      };

      if (editingId) {
        await updateFlight(editingId, payload);
        showNotice(
          'success',
          'Рейс обновлён',
          `Изменения по рейсу #${editingId} успешно сохранены`
        );
      } else {
        const createdFlight = await createFlight(payload);
        const createdNumber = createdFlight?.flight_number || 'новый номер сгенерирован';
        showNotice('success', 'Рейс создан', `Создан рейс ${createdNumber}`);
      }

      resetForm();
      await loadFlights(search);
    } catch (err) {
      const message = err.message || 'Не удалось сохранить изменения';
      setError(message);
      showNotice('error', 'Ошибка сохранения', message);
    } finally {
      setSaving(false);
    }
  };

  const airlineLabel = (airlineId) =>
    airlineMap.get(Number(airlineId))?.airline_name || `#${airlineId}`;

  const routeLabel = (routeId) => {
    const route = routeMap.get(Number(routeId));
    if (!route) return `#${routeId}`;

    const distanceKm = getRouteDistanceKm(route);

    return `${route.route_code || `#${route.id}`} • ${route.departure_city || '—'} → ${route.arrival_city || '—'}${
      distanceKm ? ` • ${distanceKm} км` : ''
    }`;
  };

  const aircraftLabel = (aircraftId, fallbackType = '') => {
    const aircraft = aircraftMap.get(Number(aircraftId));
    if (!aircraft) return fallbackType || '—';
    return `${aircraft.aircraft_code} • ${aircraft.aircraft_name}${aircraft.model_name ? ` • ${aircraft.model_name}` : ''}`;
  };

  const nowMinValue = getNowLocalInputValue();

  const departureMinValue =
    editingId && formData.departure_datetime && formData.departure_datetime < nowMinValue
      ? formData.departure_datetime
      : nowMinValue;

  const canEditAvailableSeats =
    Boolean(formData.aircraft_id) && Number(formData.total_seats) > 0;

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <div>
          <h1>Управление рейсами</h1>
          <p>Просмотр, создание, редактирование и удаление рейсов.</p>
        </div>
      </div>

      <form className="admin-toolbar" onSubmit={handleSearchSubmit}>
        <div className="admin-toolbar-left">
          <input
            type="text"
            placeholder="Поиск по рейсу, авиакомпании, городу, статусу"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button type="submit" className="admin-button">
            Найти
          </button>

          <button
            type="button"
            className="admin-button-secondary"
            onClick={resetForm}
          >
            {editingId ? 'Создать новый рейс' : 'Очистить форму'}
          </button>
        </div>
      </form>

      {error && (
        <div style={{ marginBottom: '16px' }}>
          <div className="message message--error">{error}</div>
        </div>
      )}

      {notice && (
        <div className={`admin-notice admin-notice--${notice.type}`}>
          <div className="admin-notice__accent" />

          <div className="admin-notice__icon" aria-hidden="true">
            {notice.type === 'success' ? '✔' : notice.type === 'error' ? '⚠' : 'ℹ'}
          </div>

          <div className="admin-notice__content">
            <div className="admin-notice__title">{notice.title}</div>
            {notice.text && <div className="admin-notice__text">{notice.text}</div>}
          </div>

          <button
            type="button"
            onClick={clearNotice}
            className="admin-notice__close"
            aria-label="Закрыть уведомление"
          >
            ✕
          </button>
        </div>
      )}

      <section className="admin-form-card">
        <h2>{editingId ? `Редактирование рейса #${editingId}` : 'Создание рейса'}</h2>
        <p style={{ marginTop: 0, color: '#64748b' }}>
          {editingId
            ? 'Измените параметры выбранного рейса и сохраните изменения.'
            : 'Заполните форму, чтобы добавить новый рейс. Номер рейса и время прилёта будут рассчитаны автоматически.'}
        </p>

        {selectedFlight && (
          <div className="admin-form-grid" style={{ marginBottom: '20px' }}>
            <div className="admin-field">
              <label>ID рейса</label>
              <input value={selectedFlight.id ?? ''} disabled />
            </div>

            <div className="admin-field">
              <label>Номер рейса</label>
              <input value={selectedFlight.flight_number ?? ''} disabled />
            </div>

            <div className="admin-field">
              <label>Авиакомпания</label>
              <input
                value={selectedFlight.airline_name ?? airlineLabel(selectedFlight.airline_id)}
                disabled
              />
            </div>

            <div className="admin-field">
              <label>Маршрут</label>
              <input
                value={`${selectedFlight.departure_city || '—'} → ${selectedFlight.arrival_city || '—'}`}
                disabled
              />
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="admin-form-grid">
            <div className="admin-field">
              <label>Авиакомпания</label>
              <select
                name="airline_id"
                value={formData.airline_id}
                onChange={handleChange}
                required
              >
                <option value="">Выберите авиакомпанию</option>
                {airlines.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.airline_name}
                  </option>
                ))}
              </select>
            </div>

            <div className="admin-field">
              <label>Маршрут</label>
              <select
                name="route_id"
                value={formData.route_id}
                onChange={handleChange}
                required
              >
                <option value="">Выберите маршрут</option>
                {routes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {routeLabel(item.id)}
                  </option>
                ))}
              </select>
            </div>

            <div className="admin-field">
              <label>Номер рейса</label>
              <input
                value={
                  editingId
                    ? selectedFlight?.flight_number || '—'
                    : 'Будет сгенерирован автоматически'
                }
                disabled
              />
            </div>

            <div className="admin-field">
              <label>Тип самолёта</label>
              <select
                name="aircraft_id"
                value={formData.aircraft_id}
                onChange={handleChange}
                required
              >
                <option value="">Выберите самолёт</option>
                {aircrafts.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.aircraft_code} • {item.aircraft_name}
                    {item.model_name ? ` • ${item.model_name}` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="admin-field">
              <label>Дата и время вылета</label>
              <input
                type="datetime-local"
                name="departure_datetime"
                value={formData.departure_datetime}
                onChange={handleChange}
                min={departureMinValue}
                required
              />
            </div>

            <div className="admin-field">
              <label>Дата и время прилёта</label>
              <input
                type="datetime-local"
                name="arrival_datetime"
                value={formData.arrival_datetime}
                disabled
                readOnly
              />
              <small style={{ color: '#64748b' }}>
                {calculatedDurationMinutes
                  ? `Рассчитано автоматически • ориентировочная длительность: ${formatDurationLabel(calculatedDurationMinutes)}`
                  : 'Будет рассчитано автоматически после выбора маршрута, самолёта и времени вылета'}
              </small>
            </div>

            <div className="admin-field">
              <label>Всего мест</label>
              <input
                type="number"
                min="1"
                name="total_seats"
                value={formData.total_seats}
                disabled
                readOnly
              />
              <small style={{ color: '#64748b' }}>
                Количество мест заполняется автоматически по выбранному самолёту
              </small>
            </div>

            <div className="admin-field">
              <label>Свободных мест</label>
              <input
                type="number"
                min="0"
                max={Number(formData.total_seats) || 0}
                name="available_seats"
                value={formData.available_seats}
                onChange={handleChange}
                required
                disabled={!canEditAvailableSeats}
              />
              <small style={{ color: '#64748b' }}>
                {!canEditAvailableSeats
                  ? 'Сначала выберите самолёт, чтобы получить общее количество мест'
                  : `Нельзя указать больше ${formData.total_seats}`}
              </small>
            </div>

            <div className="admin-field">
              <label>Статус рейса</label>
              <select
                name="flight_status"
                value={formData.flight_status}
                onChange={handleChange}
              >
                {FLIGHT_STATUS_OPTIONS.map((status) => (
                  <option key={status.value} value={status.value}>
                    {status.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="admin-form-actions">
            <button type="submit" className="admin-button" disabled={saving}>
              {saving
                ? 'Сохранение...'
                : editingId
                ? 'Сохранить изменения'
                : 'Создать рейс'}
            </button>

            <button
              type="button"
              className="admin-button-secondary"
              onClick={resetForm}
            >
              Отмена
            </button>
          </div>
        </form>
      </section>

      <section className="admin-table-card">
        <h2>Список рейсов</h2>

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
                    <th>Номер рейса</th>
                    <th>Маршрут</th>
                    <th>Авиакомпания</th>
                    <th>Самолёт</th>
                    <th>Вылет</th>
                    <th>Прилёт</th>
                    <th>Статус</th>
                    <th>Места</th>
                    <th>Действия</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedItems.map((item) => (
                    <tr key={item.id}>
                      <td>{item.id}</td>

                      <td>
                        <span
                          className="flight-number-badge"
                          title={`Номер рейса: ${item.flight_number}`}
                        >
                          {getFlightNumberLabel(item.flight_number)}
                        </span>
                      </td>

                      <td>
                        {item.departure_city || '—'} → {item.arrival_city || '—'}
                      </td>

                      <td>{item.airline_name || airlineLabel(item.airline_id)}</td>

                      <td>{aircraftLabel(item.aircraft_id, item.aircraft_type)}</td>

                      <td>{formatDateTime(item.departure_datetime)}</td>

                      <td>{formatDateTime(item.arrival_datetime)}</td>

                      <td>
                        <span className={getFlightStatusClassName(item.flight_status)}>
                          {FLIGHT_STATUS_LABELS[item.flight_status] || item.flight_status}
                        </span>
                      </td>

                      <td>
                        <span
                          className={getSeatsBadgeClassName(item.available_seats, item.total_seats)}
                          title={`Свободных мест: ${item.available_seats}, всего мест: ${item.total_seats}`}
                        >
                          {getSeatsBadgeLabel(item.available_seats, item.total_seats)}
                        </span>
                      </td>

                      <td>
                        <div className="admin-actions">
                          <button
                            type="button"
                            className="admin-icon-button"
                            onClick={() => handleEdit(item)}
                          >
                            ✏️
                          </button>

                          <button
                            type="button"
                            className="admin-icon-button delete"
                            onClick={() => handleDelete(item.id)}
                          >
                            🗑️
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="admin-pagination">
              <div className="admin-pagination__info">
                Показано <strong>{(currentPage - 1) * pageSize + 1}</strong>–
                <strong>{Math.min(currentPage * pageSize, filteredItems.length)}</strong> из{' '}
                <strong>{filteredItems.length}</strong>
              </div>

              <div className="admin-pagination__controls">
                <label className="admin-pagination__size">
                  <span>На странице</span>
                  <select
                    value={pageSize}
                    onChange={(e) => setPageSize(Number(e.target.value))}
                  >
                    <option value={5}>5</option>
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                  </select>
                </label>

                <button
                  type="button"
                  className="admin-pagination__btn"
                  onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                  disabled={currentPage === 1}
                >
                  Назад
                </button>

                <div className="admin-pagination__pages">
                  {visiblePages.map((page) => (
                    <button
                      key={page}
                      type="button"
                      className={`admin-pagination__page ${
                        page === currentPage ? 'admin-pagination__page--active' : ''
                      }`}
                      onClick={() => setCurrentPage(page)}
                    >
                      {page}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  className="admin-pagination__btn"
                  onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                  disabled={currentPage === totalPages}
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

export default FlightsManagement;