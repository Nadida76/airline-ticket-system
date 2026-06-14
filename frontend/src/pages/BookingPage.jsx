import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { createOrder, getFlightById } from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import './BookingPage.css';

const EXTRA_BAGGAGE_OPTIONS = [
  { kg: 0, label: 'Без доп. багажа', price: 0 },
  { kg: 10, label: '+10 кг', price: 5000 },
  { kg: 20, label: '+20 кг', price: 9000 },
  { kg: 23, label: '+23 кг', price: 11000 },
  { kg: 32, label: '+32 кг', price: 15000 },
];

const DOCUMENT_TYPES = [
  { value: 'passport', label: 'Паспорт' },
  { value: 'id_card', label: 'ID карта' },
  { value: 'residence_permit', label: 'Вид на жительство' },
];

const GENDERS = [
  { value: '', label: 'Не указано' },
  { value: 'male', label: 'Мужской' },
  { value: 'female', label: 'Женский' },
];

const emptyPassenger = {
  first_name: '',
  last_name: '',
  middle_name: '',
  birth_date: '',
  gender: '',
  citizenship: '',
  document_type: 'passport',
  document_number: '',
  document_expiry_date: '',
  phone: '',
  email: '',
  seat: '',
  extra_baggage_kg: 0,
};

const buildFallbackSeatMap = (totalSeats) => {
  const total = Number(totalSeats || 0);
  if (!total) return [];

  const letters = ['A', 'B', 'C', 'D', 'E', 'F'];
  const seatMap = [];

  for (let i = 0; i < total; i += 1) {
    const row = Math.floor(i / letters.length) + 1;
    const letter = letters[i % letters.length];
    seatMap.push(`${row}${letter}`);
  }

  return seatMap;
};

const getSeatPrice = (seat) => {
  if (!seat) return 0;

  const match = String(seat).match(/^(\d+)([A-F])$/i);
  if (!match) return 0;

  const row = Number(match[1]);
  const letter = match[2].toUpperCase();

  if (row <= 3) return 2500;
  if (row >= 4 && row <= 8 && ['A', 'F'].includes(letter)) return 1000;

  return 0;
};

const getSeatType = (seat) => {
  const price = getSeatPrice(seat);
  if (!price) return 'standard';

  const match = String(seat).match(/^(\d+)([A-F])$/i);
  if (!match) return 'standard';

  const row = Number(match[1]);
  return row <= 3 ? 'front' : 'window';
};

const getExtraBaggagePrice = (kg) => {
  const option = EXTRA_BAGGAGE_OPTIONS.find(
    (item) => Number(item.kg) === Number(kg)
  );

  return option ? Number(option.price) : 0;
};

const formatMoney = (amount, currency = 'XOF') => {
  const numericAmount = Number(amount || 0);

  try {
    return new Intl.NumberFormat('ru-RU', {
      style: 'currency',
      currency: currency || 'XOF',
      maximumFractionDigits: 0,
    }).format(numericAmount);
  } catch {
    return `${numericAmount.toLocaleString('ru-RU')} ${currency || ''}`.trim();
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

const formatTimeOnly = (value) => {
  if (!value) return '';

  try {
    return new Date(value).toLocaleTimeString('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
};

const buildPassengerName = (p) =>
  [p.last_name, p.first_name, p.middle_name].filter(Boolean).join(' ').trim();

const normalizeSeat = (seat) => String(seat || '').trim().toUpperCase();

const normalizeText = (value) => String(value || '').trim();

const getCompletionPercent = (passenger) => {
  const fields = [
    passenger.last_name,
    passenger.first_name,
    passenger.birth_date,
    passenger.document_number,
    passenger.seat,
  ];

  const filled = fields.filter((item) => normalizeText(item)).length;
  return Math.round((filled / fields.length) * 100);
};

const groupSeatsByRow = (seatMap) => {
  const groups = new Map();

  seatMap.forEach((seat) => {
    const match = String(seat).match(/^(\d+)([A-F])$/i);
    if (!match) return;

    const row = Number(match[1]);
    const letter = match[2].toUpperCase();

    if (!groups.has(row)) {
      groups.set(row, []);
    }

    groups.get(row).push({
      seat: `${row}${letter}`,
      letter,
    });
  });

  return Array.from(groups.entries())
    .sort(([a], [b]) => a - b)
    .map(([row, seats]) => ({
      row,
      seats: seats.sort((a, b) => a.letter.localeCompare(b.letter)),
    }));
};

const BookingPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { flightId } = useParams();
  const initialFlight = location.state?.flight || null;
  const { user } = useAuth();

  const [flight, setFlight] = useState(initialFlight);
  const [flightLoading, setFlightLoading] = useState(true);

  const [passengers, setPassengers] = useState([{ ...emptyPassenger }]);
  const [activePassengerIndex, setActivePassengerIndex] = useState(0);

  const [contact, setContact] = useState({
    email: user?.email || '',
    phone: user?.phone || '',
  });

  const [loading, setLoading] = useState(false);
  const [submitMode, setSubmitMode] = useState('pay_now');

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    setContact((prev) => ({
      email: prev.email || user?.email || '',
      phone: prev.phone || user?.phone || '',
    }));
  }, [user]);

  useEffect(() => {
    const loadFlight = async () => {
      const resolvedFlightId =
        Number(flightId || 0) || Number(initialFlight?.id || 0);

      if (!resolvedFlightId) {
        setFlight(null);
        setFlightLoading(false);
        setError('Не найден идентификатор рейса');
        return;
      }

      try {
        setFlightLoading(true);
        setError('');

        const fetchedFlight = await getFlightById(resolvedFlightId);
        setFlight(fetchedFlight);
      } catch (err) {
        setFlight(null);
        setError(err.message || 'Не удалось загрузить данные рейса');
      } finally {
        setFlightLoading(false);
      }
    };

    loadFlight();
  }, [flightId, initialFlight]);

  const currencyCode = flight?.currency_code || 'XOF';
  const includedBaggageKg = Number(flight?.included_baggage_kg || 0);

  const occupiedSeats = useMemo(() => {
    const seats = Array.isArray(flight?.occupied_seats)
      ? flight.occupied_seats
      : [];

    return seats.map((item) => normalizeSeat(item));
  }, [flight?.occupied_seats]);

  const seatMap = useMemo(() => {
    const directSeatMap = Array.isArray(flight?.seat_map)
      ? flight.seat_map
      : [];

    if (directSeatMap.length) {
      return directSeatMap.map((item) => normalizeSeat(item));
    }

    return buildFallbackSeatMap(flight?.total_seats);
  }, [flight?.seat_map, flight?.total_seats]);

  const seatRows = useMemo(() => groupSeatsByRow(seatMap), [seatMap]);

  const selectedSeatsInForm = useMemo(
    () => passengers.map((item) => normalizeSeat(item.seat)).filter(Boolean),
    [passengers]
  );

  const activePassenger = passengers[activePassengerIndex] || passengers[0];

  const seatAssignments = useMemo(
    () =>
      passengers
        .map((p, index) => ({
          passenger_index: index,
          passenger_name: buildPassengerName(p),
          seat: normalizeSeat(p.seat),
          price: getSeatPrice(p.seat),
        }))
        .filter((item) => item.seat),
    [passengers]
  );

  const baggageItems = useMemo(
    () =>
      passengers.map((p, index) => ({
        passenger_index: index,
        passenger_name: buildPassengerName(p),
        included_kg: includedBaggageKg,
        extra_kg: Number(p.extra_baggage_kg || 0),
        total_kg: includedBaggageKg + Number(p.extra_baggage_kg || 0),
        price: getExtraBaggagePrice(p.extra_baggage_kg),
      })),
    [passengers, includedBaggageKg]
  );

  const extraBaggageTotalKg = useMemo(
    () =>
      passengers.reduce(
        (sum, passenger) => sum + Number(passenger.extra_baggage_kg || 0),
        0
      ),
    [passengers]
  );

  const totalBaggageKg = useMemo(
    () => includedBaggageKg * passengers.length + extraBaggageTotalKg,
    [includedBaggageKg, passengers.length, extraBaggageTotalKg]
  );

  const baggageServicesTotal = useMemo(
    () =>
      passengers.reduce(
        (sum, passenger) =>
          sum + getExtraBaggagePrice(passenger.extra_baggage_kg),
        0
      ),
    [passengers]
  );

  const seatsServicesTotal = useMemo(
    () =>
      passengers.reduce(
        (sum, passenger) => sum + getSeatPrice(passenger.seat),
        0
      ),
    [passengers]
  );

  const baseFareTotal = useMemo(() => {
    const price = Number(flight?.price || 0);
    return price * passengers.length;
  }, [flight, passengers.length]);

  const totalPrice = useMemo(
    () => baseFareTotal + baggageServicesTotal + seatsServicesTotal,
    [baseFareTotal, baggageServicesTotal, seatsServicesTotal]
  );

  const reserveDeadlinePreview = useMemo(() => {
    const now = new Date();
    const deadline = new Date(now.getTime() + 12 * 60 * 60 * 1000);

    try {
      return deadline.toLocaleString('ru-RU', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
    } catch {
      return '';
    }
  }, []);

  const filledPassengerCount = useMemo(
    () => passengers.filter((p) => getCompletionPercent(p) === 100).length,
    [passengers]
  );

  const bookingProgress = useMemo(() => {
    const passengersReady = passengers.length
      ? filledPassengerCount / passengers.length
      : 0;

    const contactReady = contact.email && contact.phone ? 1 : 0;

    return Math.round(passengersReady * 75 + contactReady * 25);
  }, [passengers.length, filledPassengerCount, contact.email, contact.phone]);

  const getSeatState = (seat) => {
    const normalized = normalizeSeat(seat);
    const activeSeat = normalizeSeat(activePassenger?.seat);

    if (occupiedSeats.includes(normalized)) return 'occupied';
    if (normalized === activeSeat) return 'active';
    if (selectedSeatsInForm.includes(normalized)) return 'selected';
    if (getSeatType(normalized) === 'front') return 'front';
    if (getSeatType(normalized) === 'window') return 'window';

    return 'available';
  };

  const isSeatDisabled = (seat) => {
    const normalized = normalizeSeat(seat);
    const activeSeat = normalizeSeat(activePassenger?.seat);

    if (occupiedSeats.includes(normalized)) return true;
    if (selectedSeatsInForm.includes(normalized) && normalized !== activeSeat) {
      return true;
    }

    return false;
  };

  const handlePassengerChange = (index, field, value) => {
    setPassengers((prev) =>
      prev.map((item, i) => {
        if (i !== index) return item;

        if (field === 'seat') {
          return {
            ...item,
            seat: normalizeSeat(value),
          };
        }

        if (field === 'extra_baggage_kg') {
          return {
            ...item,
            extra_baggage_kg: Number(value || 0),
          };
        }

        return {
          ...item,
          [field]: value,
        };
      })
    );
  };

  const handleSeatSelect = (seat) => {
    if (activePassengerIndex < 0 || isSeatDisabled(seat)) return;
    handlePassengerChange(activePassengerIndex, 'seat', seat);
  };

  const addPassenger = () => {
    setPassengers((prev) => {
      const next = [
        ...prev,
        {
          ...emptyPassenger,
          email: contact.email,
          phone: contact.phone,
        },
      ];

      setActivePassengerIndex(next.length - 1);
      return next;
    });
  };

  const removePassenger = (index) => {
    if (passengers.length === 1) return;

    setPassengers((prev) => prev.filter((_, i) => i !== index));

    setActivePassengerIndex((prev) =>
      Math.max(0, Math.min(prev, passengers.length - 2))
    );
  };

  const handleContactChange = (e) => {
    const { name, value } = e.target;

    setContact((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const validateBooking = () => {
    if (!user?.id) return 'Для бронирования нужно войти в систему';
    if (!flight?.id || !flight?.fare_id) {
      return 'Не найден выбранный рейс или тариф';
    }

    if (!passengers.length) return 'Добавьте хотя бы одного пассажира';
    if (!normalizeText(contact.email)) return 'Укажите email для связи';
    if (!normalizeText(contact.phone)) return 'Укажите телефон для связи';

    for (let i = 0; i < passengers.length; i += 1) {
      const p = passengers[i];

      if (!normalizeText(p.last_name)) {
        return `Укажите фамилию пассажира ${i + 1}`;
      }

      if (!normalizeText(p.first_name)) {
        return `Укажите имя пассажира ${i + 1}`;
      }

      if (!p.birth_date) {
        return `Укажите дату рождения пассажира ${i + 1}`;
      }

      if (!normalizeText(p.document_number)) {
        return `Укажите номер документа пассажира ${i + 1}`;
      }

      if (!p.seat) {
        return `Выберите место для пассажира ${i + 1}`;
      }
    }

    const seats = passengers
      .map((item) => normalizeSeat(item.seat))
      .filter(Boolean);

    const uniqueSeats = new Set(seats);

    if (uniqueSeats.size !== seats.length) {
      return 'Нельзя выбрать одно и то же место для нескольких пассажиров';
    }

    const alreadyOccupied = seats.find((seat) => occupiedSeats.includes(seat));

    if (alreadyOccupied) {
      return `Место ${alreadyOccupied} уже занято`;
    }

    return '';
  };

  const buildTicketDocument = () => ({
    agency_name: 'AIRLINE TRAVEL AGENCY',
    agency_contacts: contact.phone || '—',
    agency_email: contact.email || '—',
    check_in_time: flight?.departure_datetime
      ? `${formatTimeOnly(flight.departure_datetime)} BEFORE DEPARTURE`
      : '',
    galileo_reference: '',
    consultant_name: user?.username || user?.email || '',
    departure_airport_code: flight?.departure_airport_code || '',
    arrival_airport_code: flight?.arrival_airport_code || '',
    departure_airport_name: flight?.departure_city || '',
    arrival_airport_name: flight?.arrival_city || '',
    operated_by: flight?.airline_name || '',
    baggage_allowance_text: includedBaggageKg ? `${includedBaggageKg} KG` : '',
    duration: flight?.duration || '',
    aircraft_type: flight?.aircraft_type || '',
    services_text: 'Meal, Non-smoking',
    vendor_code: '',
    locator: '',
    services_line: '',
    status: 'Confirmed',
    stops: 'Non-stop',
    seat_number: seatAssignments[0]?.seat || '',
    departure_time: flight?.departure_datetime
      ? formatTimeOnly(flight.departure_datetime)
      : '',
    arrival_time: flight?.arrival_datetime
      ? formatTimeOnly(flight.arrival_datetime)
      : '',
  });

  const buildOrderPayload = (mode) => ({
    flight_id: Number(flight.id),
    fare_id: Number(flight.fare_id),
    booking_mode: mode,
    contact_email: contact.email,
    contact_phone: contact.phone,
    passengers: passengers.map((p) => ({
      first_name: normalizeText(p.first_name),
      last_name: normalizeText(p.last_name),
      middle_name: normalizeText(p.middle_name) || null,
      birth_date: p.birth_date,
      gender: p.gender || null,
      citizenship: normalizeText(p.citizenship) || null,
      document_type: p.document_type || 'passport',
      document_number: normalizeText(p.document_number),
      document_expiry_date: p.document_expiry_date || null,
      phone: normalizeText(p.phone) || contact.phone || null,
      email: normalizeText(p.email) || contact.email || null,
    })),
    seats: seatAssignments,
    services: {
      baggage: baggageItems.map((item) => ({
        passenger_index: item.passenger_index,
        passenger_name: item.passenger_name,
        extra_kg: item.extra_kg,
        price: item.price,
      })),
    },
    services_total: baggageServicesTotal + seatsServicesTotal,
    ticket_document: buildTicketDocument(),
  });

  const handleCreateOrder = async (mode) => {
    setLoading(true);
    setSubmitMode(mode);
    setError('');
    setSuccess('');

    try {
      const validationError = validateBooking();

      if (validationError) {
        throw new Error(validationError);
      }

      const createdOrder = await createOrder(buildOrderPayload(mode));
      const actualOrderId = Number(createdOrder?.id);

      if (!actualOrderId || Number.isNaN(actualOrderId)) {
        throw new Error('Бэкенд не вернул корректный id заказа');
      }

      if (mode === 'reserve') {
        setSuccess(
          'Бронирование создано без оплаты. Заказ сохранён в разделе «Мои бронирования».'
        );

        navigate('/my-bookings', {
          state: {
            highlightOrderId: actualOrderId,
          },
        });

        return;
      }

      setSuccess('Бронирование создано. Переход к оплате...');

      navigate(`/payment/${actualOrderId}`, {
        state: {
          order: {
            ...createdOrder,
            id: actualOrderId,
          },
          flight,
          passengers,
          contact,
          totalAmount: totalPrice,
        },
      });
    } catch (err) {
      setError(err.message || 'Не удалось оформить бронирование');
    } finally {
      setLoading(false);
      setSubmitMode('pay_now');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    await handleCreateOrder('pay_now');
  };

  if (flightLoading) {
    return (
      <div className="booking-page">
        <main className="booking-shell booking-shell--center">
          <div className="booking-loader-card">
            <div className="booking-loader" />
            <h3>Загрузка рейса</h3>
            <p>Получаем актуальные данные рейса, тарифов и свободных мест.</p>
          </div>
        </main>
      </div>
    );
  }

  if (!flight) {
    return (
      <div className="booking-page">
        <main className="booking-shell booking-shell--center">
          <div className="booking-empty-card">
            <div className="booking-empty-card__icon">⚠</div>
            <h1>Рейс не выбран</h1>
            <p>
              {error ||
                'Вернитесь к поиску и выберите рейс для оформления бронирования.'}
            </p>
            <button className="booking-primary-btn" onClick={() => navigate('/')}>
              Вернуться к поиску
            </button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="booking-page">
      <header className="booking-topbar">
        <div>
          <span className="booking-topbar__badge">Airline Ticket System</span>
          <h1>Оформление бронирования</h1>
          <p>
            Проверьте рейс, заполните пассажиров, выберите места и подтвердите
            заказ.
          </p>
        </div>

        <button
          type="button"
          className="booking-ghost-btn"
          onClick={() => navigate(-1)}
        >
          ← Назад к рейсам
        </button>
      </header>

      <main className="booking-shell">
        <section className="booking-progress-card">
          <div className="booking-progress-card__top">
            <div>
              <span>Готовность оформления</span>
              <strong>{bookingProgress}%</strong>
            </div>

            <div className="booking-progress-card__steps">
              <span className="is-active">1. Пассажиры</span>
              <span>2. Места</span>
              <span>3. Оплата</span>
            </div>
          </div>

          <div className="booking-progress-line">
            <span style={{ width: `${bookingProgress}%` }} />
          </div>
        </section>

        <div className="booking-layout">
          <section className="booking-main-column">
            <article className="booking-card booking-flight-card">
              <div className="booking-flight-card__main">
                <div>
                  <span className="booking-section-kicker">Выбранный рейс</span>
                  <h2>{flight.flight_number || `Рейс #${flight.id}`}</h2>
                  <p>{flight.airline_name || 'Авиакомпания не указана'}</p>
                </div>

                <div className="booking-price-pill">
                  <span>от</span>
                  <strong>{formatMoney(flight.price, currencyCode)}</strong>
                </div>
              </div>

              <div className="booking-route-card">
                <div className="booking-route-point">
                  <strong>{flight.departure_city || '—'}</strong>
                  <span>{flight.departure_airport_code || 'Departure'}</span>
                  <em>{formatDateTime(flight.departure_datetime)}</em>
                </div>

                <div className="booking-route-line">
                  <span />
                  <b>✈</b>
                </div>

                <div className="booking-route-point booking-route-point--right">
                  <strong>{flight.arrival_city || '—'}</strong>
                  <span>{flight.arrival_airport_code || 'Arrival'}</span>
                  <em>{formatDateTime(flight.arrival_datetime)}</em>
                </div>
              </div>

              <div className="booking-flight-meta">
                <div>
                  <span>Класс</span>
                  <strong>{flight.class_name || '—'}</strong>
                </div>

                <div>
                  <span>Самолёт</span>
                  <strong>{flight.aircraft_type || '—'}</strong>
                </div>

                <div>
                  <span>Свободно</span>
                  <strong>{flight.available_seats ?? '—'} мест</strong>
                </div>

                <div>
                  <span>Багаж</span>
                  <strong>{includedBaggageKg} кг</strong>
                </div>
              </div>
            </article>

            <form onSubmit={handleSubmit} className="booking-form">
              <article className="booking-card">
                <div className="booking-section-header">
                  <div>
                    <span className="booking-section-kicker">Шаг 1</span>
                    <h2>Пассажиры</h2>
                    <p>Добавьте пассажиров и заполните паспортные данные.</p>
                  </div>

                  <button
                    type="button"
                    className="booking-outline-btn"
                    onClick={addPassenger}
                  >
                    + Добавить пассажира
                  </button>
                </div>

                <div className="passenger-tabs">
                  {passengers.map((passenger, index) => (
                    <button
                      type="button"
                      key={index}
                      className={`passenger-tab ${
                        activePassengerIndex === index ? 'is-active' : ''
                      }`}
                      onClick={() => setActivePassengerIndex(index)}
                    >
                      <span>Пассажир {index + 1}</span>
                      <strong>{getCompletionPercent(passenger)}%</strong>
                    </button>
                  ))}
                </div>

                {passengers.map((passenger, index) => {
                  if (index !== activePassengerIndex) return null;

                  return (
                    <div key={index} className="passenger-panel">
                      <div className="passenger-panel__top">
                        <div>
                          <h3>
                            {buildPassengerName(passenger) ||
                              `Пассажир ${index + 1}`}
                          </h3>
                          <p>
                            Заполнено {getCompletionPercent(passenger)}%
                            обязательных данных
                          </p>
                        </div>

                        {passengers.length > 1 && (
                          <button
                            type="button"
                            className="booking-danger-btn"
                            onClick={() => removePassenger(index)}
                          >
                            Удалить
                          </button>
                        )}
                      </div>

                      <div className="booking-form-grid">
                        <div className="booking-field">
                          <label>Фамилия</label>
                          <input
                            type="text"
                            value={passenger.last_name}
                            onChange={(e) =>
                              handlePassengerChange(
                                index,
                                'last_name',
                                e.target.value
                              )
                            }
                            required
                          />
                        </div>

                        <div className="booking-field">
                          <label>Имя</label>
                          <input
                            type="text"
                            value={passenger.first_name}
                            onChange={(e) =>
                              handlePassengerChange(
                                index,
                                'first_name',
                                e.target.value
                              )
                            }
                            required
                          />
                        </div>

                        <div className="booking-field">
                          <label>Отчество</label>
                          <input
                            type="text"
                            value={passenger.middle_name}
                            onChange={(e) =>
                              handlePassengerChange(
                                index,
                                'middle_name',
                                e.target.value
                              )
                            }
                          />
                        </div>

                        <div className="booking-field">
                          <label>Дата рождения</label>
                          <input
                            type="date"
                            value={passenger.birth_date}
                            onChange={(e) =>
                              handlePassengerChange(
                                index,
                                'birth_date',
                                e.target.value
                              )
                            }
                            required
                          />
                        </div>

                        <div className="booking-field">
                          <label>Пол</label>
                          <select
                            value={passenger.gender}
                            onChange={(e) =>
                              handlePassengerChange(
                                index,
                                'gender',
                                e.target.value
                              )
                            }
                          >
                            {GENDERS.map((item) => (
                              <option key={item.value} value={item.value}>
                                {item.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="booking-field">
                          <label>Гражданство</label>
                          <input
                            type="text"
                            value={passenger.citizenship}
                            onChange={(e) =>
                              handlePassengerChange(
                                index,
                                'citizenship',
                                e.target.value
                              )
                            }
                          />
                        </div>

                        <div className="booking-field">
                          <label>Тип документа</label>
                          <select
                            value={passenger.document_type}
                            onChange={(e) =>
                              handlePassengerChange(
                                index,
                                'document_type',
                                e.target.value
                              )
                            }
                          >
                            {DOCUMENT_TYPES.map((item) => (
                              <option key={item.value} value={item.value}>
                                {item.label}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div className="booking-field">
                          <label>Номер документа</label>
                          <input
                            type="text"
                            value={passenger.document_number}
                            onChange={(e) =>
                              handlePassengerChange(
                                index,
                                'document_number',
                                e.target.value
                              )
                            }
                            required
                          />
                        </div>

                        <div className="booking-field">
                          <label>Срок действия документа</label>
                          <input
                            type="date"
                            value={passenger.document_expiry_date}
                            onChange={(e) =>
                              handlePassengerChange(
                                index,
                                'document_expiry_date',
                                e.target.value
                              )
                            }
                          />
                        </div>

                        <div className="booking-field">
                          <label>Дополнительный багаж</label>
                          <select
                            value={passenger.extra_baggage_kg}
                            onChange={(e) =>
                              handlePassengerChange(
                                index,
                                'extra_baggage_kg',
                                e.target.value
                              )
                            }
                          >
                            {EXTRA_BAGGAGE_OPTIONS.map((item) => (
                              <option key={item.kg} value={item.kg}>
                                {item.label}
                                {item.price > 0
                                  ? ` • +${formatMoney(
                                      item.price,
                                      currencyCode
                                    )}`
                                  : ''}
                              </option>
                            ))}
                          </select>
                          <small>В тариф уже включено {includedBaggageKg} кг</small>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </article>

              <article className="booking-card">
                <div className="booking-section-header">
                  <div>
                    <span className="booking-section-kicker">Шаг 2</span>
                    <h2>Выбор места</h2>
                    <p>
                      Сначала выберите пассажира, затем место на схеме салона.
                    </p>
                  </div>
                </div>

                <div className="seat-toolbar">
                  <div>
                    <span>Активный пассажир</span>
                    <strong>
                      {buildPassengerName(activePassenger) ||
                        `Пассажир ${activePassengerIndex + 1}`}
                    </strong>
                  </div>

                  <div>
                    <span>Выбранное место</span>
                    <strong>{activePassenger?.seat || 'Не выбрано'}</strong>
                  </div>
                </div>

                <div className="seat-legend">
                  <span>
                    <i className="seat-dot seat-dot--available" /> Свободно
                  </span>
                  <span>
                    <i className="seat-dot seat-dot--front" /> Front row
                  </span>
                  <span>
                    <i className="seat-dot seat-dot--window" /> Window
                  </span>
                  <span>
                    <i className="seat-dot seat-dot--selected" /> Выбрано
                  </span>
                  <span>
                    <i className="seat-dot seat-dot--occupied" /> Занято
                  </span>
                </div>

                <div className="seat-map-shell">
                  <div className="seat-map-plane-head">AIRCRAFT CABIN</div>

                  <div className="seat-map">
                    {seatRows.map((row) => (
                      <div className="seat-row" key={row.row}>
                        <span className="seat-row__number">{row.row}</span>

                        <div className="seat-row__group">
                          {row.seats.slice(0, 3).map((item) => {
                            const state = getSeatState(item.seat);

                            return (
                              <button
                                type="button"
                                key={item.seat}
                                className={`seat-btn seat-btn--${state}`}
                                disabled={isSeatDisabled(item.seat)}
                                onClick={() => handleSeatSelect(item.seat)}
                                title={`${item.seat} ${
                                  getSeatPrice(item.seat)
                                    ? `+${formatMoney(
                                        getSeatPrice(item.seat),
                                        currencyCode
                                      )}`
                                    : ''
                                }`}
                              >
                                {item.letter}
                              </button>
                            );
                          })}
                        </div>

                        <span className="seat-row__aisle" />

                        <div className="seat-row__group">
                          {row.seats.slice(3, 6).map((item) => {
                            const state = getSeatState(item.seat);

                            return (
                              <button
                                type="button"
                                key={item.seat}
                                className={`seat-btn seat-btn--${state}`}
                                disabled={isSeatDisabled(item.seat)}
                                onClick={() => handleSeatSelect(item.seat)}
                                title={`${item.seat} ${
                                  getSeatPrice(item.seat)
                                    ? `+${formatMoney(
                                        getSeatPrice(item.seat),
                                        currencyCode
                                      )}`
                                    : ''
                                }`}
                              >
                                {item.letter}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </article>

              <article className="booking-card">
                <div className="booking-section-header">
                  <div>
                    <span className="booking-section-kicker">Шаг 3</span>
                    <h2>Контактные данные</h2>
                    <p>На эти контакты придёт информация о заказе и оплате.</p>
                  </div>
                </div>

                <div className="booking-form-grid booking-form-grid--contact">
                  <div className="booking-field">
                    <label>Email</label>
                    <input
                      type="email"
                      name="email"
                      value={contact.email}
                      onChange={handleContactChange}
                      required
                    />
                  </div>

                  <div className="booking-field">
                    <label>Телефон</label>
                    <input
                      type="text"
                      name="phone"
                      value={contact.phone}
                      onChange={handleContactChange}
                      required
                    />
                  </div>
                </div>
              </article>

              {error && (
                <div className="booking-message booking-message--error">
                  {error}
                </div>
              )}

              {success && (
                <div className="booking-message booking-message--success">
                  {success}
                </div>
              )}

              <div className="booking-submit-bar">
                <button
                  type="button"
                  className="booking-secondary-action"
                  disabled={loading}
                  onClick={() => handleCreateOrder('reserve')}
                >
                  {loading && submitMode === 'reserve'
                    ? 'Создание брони...'
                    : 'Забронировать на 12 часов'}
                </button>

                <button
                  type="submit"
                  className="booking-primary-btn"
                  disabled={loading}
                >
                  {loading && submitMode === 'pay_now'
                    ? 'Создание заказа...'
                    : 'Перейти к оплате'}
                </button>
              </div>
            </form>
          </section>

          <aside className="booking-summary-column">
            <div className="booking-summary-card">
              <div className="booking-summary-card__header">
                <span>Итог заказа</span>
                <strong>{formatMoney(totalPrice, currencyCode)}</strong>
              </div>

              <div className="summary-divider" />

              <div className="summary-list">
                <div className="summary-row">
                  <span>Пассажиров</span>
                  <strong>{passengers.length}</strong>
                </div>

                <div className="summary-row">
                  <span>Выбранные места</span>
                  <strong>
                    {selectedSeatsInForm.length
                      ? selectedSeatsInForm.join(', ')
                      : '—'}
                  </strong>
                </div>

                <div className="summary-row">
                  <span>Багаж по тарифу</span>
                  <strong>
                    {includedBaggageKg} кг × {passengers.length}
                  </strong>
                </div>

                <div className="summary-row">
                  <span>Доп. багаж</span>
                  <strong>{extraBaggageTotalKg} кг</strong>
                </div>

                <div className="summary-row">
                  <span>Итого багаж</span>
                  <strong>{totalBaggageKg} кг</strong>
                </div>
              </div>

              <div className="summary-divider" />

              <div className="summary-list">
                <div className="summary-row">
                  <span>Тариф</span>
                  <strong>{formatMoney(baseFareTotal, currencyCode)}</strong>
                </div>

                <div className="summary-row">
                  <span>Выбор мест</span>
                  <strong>{formatMoney(seatsServicesTotal, currencyCode)}</strong>
                </div>

                <div className="summary-row">
                  <span>Доп. багаж</span>
                  <strong>{formatMoney(baggageServicesTotal, currencyCode)}</strong>
                </div>
              </div>

              <div className="summary-total-box">
                <span>К оплате</span>
                <strong>{formatMoney(totalPrice, currencyCode)}</strong>
              </div>

              <div className="summary-warning">
                <strong>Бронь без оплаты</strong>
                <span>
                  Места удерживаются до{' '}
                  {reserveDeadlinePreview || 'расчётного срока'}.
                </span>
              </div>
            </div>

            <div className="booking-mini-card">
              <strong>Что будет дальше?</strong>
              <p>
                После подтверждения заказа система создаст бронирование,
                закрепит выбранные места и переведёт вас к оплате или в раздел
                «Мои бронирования».
              </p>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
};

export default BookingPage;