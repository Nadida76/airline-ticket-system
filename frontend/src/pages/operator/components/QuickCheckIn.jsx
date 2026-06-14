import { useMemo, useState } from 'react';
import {
  getFlightOccupiedSeats,
  getPassengerCheckInFlights,
} from '../../../api/operator';
import './QuickCheckIn.css';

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

const normalizeSeat = (value) => {
  return String(value || '')
    .toUpperCase()
    .replace(/\s+/g, '')
    .replace(/[^A-Z0-9-]/g, '');
};

const getPassengerLabel = (passenger) => {
  if (!passenger) return '—';

  const fullName = [
    passenger.last_name,
    passenger.first_name,
    passenger.middle_name,
  ]
    .filter(Boolean)
    .join(' ')
    .trim();

  return fullName || `Пассажир #${passenger.id}`;
};

const QuickCheckIn = ({ onCheckIn, onSearchPassenger, onClose }) => {
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [availableFlights, setAvailableFlights] = useState([]);
  const [occupiedSeats, setOccupiedSeats] = useState([]);

  const [selectedPassenger, setSelectedPassenger] = useState(null);
  const [selectedFlightId, setSelectedFlightId] = useState('');
  const [seatNumber, setSeatNumber] = useState('');

  const [searchLoading, setSearchLoading] = useState(false);
  const [flightsLoading, setFlightsLoading] = useState(false);
  const [seatsLoading, setSeatsLoading] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);

  const [searchError, setSearchError] = useState('');
  const [flightError, setFlightError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const selectedFlight = useMemo(() => {
    return (
      availableFlights.find(
        (flight) => String(flight.flight_id) === String(selectedFlightId)
      ) || null
    );
  }, [availableFlights, selectedFlightId]);

  const isSeatOccupied = useMemo(() => {
    const normalized = normalizeSeat(seatNumber);
    return normalized
      ? occupiedSeats.map((seat) => String(seat).toUpperCase()).includes(normalized)
      : false;
  }, [occupiedSeats, seatNumber]);

  const resetFlightState = () => {
    setAvailableFlights([]);
    setOccupiedSeats([]);
    setSelectedFlightId('');
    setSeatNumber('');
    setFlightError('');
    setSubmitError('');
    setSuccessMessage('');
  };

  const handleSearch = async () => {
    const trimmed = query.trim();

    if (!trimmed) {
      setSearchError(
        'Введите имя, фамилию, номер документа или другой поисковый запрос.'
      );
      setSearchResults([]);
      return;
    }

    try {
      setSearchLoading(true);
      setSearchError('');
      setSubmitError('');
      setSuccessMessage('');
      resetFlightState();
      setSelectedPassenger(null);

      const data = await onSearchPassenger(trimmed);
      const normalized = Array.isArray(data) ? data : [];
      setSearchResults(normalized);

      if (!normalized.length) {
        setSearchError('Пассажиры не найдены. Проверьте запрос.');
      }
    } catch (err) {
      setSearchResults([]);
      setSearchError(err.message || 'Не удалось выполнить поиск пассажира.');
    } finally {
      setSearchLoading(false);
    }
  };

  const handlePassengerSelect = async (passenger) => {
    try {
      setSelectedPassenger(passenger);
      setFlightsLoading(true);
      setFlightError('');
      setSubmitError('');
      setSuccessMessage('');
      setAvailableFlights([]);
      setOccupiedSeats([]);
      setSelectedFlightId('');
      setSeatNumber('');

      let flights = await getPassengerCheckInFlights(passenger.id, 12, 48);

      if (!Array.isArray(flights) || flights.length === 0) {
        flights = await getPassengerCheckInFlights(passenger.id, 12, 48);

        if (Array.isArray(flights) && flights.length > 0) {
          setFlightError(
            'На сегодня рейсов для регистрации нет. Показаны ближайшие доступные рейсы пассажира.'
          );
        } else {
          setFlightError(
            'У этого пассажира нет доступных рейсов для регистрации.'
          );
        }
      }

      setAvailableFlights(Array.isArray(flights) ? flights : []);
    } catch (err) {
      setAvailableFlights([]);
      setFlightError(
        err.message || 'Не удалось загрузить доступные рейсы пассажира.'
      );
    } finally {
      setFlightsLoading(false);
    }
  };

  const handleFlightChange = async (flightId) => {
    setSelectedFlightId(flightId);
    setSeatNumber('');
    setOccupiedSeats([]);
    setSubmitError('');
    setSuccessMessage('');

    if (!flightId) return;

    try {
      setSeatsLoading(true);
      const result = await getFlightOccupiedSeats(flightId);
      setOccupiedSeats(
        Array.isArray(result?.occupied_seats) ? result.occupied_seats : []
      );
    } catch (err) {
      setOccupiedSeats([]);
      setSubmitError(
        err.message || 'Не удалось загрузить занятые места по выбранному рейсу.'
      );
    } finally {
      setSeatsLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    setSubmitError('');
    setSuccessMessage('');

    if (!selectedPassenger) {
      setSubmitError('Сначала выберите пассажира.');
      return;
    }

    if (!selectedFlightId) {
      setSubmitError('Выберите доступный рейс.');
      return;
    }

    const normalizedSeat = normalizeSeat(seatNumber);
    if (!normalizedSeat) {
      setSubmitError('Укажите место для регистрации.');
      return;
    }

    if (isSeatOccupied) {
      setSubmitError('Это место уже занято. Выберите другое место.');
      return;
    }

    try {
      setSubmitLoading(true);
      await onCheckIn(selectedPassenger, Number(selectedFlightId), normalizedSeat);
      setSuccessMessage('Регистрация успешно выполнена.');
    } catch (err) {
      setSubmitError(err.message || 'Не удалось выполнить регистрацию.');
    } finally {
      setSubmitLoading(false);
    }
  };

  return (
    <div className="qc-modal-backdrop" onClick={onClose}>
      <div
        className="qc-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-checkin-title"
      >
        <div className="qc-modal__header">
          <div>
            <span className="qc-badge">Quick Check-in</span>
            <h2 id="quick-checkin-title">Быстрая регистрация пассажира</h2>
            <p>
              Найдите пассажира, выберите один из его доступных рейсов и
              назначьте место для завершения регистрации.
            </p>
          </div>

          <button
            type="button"
            className="qc-close-btn"
            onClick={onClose}
            aria-label="Закрыть"
          >
            ×
          </button>
        </div>

        <div className="qc-layout">
          <section className="qc-card">
            <div className="qc-section-head">
              <h3>1. Поиск пассажира</h3>
              <p>Введите имя, фамилию, email, телефон или номер документа.</p>
            </div>

            <div className="qc-search-row">
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSearch();
                  }
                }}
                placeholder="Например: Ivanov или AB123456"
                className="qc-input"
              />

              <button
                type="button"
                className="qc-primary-btn"
                onClick={handleSearch}
                disabled={searchLoading}
              >
                {searchLoading ? 'Поиск...' : 'Найти'}
              </button>
            </div>

            {searchError && (
              <div className="qc-message qc-message--error">{searchError}</div>
            )}

            <div className="qc-results">
              {searchResults.length === 0 ? (
                <div className="qc-empty">
                  <div className="qc-empty__icon">🔎</div>
                  <strong>Результаты поиска появятся здесь</strong>
                  <p>После поиска выберите пассажира из списка.</p>
                </div>
              ) : (
                searchResults.map((passenger) => {
                  const isActive =
                    Number(selectedPassenger?.id) === Number(passenger.id);

                  return (
                    <button
                      key={passenger.id}
                      type="button"
                      className={`qc-result-card ${
                        isActive ? 'qc-result-card--active' : ''
                      }`}
                      onClick={() => handlePassengerSelect(passenger)}
                    >
                      <div className="qc-result-card__main">
                        <strong>{getPassengerLabel(passenger)}</strong>
                        <span>ID: {passenger.id}</span>
                        {passenger.document_number && (
                          <span>Документ: {passenger.document_number}</span>
                        )}
                        {passenger.email && <span>Email: {passenger.email}</span>}
                      </div>

                      <div className="qc-result-card__side">
                        {isActive ? 'Выбран' : 'Выбрать'}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </section>

          <form className="qc-card" onSubmit={handleSubmit}>
            <div className="qc-section-head">
              <h3>2. Рейс и место</h3>
              <p>
                Доступны только те рейсы, на которые у выбранного пассажира
                реально есть билет.
              </p>
            </div>

            <div className="qc-summary">
              <div className="qc-summary__row">
                <span>Пассажир</span>
                <strong>{getPassengerLabel(selectedPassenger)}</strong>
              </div>

              <div className="qc-summary__row">
                <span>Выбранный рейс</span>
                <strong>
                  {selectedFlight
                    ? `${selectedFlight.departure_city || '—'} → ${
                        selectedFlight.arrival_city || '—'
                      }`
                    : '—'}
                </strong>
              </div>

              <div className="qc-summary__row">
                <span>Билет</span>
                <strong>{selectedFlight?.ticket_number || '—'}</strong>
              </div>

              <div className="qc-summary__row">
                <span>Вылет</span>
                <strong>{formatDateTime(selectedFlight?.departure_datetime)}</strong>
              </div>
            </div>

            {flightsLoading && (
              <div className="qc-message">Загрузка доступных рейсов...</div>
            )}

            {flightError && (
              <div className="qc-message qc-message--warning">{flightError}</div>
            )}

            <div className="qc-field">
              <label htmlFor="qc-flight">Рейс пассажира</label>
              <select
                id="qc-flight"
                value={selectedFlightId}
                onChange={(e) => handleFlightChange(e.target.value)}
                className="qc-select"
                disabled={!selectedPassenger || flightsLoading || !availableFlights.length}
              >
                <option value="">Выберите рейс</option>
                {availableFlights.map((flight) => (
                  <option key={flight.ticket_id} value={flight.flight_id}>
                    {(flight.flight_number || '—') +
                      ' • ' +
                      (flight.departure_city || '—') +
                      ' → ' +
                      (flight.arrival_city || '—') +
                      ' • ' +
                      formatDateTime(flight.departure_datetime)}
                  </option>
                ))}
              </select>
            </div>

            <div className="qc-field">
              <label htmlFor="qc-seat">Место</label>
              <input
                id="qc-seat"
                type="text"
                value={seatNumber}
                onChange={(e) => {
                  setSeatNumber(normalizeSeat(e.target.value));
                  setSubmitError('');
                  setSuccessMessage('');
                }}
                placeholder="Например: 12A"
                className="qc-input"
                maxLength={6}
                disabled={!selectedFlightId}
              />
            </div>

            {seatsLoading && (
              <div className="qc-message">Загрузка занятых мест...</div>
            )}

            {!!selectedFlightId && !seatsLoading && (
              <div className="qc-occupied-box">
                <div className="qc-occupied-box__head">
                  <strong>Занятые места</strong>
                  <span>{occupiedSeats.length}</span>
                </div>

                {occupiedSeats.length === 0 ? (
                  <p className="qc-occupied-box__empty">
                    Пока занятых мест нет.
                  </p>
                ) : (
                  <div className="qc-seat-tags">
                    {occupiedSeats.slice(0, 30).map((seat) => (
                      <span key={seat} className="qc-seat-tag">
                        {seat}
                      </span>
                    ))}
                    {occupiedSeats.length > 30 && (
                      <span className="qc-seat-tag qc-seat-tag--muted">
                        +{occupiedSeats.length - 30}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            {isSeatOccupied && (
              <div className="qc-message qc-message--error">
                Это место уже занято. Выберите другое.
              </div>
            )}

            {submitError && (
              <div className="qc-message qc-message--error">{submitError}</div>
            )}

            {successMessage && (
              <div className="qc-message qc-message--success">{successMessage}</div>
            )}

            <div className="qc-actions">
              <button
                type="button"
                className="qc-secondary-btn"
                onClick={onClose}
              >
                Закрыть
              </button>

              <button
                type="submit"
                className="qc-primary-btn"
                disabled={
                  submitLoading ||
                  !selectedPassenger ||
                  !selectedFlightId ||
                  !seatNumber ||
                  isSeatOccupied
                }
              >
                {submitLoading ? 'Регистрация...' : 'Подтвердить check-in'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default QuickCheckIn;