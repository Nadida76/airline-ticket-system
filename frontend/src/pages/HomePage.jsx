import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { fetchFlights, searchAirports } from '../api/client';
import './HomePage.css';

const CHECKIN_CLOSE_MINUTES = 60;
const AIRPORT_SEARCH_MIN_LENGTH = 2;
const AIRPORT_SEARCH_DELAY_MS = 350;

const QUICK_ROUTES = [
  { departure_city: 'Bissau', arrival_city: 'Dakar' },
  { departure_city: 'Bissau', arrival_city: 'Praia' },
  { departure_city: 'Bissau', arrival_city: 'Lisbon' },
  { departure_city: 'Dakar', arrival_city: 'Bissau' },
];

const SORT_OPTIONS = [
  { value: 'recommended', label: 'Рекомендуемые' },
  { value: 'price_asc', label: 'Сначала дешёвые' },
  { value: 'departure_asc', label: 'Ранний вылет' },
  { value: 'departure_desc', label: 'Поздний вылет' },
  { value: 'duration_asc', label: 'Быстрее в пути' },
  { value: 'seats_desc', label: 'Больше мест' },
];

const TIME_FILTERS = [
  { value: 'all', label: 'Любое время' },
  { value: 'morning', label: 'Утро' },
  { value: 'day', label: 'День' },
  { value: 'evening', label: 'Вечер' },
  { value: 'night', label: 'Ночь' },
];

const getTodayIsoDate = () => new Date().toISOString().split('T')[0];

const normalizeText = (value) => String(value || '').trim();

const normalizeCity = (value) =>
  normalizeText(value)
    .replace(/\s+/g, ' ')
    .replace(/^./, (char) => char.toUpperCase());

const normalizeAirportResults = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.results)) return data.results;
  return [];
};

const getAirportCityValue = (airport) =>
  airport?.city ||
  airport?.city_name ||
  airport?.airport_city ||
  '';

const getAirportCode = (airport) =>
  airport?.iata_code ||
  airport?.iataCode ||
  airport?.airport_code ||
  airport?.code ||
  airport?.icao_code ||
  '';

const getAirportTitle = (airport) => {
  const city = getAirportCityValue(airport);
  const code = getAirportCode(airport);

  if (city && code) return `${city} (${code})`;
  if (city) return city;
  if (code) return code;

  return airport?.airport_name || 'Аэропорт';
};

const getAirportSubtitle = (airport) => {
  const airportName = airport?.airport_name || '';
  const country = airport?.country || '';
  const timezone = airport?.timezone_name || '';

  return [airportName, country, timezone].filter(Boolean).join(' • ');
};

const getDateTime = (value) => {
  if (!value) return null;

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const formatDateTime = (value) => {
  const date = getDateTime(value);
  if (!date) return '—';

  try {
    return date.toLocaleString('ru-RU', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return value;
  }
};

const formatTime = (value) => {
  const date = getDateTime(value);
  if (!date) return '—';

  try {
    return date.toLocaleTimeString('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
};

const formatPrice = (price, currency = 'XOF') => {
  if (price == null || price === '') return '—';

  const numericPrice = Number(price);

  if (!Number.isFinite(numericPrice)) {
    return `${price} ${currency || ''}`.trim();
  }

  try {
    return new Intl.NumberFormat('ru-RU', {
      style: 'currency',
      currency: currency || 'XOF',
      maximumFractionDigits: 0,
    }).format(numericPrice);
  } catch {
    return `${numericPrice.toLocaleString('ru-RU')} ${currency || ''}`.trim();
  }
};

const formatDuration = (flight) => {
  if (flight?.duration) return flight.duration;

  const departure = getDateTime(flight?.departure_datetime);
  const arrival = getDateTime(flight?.arrival_datetime);

  if (!departure || !arrival) return '—';

  const minutes = Math.max(
    0,
    Math.round((arrival.getTime() - departure.getTime()) / 60000)
  );

  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;

  if (!hours) return `${rest} мин`;
  if (!rest) return `${hours} ч`;

  return `${hours} ч ${rest} мин`;
};

const getDurationMinutes = (flight) => {
  const departure = getDateTime(flight?.departure_datetime);
  const arrival = getDateTime(flight?.arrival_datetime);

  if (!departure || !arrival) return Number.POSITIVE_INFINITY;

  return Math.max(
    0,
    Math.round((arrival.getTime() - departure.getTime()) / 60000)
  );
};

const getTimeGroup = (dateValue) => {
  const date = getDateTime(dateValue);
  if (!date) return 'all';

  const hour = date.getHours();

  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'day';
  if (hour >= 17 && hour < 22) return 'evening';

  return 'night';
};

const getFlightAvailability = (flight, passengerCount) => {
  const now = new Date();
  const departure = getDateTime(flight?.departure_datetime);

  const availableSeats = Number(flight?.available_seats ?? 0);
  const price = Number(flight?.price ?? 0);
  const status = String(flight?.flight_status || '').toLowerCase();
  const requiredSeats = Number(passengerCount || 1);

  const isCancelled = status === 'cancelled';
  const isDeparted = status === 'departed' || status === 'arrived';
  const noSeats = availableSeats < requiredSeats;
  const noPrice = !Number.isFinite(price) || price <= 0;

  const minutesToDeparture = departure
    ? Math.floor((departure.getTime() - now.getTime()) / 60000)
    : null;

  const checkinClosed =
    minutesToDeparture !== null &&
    minutesToDeparture <= CHECKIN_CLOSE_MINUTES;

  const alreadyGone = departure && departure <= now;

  let reason = '';
  let badgeClass = 'flight-status-badge--available';
  let badgeText = 'Доступен';

  if (isCancelled) {
    reason = 'Рейс отменён';
    badgeClass = 'flight-status-badge--unavailable';
    badgeText = 'Отменён';
  } else if (isDeparted || alreadyGone) {
    reason = 'Рейс уже вылетел';
    badgeClass = 'flight-status-badge--unavailable';
    badgeText = 'Вылетел';
  } else if (noSeats) {
    reason = 'Недостаточно свободных мест';
    badgeClass = 'flight-status-badge--unavailable';
    badgeText = 'Нет мест';
  } else if (noPrice) {
    reason = 'Для рейса ещё не настроен тариф';
    badgeClass = 'flight-status-badge--unavailable';
    badgeText = 'Нет тарифа';
  } else if (checkinClosed) {
    reason = 'Регистрация на этот рейс уже закрыта';
    badgeClass = 'flight-status-badge--closed';
    badgeText = 'Регистрация закрыта';
  }

  return {
    visible: !reason,
    blocked: Boolean(reason),
    reason,
    checkinClosed,
    badgeClass,
    badgeText,
    minutesToDeparture,
  };
};

const enrichFlight = (flight, passengerCount) => {
  const availability = getFlightAvailability(flight, passengerCount);
  const durationMinutes = getDurationMinutes(flight);
  const price = Number(flight?.price ?? 0);
  const availableSeats = Number(flight?.available_seats ?? 0);

  return {
    ...flight,
    durationLabel: formatDuration(flight),
    durationMinutes,
    normalizedPrice: Number.isFinite(price)
      ? price
      : Number.POSITIVE_INFINITY,
    availableSeats,
    timeGroup: getTimeGroup(flight?.departure_datetime),
    availability_badge_text: availability.badgeText,
    availability_badge_class: availability.badgeClass,
    unavailable_reason: availability.reason,
    checkin_closed: availability.checkinClosed,
    isAvailableForBooking: availability.visible,
  };
};

const sortFlights = (items, sortBy) => {
  const next = [...items];

  switch (sortBy) {
    case 'price_asc':
      return next.sort((a, b) => a.normalizedPrice - b.normalizedPrice);

    case 'departure_asc':
      return next.sort(
        (a, b) =>
          (getDateTime(a.departure_datetime)?.getTime() || 0) -
          (getDateTime(b.departure_datetime)?.getTime() || 0)
      );

    case 'departure_desc':
      return next.sort(
        (a, b) =>
          (getDateTime(b.departure_datetime)?.getTime() || 0) -
          (getDateTime(a.departure_datetime)?.getTime() || 0)
      );

    case 'duration_asc':
      return next.sort((a, b) => a.durationMinutes - b.durationMinutes);

    case 'seats_desc':
      return next.sort((a, b) => b.availableSeats - a.availableSeats);

    case 'recommended':
    default:
      return next.sort((a, b) => {
        const aScore =
          a.normalizedPrice + a.durationMinutes * 15 - a.availableSeats * 25;

        const bScore =
          b.normalizedPrice + b.durationMinutes * 15 - b.availableSeats * 25;

        return aScore - bScore;
      });
  }
};

const getAirlineOptions = (items) => {
  const names = new Set();

  items.forEach((item) => {
    if (item.airline_name) names.add(item.airline_name);
  });

  return Array.from(names).sort((a, b) => a.localeCompare(b));
};

const HomePage = () => {
  const navigate = useNavigate();
  const today = useMemo(() => getTodayIsoDate(), []);

  const [rawFlights, setRawFlights] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState('');

  const [activeAirportField, setActiveAirportField] = useState(null);

  const [airportSuggestions, setAirportSuggestions] = useState({
    departure_city: [],
    arrival_city: [],
  });

  const [airportLoading, setAirportLoading] = useState({
    departure_city: false,
    arrival_city: false,
  });

  const [searchParams, setSearchParams] = useState({
    departure_city: '',
    arrival_city: '',
    departure_date: today,
    passengers: 1,
  });

  const [filters, setFilters] = useState({
    sortBy: 'recommended',
    timeOfDay: 'all',
    airline: 'all',
    maxPrice: '',
    showUnavailable: true,
  });

  const loadAirportSuggestions = async (fieldName, query) => {
    const q = normalizeText(query);

    if (q.length < AIRPORT_SEARCH_MIN_LENGTH) {
      setAirportSuggestions((prev) => ({
        ...prev,
        [fieldName]: [],
      }));

      setAirportLoading((prev) => ({
        ...prev,
        [fieldName]: false,
      }));

      return;
    }

    setAirportLoading((prev) => ({
      ...prev,
      [fieldName]: true,
    }));

    try {
      console.log('AIRPORT SEARCH:', fieldName, q);

      const data = await searchAirports(q);

      console.log('AIRPORT RESPONSE:', data);

      const results = normalizeAirportResults(data).slice(0, 8);

      setAirportSuggestions((prev) => ({
        ...prev,
        [fieldName]: results,
      }));
    } catch (err) {
      console.error('AIRPORT SEARCH ERROR:', err);

      setAirportSuggestions((prev) => ({
        ...prev,
        [fieldName]: [],
      }));
    } finally {
      setAirportLoading((prev) => ({
        ...prev,
        [fieldName]: false,
      }));
    }
  };

  useEffect(() => {
    const query = normalizeText(searchParams.departure_city);

    const timer = window.setTimeout(() => {
      loadAirportSuggestions('departure_city', query);
    }, AIRPORT_SEARCH_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [searchParams.departure_city]);

  useEffect(() => {
    const query = normalizeText(searchParams.arrival_city);

    const timer = window.setTimeout(() => {
      loadAirportSuggestions('arrival_city', query);
    }, AIRPORT_SEARCH_DELAY_MS);

    return () => window.clearTimeout(timer);
  }, [searchParams.arrival_city]);

  const enrichedFlights = useMemo(
    () =>
      rawFlights.map((flight) =>
        enrichFlight(flight, searchParams.passengers)
      ),
    [rawFlights, searchParams.passengers]
  );

  const availableFlights = useMemo(
    () => enrichedFlights.filter((flight) => flight.isAvailableForBooking),
    [enrichedFlights]
  );

  const unavailableFlights = useMemo(
    () => enrichedFlights.filter((flight) => !flight.isAvailableForBooking),
    [enrichedFlights]
  );

  const airlineOptions = useMemo(
    () => getAirlineOptions(enrichedFlights),
    [enrichedFlights]
  );

  const filteredAvailableFlights = useMemo(() => {
    const maxPrice = filters.maxPrice ? Number(filters.maxPrice) : null;

    const filtered = availableFlights.filter((flight) => {
      if (filters.timeOfDay !== 'all' && flight.timeGroup !== filters.timeOfDay) {
        return false;
      }

      if (filters.airline !== 'all' && flight.airline_name !== filters.airline) {
        return false;
      }

      if (maxPrice && flight.normalizedPrice > maxPrice) {
        return false;
      }

      return true;
    });

    return sortFlights(filtered, filters.sortBy);
  }, [availableFlights, filters]);

  const minPrice = useMemo(() => {
    if (!availableFlights.length) return null;

    return Math.min(...availableFlights.map((flight) => flight.normalizedPrice));
  }, [availableFlights]);

  const earliestFlight = useMemo(() => {
    if (!availableFlights.length) return null;

    return [...availableFlights].sort(
      (a, b) =>
        (getDateTime(a.departure_datetime)?.getTime() || 0) -
        (getDateTime(b.departure_datetime)?.getTime() || 0)
    )[0];
  }, [availableFlights]);

  const handleChange = (e) => {
    const { name, value } = e.target;

    setSearchParams((prev) => ({
      ...prev,
      [name]: name === 'passengers' ? Number(value) : value,
    }));

    if (name === 'departure_city' || name === 'arrival_city') {
      setActiveAirportField(name);
    }
  };

  const handleAirportSelect = (fieldName, airport) => {
    const cityValue = getAirportCityValue(airport);

    if (!cityValue) return;

    setSearchParams((prev) => ({
      ...prev,
      [fieldName]: cityValue,
    }));

    setAirportSuggestions((prev) => ({
      ...prev,
      [fieldName]: [],
    }));

    setActiveAirportField(null);
  };

  const handleFilterChange = (e) => {
    const { name, value, type, checked } = e.target;

    setFilters((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
  };

  const handleSwap = () => {
    setSearchParams((prev) => ({
      ...prev,
      departure_city: prev.arrival_city,
      arrival_city: prev.departure_city,
    }));

    setAirportSuggestions({
      departure_city: [],
      arrival_city: [],
    });

    setActiveAirportField(null);
  };

  const applyQuickRoute = (route) => {
    setSearchParams((prev) => ({
      ...prev,
      departure_city: route.departure_city,
      arrival_city: route.arrival_city,
    }));

    setAirportSuggestions({
      departure_city: [],
      arrival_city: [],
    });

    setActiveAirportField(null);
  };

  const validateSearch = () => {
    if (!normalizeText(searchParams.departure_city)) {
      return 'Укажите город вылета';
    }

    if (!normalizeText(searchParams.arrival_city)) {
      return 'Укажите город прибытия';
    }

    if (
      normalizeText(searchParams.departure_city).toLowerCase() ===
      normalizeText(searchParams.arrival_city).toLowerCase()
    ) {
      return 'Город вылета и город прибытия не должны совпадать';
    }

    if (!searchParams.departure_date) {
      return 'Укажите дату вылета';
    }

    if (searchParams.departure_date < today) {
      return 'Дата вылета не может быть в прошлом';
    }

    if (Number(searchParams.passengers) < 1) {
      return 'Количество пассажиров должно быть не меньше 1';
    }

    if (Number(searchParams.passengers) > 9) {
      return 'За один заказ можно выбрать не более 9 пассажиров';
    }

    return '';
  };

  const handleSearch = async (e) => {
    e.preventDefault();

    const validationError = validateSearch();

    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    setError('');
    setSearched(true);
    setRawFlights([]);

    try {
      const requestParams = {
        ...searchParams,
        departure_city: normalizeCity(searchParams.departure_city),
        arrival_city: normalizeCity(searchParams.arrival_city),
        passengers: Number(searchParams.passengers || 1),
      };

      const results = await fetchFlights(requestParams);
      setRawFlights(Array.isArray(results) ? results : []);
    } catch (err) {
      setRawFlights([]);
      setError(err.message || 'Ошибка при поиске рейсов');
    } finally {
      setLoading(false);
    }
  };

  const renderAirportSuggestions = (fieldName) => {
    const query = normalizeText(searchParams[fieldName]);

    if (
      activeAirportField !== fieldName ||
      query.length < AIRPORT_SEARCH_MIN_LENGTH
    ) {
      return null;
    }

    const suggestions = airportSuggestions[fieldName] || [];
    const isLoading = airportLoading[fieldName];

    return (
      <div className="airport-suggestions">
        {isLoading ? (
          <div className="airport-suggestions__state">
            Поиск городов и аэропортов...
          </div>
        ) : suggestions.length > 0 ? (
          suggestions.map((airport, index) => {
            const code = getAirportCode(airport);
            const title = getAirportTitle(airport);
            const subtitle = getAirportSubtitle(airport);

            return (
              <button
                key={`${fieldName}-${airport.id || code || index}`}
                type="button"
                className="airport-suggestion"
                onMouseDown={(event) => {
                  event.preventDefault();
                  handleAirportSelect(fieldName, airport);
                }}
              >
                <div className="airport-suggestion__main">
                  <strong>{title}</strong>

                  {code && (
                    <span className="airport-suggestion__code">
                      {code}
                    </span>
                  )}
                </div>

                {subtitle && (
                  <span className="airport-suggestion__subtitle">
                    {subtitle}
                  </span>
                )}
              </button>
            );
          })
        ) : (
          <div className="airport-suggestions__state">
            Ничего не найдено
          </div>
        )}
      </div>
    );
  };

  const goToBooking = (flight) => {
    if (!flight?.isAvailableForBooking) return;

    navigate(`/booking/${flight.id}`, {
      state: { flight },
    });
  };

  const isTodaySearch = searchParams.departure_date === today;

  return (
    <div className="home-page">
      <section className="home-hero">
        <div className="home-hero__overlay" />

        <div className="home-hero__content">
          <div className="home-hero__text">
            <span className="home-hero__badge">Airline Ticket System</span>

            <h1>Найдите рейс и оформите билет онлайн</h1>

            <p>
              Быстрый поиск авиабилетов с проверкой свободных мест, статуса
              рейса, тарифа и возможности бронирования.
            </p>

            <div className="hero-stats">
              <div>
                <strong>24/7</strong>
                <span>онлайн-бронирование</span>
              </div>

              <div>
                <strong>12 ч</strong>
                <span>удержание брони</span>
              </div>

              <div>
                <strong>XOF</strong>
                <span>локальная валюта</span>
              </div>
            </div>
          </div>

          <form className="flight-search-panel" onSubmit={handleSearch}>
            <div className="flight-search-panel__top">
              <div>
                <span>Поиск рейсов</span>
                <strong>Маршрут и дата</strong>
              </div>

              <button
                type="button"
                className="mini-link-btn"
                onClick={() => navigate('/my-bookings')}
              >
                Мои бронирования
              </button>
            </div>

            <div className="search-main-grid">
              <div className="search-field search-field--city search-field--from airport-search-field">
                <label>Откуда</label>
                <input
                  type="text"
                  name="departure_city"
                  placeholder="Bissau"
                  value={searchParams.departure_city}
                  onChange={handleChange}
                  onFocus={() => setActiveAirportField('departure_city')}
                  onBlur={() => {
                    window.setTimeout(() => setActiveAirportField(null), 160);
                  }}
                  autoComplete="off"
                  aria-autocomplete="list"
                  required
                />
                
                {renderAirportSuggestions('departure_city')}
              </div>

              <button
                type="button"
                className="swap-route-btn"
                onClick={handleSwap}
                title="Поменять местами"
              >
                ⇄
              </button>

              <div className="search-field search-field--city search-field--to airport-search-field">
                <label>Куда</label>
                <input
                  type="text"
                  name="arrival_city"
                  placeholder="Dakar"
                  value={searchParams.arrival_city}
                  onChange={handleChange}
                  onFocus={() => setActiveAirportField('arrival_city')}
                  onBlur={() => {
                    window.setTimeout(() => setActiveAirportField(null), 160);
                  }}
                  autoComplete="off"
                  aria-autocomplete="list"
                  required
                />

                {renderAirportSuggestions('arrival_city')}
              </div>

              <div className="search-field search-field--date">
                <label>Дата вылета</label>
                <input
                  type="date"
                  name="departure_date"
                  min={today}
                  value={searchParams.departure_date}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="search-field search-field--passengers">
                <label>Пассажиры</label>
                <input
                  type="number"
                  name="passengers"
                  min="1"
                  max="9"
                  value={searchParams.passengers}
                  onChange={handleChange}
                  required
                />
              </div>
            </div>

            <div className="quick-routes">
              <span>Популярные:</span>

              {QUICK_ROUTES.map((route) => (
                <button
                  key={`${route.departure_city}-${route.arrival_city}`}
                  type="button"
                  onClick={() => applyQuickRoute(route)}
                >
                  {route.departure_city} → {route.arrival_city}
                </button>
              ))}
            </div>

            {error && (
              <div className="home-message home-message--error">{error}</div>
            )}

            <button className="search-submit-btn" type="submit" disabled={loading}>
              {loading ? 'Ищем доступные рейсы...' : 'Найти рейсы'}
            </button>
          </form>
        </div>
      </section>

      <main className="home-container">
        <section className="results-dashboard">
          <article className="dashboard-card">
            <span>Найдено</span>
            <strong>{searched ? enrichedFlights.length : '—'}</strong>
            <p>всего рейсов</p>
          </article>

          <article className="dashboard-card dashboard-card--success">
            <span>Доступно</span>
            <strong>{searched ? availableFlights.length : '—'}</strong>
            <p>можно оформить</p>
          </article>

          <article className="dashboard-card">
            <span>Лучшая цена</span>
            <strong>
              {minPrice
                ? formatPrice(minPrice, availableFlights[0]?.currency_code || 'XOF')
                : '—'}
            </strong>
            <p>среди доступных</p>
          </article>

          <article className="dashboard-card">
            <span>Ближайший вылет</span>
            <strong>
              {earliestFlight ? formatTime(earliestFlight.departure_datetime) : '—'}
            </strong>
            <p>
              {earliestFlight
                ? formatDateTime(earliestFlight.departure_datetime)
                : 'после поиска'}
            </p>
          </article>
        </section>

        <section className="results-layout">
          <aside className="filters-card">
            <div className="section-title">
              <span>Фильтры</span>
              <h2>Уточнить поиск</h2>
            </div>

            <div className="filter-group">
              <label>Сортировка</label>
              <select
                name="sortBy"
                value={filters.sortBy}
                onChange={handleFilterChange}
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-group">
              <label>Время вылета</label>
              <select
                name="timeOfDay"
                value={filters.timeOfDay}
                onChange={handleFilterChange}
              >
                {TIME_FILTERS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-group">
              <label>Авиакомпания</label>
              <select
                name="airline"
                value={filters.airline}
                onChange={handleFilterChange}
              >
                <option value="all">Все авиакомпании</option>

                {airlineOptions.map((airline) => (
                  <option key={airline} value={airline}>
                    {airline}
                  </option>
                ))}
              </select>
            </div>

            <div className="filter-group">
              <label>Цена до</label>
              <input
                type="number"
                min="0"
                name="maxPrice"
                placeholder="Например: 120000"
                value={filters.maxPrice}
                onChange={handleFilterChange}
              />
            </div>

            <label className="filter-check">
              <input
                type="checkbox"
                name="showUnavailable"
                checked={filters.showUnavailable}
                onChange={handleFilterChange}
              />
              <span>Показывать недоступные рейсы</span>
            </label>
          </aside>

          <section className="results-card">
            <div className="results-card__header">
              <div className="section-title">
                <span>Результаты</span>
                <h2>Доступные рейсы</h2>
              </div>

              <p>
                {searched
                  ? `Подходит для оформления: ${filteredAvailableFlights.length}`
                  : 'Введите маршрут и дату, чтобы увидеть предложения.'}
              </p>
            </div>

            {!searched && (
              <div className="empty-state">
                <div>
                  <div className="empty-state__icon">✈</div>
                  <h3>Начните поиск</h3>
                  <p>
                    Введите маршрут, дату и количество пассажиров. Здесь
                    появятся рейсы для оформления.
                  </p>
                </div>
              </div>
            )}

            {loading && (
              <div className="flight-skeleton-list">
                {[1, 2, 3].map((item) => (
                  <div className="flight-skeleton" key={item} />
                ))}
              </div>
            )}

            {searched &&
              !loading &&
              filteredAvailableFlights.length === 0 &&
              !error && (
                <div className="empty-state">
                  <div>
                    <div className="empty-state__icon">⌕</div>
                    <h3>Подходящие рейсы не найдены</h3>
                    <p>
                      По выбранным параметрам сейчас нет доступных рейсов для
                      оформления.
                    </p>

                    <div className="empty-state__hint">
                      {isTodaySearch ? (
                        <>
                          Возможные причины: рейс уже вылетел, регистрация
                          закрыта, недостаточно мест или не настроен тариф.
                        </>
                      ) : (
                        <>
                          Возможные причины: нет свободных мест, рейс отменён
                          или продажа пока недоступна.
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}

            {filteredAvailableFlights.length > 0 && (
              <div className="flights-list">
                {filteredAvailableFlights.map((flight) => (
                  <article className="flight-card" key={flight.id}>
                    <div className="flight-card__header">
                      <div>
                        <span className="flight-card__eyebrow">
                          {flight.airline_name || 'Авиакомпания'}
                        </span>

                        <h3>{flight.flight_number || `Рейс #${flight.id}`}</h3>
                      </div>

                      <div className="flight-card__price">
                        <span>за пассажира</span>
                        <strong>
                          {formatPrice(flight.price, flight.currency_code || 'XOF')}
                        </strong>
                      </div>
                    </div>

                    <div className="flight-timeline">
                      <div className="flight-time-point">
                        <strong>{formatTime(flight.departure_datetime)}</strong>
                        <span>{flight.departure_city || '—'}</span>
                        <em>{flight.departure_airport_code || 'Departure'}</em>
                      </div>

                      <div className="flight-line">
                        <span />
                        <b>{flight.durationLabel}</b>
                      </div>

                      <div className="flight-time-point flight-time-point--right">
                        <strong>{formatTime(flight.arrival_datetime)}</strong>
                        <span>{flight.arrival_city || '—'}</span>
                        <em>{flight.arrival_airport_code || 'Arrival'}</em>
                      </div>
                    </div>

                    <div className="flight-info-grid">
                      <div>
                        <span>Дата вылета</span>
                        <strong>{formatDateTime(flight.departure_datetime)}</strong>
                      </div>

                      <div>
                        <span>Свободных мест</span>
                        <strong>{flight.available_seats ?? '—'}</strong>
                      </div>

                      <div>
                        <span>Класс</span>
                        <strong>{flight.class_name || '—'}</strong>
                      </div>

                      <div>
                        <span>Багаж</span>
                        <strong>{flight.included_baggage_kg ?? 0} кг</strong>
                      </div>
                    </div>

                    <div className="flight-card__footer">
                      <span
                        className={`flight-status-badge ${flight.availability_badge_class}`}
                      >
                        {flight.availability_badge_text}
                      </span>

                      <button
                        className="select-flight-btn"
                        onClick={() => goToBooking(flight)}
                      >
                        Выбрать рейс
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {searched &&
              filters.showUnavailable &&
              unavailableFlights.length > 0 && (
                <div className="unavailable-section">
                  <div className="section-title">
                    <span>Ограничения</span>
                    <h2>Недоступные рейсы</h2>
                  </div>

                  <p className="unavailable-section__text">
                    Эти рейсы найдены системой, но сейчас их нельзя оформить
                    из-за статуса, нехватки мест, закрытой регистрации или
                    отсутствия тарифа.
                  </p>

                  <div className="flights-list flights-list--compact">
                    {unavailableFlights.map((flight) => (
                      <article
                        className="flight-card flight-card--disabled"
                        key={`hidden-${flight.id}`}
                      >
                        <div className="flight-card__header">
                          <div>
                            <span className="flight-card__eyebrow">
                              {flight.airline_name || 'Авиакомпания'}
                            </span>

                            <h3>
                              {flight.flight_number || `Рейс #${flight.id}`}
                            </h3>
                          </div>

                          <span
                            className={`flight-status-badge ${flight.availability_badge_class}`}
                          >
                            {flight.availability_badge_text}
                          </span>
                        </div>

                        <div className="flight-disabled-route">
                          <strong>
                            {flight.departure_city || '—'} →{' '}
                            {flight.arrival_city || '—'}
                          </strong>

                          <span>{formatDateTime(flight.departure_datetime)}</span>
                        </div>

                        <div className="flight-unavailable-reason">
                          {flight.unavailable_reason || 'Рейс сейчас недоступен'}
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              )}
          </section>
        </section>
      </main>
    </div>
  );
};

export default HomePage;