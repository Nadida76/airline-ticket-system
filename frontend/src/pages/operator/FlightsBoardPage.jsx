import { useEffect, useMemo, useState } from 'react';
import { getTodayFlights } from '../../api/operator';
import './FlightsBoardPage.css';

const REMARKS_LABELS = {
  scheduled: 'ON TIME',
  boarding: 'BOARDING',
  final_call: 'FINAL CALL',
  departed: 'DEPARTED',
  arrived: 'ARRIVED',
  delayed: 'DELAYED',
  cancelled: 'CANCELLED',
};

const formatTime = (value) => {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleTimeString('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
};

const formatDate = (value) => {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleDateString('ru-RU', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
};

const formatUpdatedAt = (value) => {
  if (!value) return '—';
  try {
    return value.toLocaleTimeString('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '—';
  }
};

const getTerminalLabel = (flight) =>
  flight?.terminal || flight?.terminal_code || 'T1';

const getGateLabel = (flight) =>
  flight?.gate || flight?.gate_number || 'A1';

const getCheckInLabel = (flight) =>
  flight?.checkin_desks || flight?.check_in_desks || '01-06';

const getRouteText = (flight, tab) => {
  if (tab === 'departures') return flight?.arrival_city || '—';
  return flight?.departure_city || '—';
};

const getSecondaryRouteText = (flight, tab) => {
  if (tab === 'departures') {
    return `${flight?.departure_city || '—'} → ${flight?.arrival_city || '—'}`;
  }
  return `${flight?.arrival_city || '—'} ← ${flight?.departure_city || '—'}`;
};

const getBoardStatus = (flight, tab = 'departures') => {
  const rawStatus = String(flight?.flight_status || '').toLowerCase();
  if (rawStatus && REMARKS_LABELS[rawStatus]) return rawStatus;

  const now = Date.now();
  const departureTs = flight?.departure_datetime
    ? new Date(flight.departure_datetime).getTime()
    : null;
  const arrivalTs = flight?.arrival_datetime
    ? new Date(flight.arrival_datetime).getTime()
    : null;

  if (tab === 'departures') {
    if (!departureTs) return 'scheduled';

    const diffMinutes = Math.round((departureTs - now) / 60000);

    if (diffMinutes <= -20) return 'departed';
    if (diffMinutes <= 10) return 'final_call';
    if (diffMinutes <= 40) return 'boarding';
    return 'scheduled';
  }

  if (!arrivalTs) return 'scheduled';
  if (arrivalTs <= now) return 'arrived';
  return 'scheduled';
};

const getStatusClass = (status) => {
  switch (status) {
    case 'boarding':
      return 'airport-remark airport-remark--boarding';
    case 'final_call':
      return 'airport-remark airport-remark--final';
    case 'departed':
    case 'arrived':
      return 'airport-remark airport-remark--done';
    case 'delayed':
      return 'airport-remark airport-remark--delayed';
    case 'cancelled':
      return 'airport-remark airport-remark--cancelled';
    default:
      return 'airport-remark airport-remark--scheduled';
  }
};

const sortFlights = (items, tab) => {
  return [...items].sort((a, b) => {
    const first = new Date(
      tab === 'departures' ? a?.departure_datetime : a?.arrival_datetime
    ).getTime();
    const second = new Date(
      tab === 'departures' ? b?.departure_datetime : b?.arrival_datetime
    ).getTime();
    return first - second;
  });
};

const FlightsBoardPage = () => {
  const [flights, setFlights] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState(null);
  const [clock, setClock] = useState(new Date());
  const [tab, setTab] = useState('departures');

  const loadFlights = async (silent = false) => {
    try {
      if (silent) setRefreshing(true);
      else setLoading(true);

      setError('');
      const data = await getTodayFlights();
      setFlights(Array.isArray(data) ? data : []);
      setUpdatedAt(new Date());
    } catch (err) {
      setError(err.message || 'Не удалось загрузить рейсы дня');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadFlights();

    const refreshTimer = setInterval(() => loadFlights(true), 30000);
    const clockTimer = setInterval(() => setClock(new Date()), 1000);

    return () => {
      clearInterval(refreshTimer);
      clearInterval(clockTimer);
    };
  }, []);

  const departures = useMemo(() => sortFlights(flights, 'departures'), [flights]);
  const arrivals = useMemo(() => sortFlights(flights, 'arrivals'), [flights]);
  const visibleFlights = tab === 'departures' ? departures : arrivals;

  return (
    <div className="airport-board-page">
      <header className="airport-board-header">
        <div className="airport-board-header__left">
          <div className="airport-board-kicker">AIRPORT OPERATIONS DISPLAY</div>
          <h1>{tab === 'departures' ? 'DEPARTURES BOARD' : 'ARRIVALS BOARD'}</h1>
          <div className="airport-board-subline">
            <span>{formatDate(clock)}</span>
            <span>LOCAL TIME {clock.toLocaleTimeString('ru-RU')}</span>
            <span>UPDATED {updatedAt ? formatUpdatedAt(updatedAt) : '—'}</span>
          </div>
        </div>

        <div className="airport-board-header__right">
          <div className="airport-board-tabs">
            <button
              type="button"
              className={`airport-board-tab ${tab === 'departures' ? 'airport-board-tab--active' : ''}`}
              onClick={() => setTab('departures')}
            >
              DEPARTURES
            </button>
            <button
              type="button"
              className={`airport-board-tab ${tab === 'arrivals' ? 'airport-board-tab--active' : ''}`}
              onClick={() => setTab('arrivals')}
            >
              ARRIVALS
            </button>
          </div>

          <button
            type="button"
            className="airport-board-refresh"
            onClick={() => loadFlights(true)}
            disabled={refreshing}
          >
            {refreshing ? 'UPDATING...' : 'REFRESH'}
          </button>
        </div>
      </header>

      <main className="airport-board-main">
        {error && <div className="message message--error">{error}</div>}

        <section className="airport-board-screen">
          {loading ? (
            <div className="airport-board-empty">LOADING FLIGHT BOARD...</div>
          ) : visibleFlights.length === 0 ? (
            <div className="airport-board-empty">NO FLIGHTS AVAILABLE</div>
          ) : (
            <>
              <div className="airport-board-table-wrap">
                <table className="airport-board-table">
                  <thead>
                    <tr>
                      <th>TIME</th>
                      <th>FLIGHT</th>
                      <th>{tab === 'departures' ? 'DESTINATION' : 'ORIGIN'}</th>
                      <th>TERMINAL</th>
                      <th>GATE</th>
                      <th>{tab === 'departures' ? 'CHECK-IN' : 'SEATS'}</th>
                      <th>REMARKS</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleFlights.map((flight) => {
                      const status = getBoardStatus(flight, tab);

                      return (
                        <tr key={`${tab}-${flight.id}`}>
                          <td className="airport-board-time">
                            {tab === 'departures'
                              ? formatTime(flight.departure_datetime)
                              : formatTime(flight.arrival_datetime)}
                          </td>

                          <td className="airport-board-flight">
                            {flight.flight_number || `#${flight.id}`}
                          </td>

                          <td className="airport-board-destination">
                            <strong>{getRouteText(flight, tab)}</strong>
                            <span>{getSecondaryRouteText(flight, tab)}</span>
                          </td>

                          <td>{getTerminalLabel(flight)}</td>
                          <td>{getGateLabel(flight)}</td>

                          <td>
                            {tab === 'departures'
                              ? getCheckInLabel(flight)
                              : `${flight.available_seats ?? '—'} / ${flight.total_seats ?? '—'}`}
                          </td>

                          <td>
                            <span className={getStatusClass(status)}>
                              {REMARKS_LABELS[status] || status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="airport-board-mobile">
                {visibleFlights.map((flight) => {
                  const status = getBoardStatus(flight, tab);

                  return (
                    <article key={`mobile-${tab}-${flight.id}`} className="airport-mobile-card">
                      <div className="airport-mobile-card__top">
                        <div>
                          <div className="airport-mobile-card__flight">
                            {flight.flight_number || `#${flight.id}`}
                          </div>
                          <div className="airport-mobile-card__route">
                            {getRouteText(flight, tab)}
                          </div>
                        </div>

                        <span className={getStatusClass(status)}>
                          {REMARKS_LABELS[status] || status}
                        </span>
                      </div>

                      <div className="airport-mobile-card__sub">
                        {getSecondaryRouteText(flight, tab)}
                      </div>

                      <div className="airport-mobile-grid">
                        <div>
                          <span>TIME</span>
                          <strong>
                            {tab === 'departures'
                              ? formatTime(flight.departure_datetime)
                              : formatTime(flight.arrival_datetime)}
                          </strong>
                        </div>
                        <div>
                          <span>TERMINAL</span>
                          <strong>{getTerminalLabel(flight)}</strong>
                        </div>
                        <div>
                          <span>GATE</span>
                          <strong>{getGateLabel(flight)}</strong>
                        </div>
                        <div>
                          <span>{tab === 'departures' ? 'CHECK-IN' : 'SEATS'}</span>
                          <strong>
                            {tab === 'departures'
                              ? getCheckInLabel(flight)
                              : `${flight.available_seats ?? '—'} / ${flight.total_seats ?? '—'}`}
                          </strong>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>
      </main>
    </div>
  );
};

export default FlightsBoardPage;