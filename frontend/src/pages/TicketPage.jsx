import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import QRCode from 'react-qr-code';
import { getOrderDetail } from '../api/client';
import './TicketPage.css';

const TICKET_STATUS_LABELS = {
  issued: 'Confirmed',
  used: 'Used',
  refunded: 'Refunded',
  void: 'Voided',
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

const formatDateLong = (value) => {
  if (!value) return '—';
  try {
    return new Date(value).toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: '2-digit',
      year: 'numeric',
    });
  } catch {
    return value;
  }
};

const extractTime = (datetime) => {
  if (!datetime) return '—';
  try {
    return new Date(datetime).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return '—';
  }
};

const formatMoney = (amount, currency = 'XOF') =>
  `${Number(amount || 0).toLocaleString('ru-RU')} ${currency}`;

const safeParseComment = (comment) => {
  if (!comment || typeof comment !== 'string') return {};
  try {
    const parsed = JSON.parse(comment);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const pickValue = (...values) => {
  for (const value of values) {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      return value;
    }
  }
  return '—';
};

const buildPassengerName = (passenger) => {
  if (!passenger) return '—';
  return [passenger.last_name, passenger.first_name, passenger.middle_name]
    .filter(Boolean)
    .join(' ') || '—';
};

const calculateDuration = (departureDateTime, arrivalDateTime) => {
  if (!departureDateTime || !arrivalDateTime) return '—';

  try {
    const dep = new Date(departureDateTime);
    const arr = new Date(arrivalDateTime);
    const diffMs = arr - dep;
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffMinutes = Math.floor((diffMs % (1000 * 60 * 60)) / 60000);

    if (diffHours > 0) {
      return diffMinutes > 0 ? `${diffHours}h ${diffMinutes}m` : `${diffHours}h`;
    }
    return `${diffMinutes}m`;
  } catch {
    return '—';
  }
};

const getStatusLabel = (status) => {
  return TICKET_STATUS_LABELS[String(status || '').toLowerCase()] || status || '—';
};

const getStatusClass = (status) => {
  const normalized = String(status || '').toLowerCase();

  if (normalized === 'issued') return 'ticket-status-pill ticket-status-pill--confirmed';
  if (normalized === 'used') return 'ticket-status-pill ticket-status-pill--used';
  if (normalized === 'refunded') return 'ticket-status-pill ticket-status-pill--refunded';
  if (normalized === 'void') return 'ticket-status-pill ticket-status-pill--void';
  return 'ticket-status-pill';
};

const getAirportCode = (airportCode, city) => {
  if (airportCode && airportCode !== '—') return airportCode;
  if (city && city !== '—') return String(city).trim().slice(0, 3).toUpperCase();
  return '—';
};

const formatTicketHour = (value) => {
  if (!value) return '—';
  try {
    return new Date(value)
      .toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
      .replace(':', 'h');
  } catch {
    return '—';
  }
};

const formatTicketBannerDate = (value) => {
  if (!value) return '—';

  try {
    const date = new Date(value);
    const day = date.getDate();
    const month = date
      .toLocaleDateString('en-GB', { month: 'short' })
      .toUpperCase();
    const year = date.getFullYear();

    const getOrdinal = (n) => {
      if (n > 3 && n < 21) return `${n}th`;
      switch (n % 10) {
        case 1:
          return `${n}st`;
        case 2:
          return `${n}nd`;
        case 3:
          return `${n}rd`;
        default:
          return `${n}th`;
      }
    };

    return `${getOrdinal(day)} ${month} ${year}`;
  } catch {
    return '—';
  }
};

const subtractMinutes = (dateValue, minutes) => {
  try {
    const date = new Date(dateValue);
    return new Date(date.getTime() - minutes * 60 * 1000);
  } catch {
    return null;
  }
};

const getPassengerPriority = ({
  className,
  boardingGroup,
  serviceFeatures,
  ticketDocument,
}) => {
  const normalizedClass = String(className || '').toLowerCase();
  const normalizedGroup = String(boardingGroup || '').toLowerCase();
  const features = Array.isArray(serviceFeatures)
    ? serviceFeatures.map((item) => String(item).toLowerCase())
    : [];

  const explicitPriority = String(ticketDocument?.priority_status || '').toLowerCase();
  if (explicitPriority === 'priority') {
    return {
      level: 'priority',
      label: 'PRIORITY PASSENGER',
    };
  }

  const isPremiumClass =
    normalizedClass.includes('business') ||
    normalizedClass.includes('first') ||
    normalizedClass.includes('premium');

  const hasPriorityFeature =
    features.some((item) => item.includes('priority')) ||
    features.some((item) => item.includes('lounge')) ||
    normalizedGroup === 'g1' ||
    normalizedGroup === 'group 1';

  if (isPremiumClass || hasPriorityFeature) {
    return {
      level: 'priority',
      label: 'PRIORITY PASSENGER',
    };
  }

  return {
    level: 'standard',
    label: 'STANDARD PASSENGER',
  };
};

const calculateCheckInWindow = ({
  departureDateTime,
  arrivalDateTime,
  className,
  boardingGroup,
  serviceFeatures,
  ticketDocument,
}) => {
  if (!departureDateTime || departureDateTime === '—') {
    return {
      start: null,
      end: null,
      priority: {
        level: 'standard',
        label: 'STANDARD PASSENGER',
      },
      shortText: '—',
      bannerText: 'CHECK-IN TIME NOT AVAILABLE',
    };
  }

  try {
    const departure = new Date(departureDateTime);
    const arrival =
      arrivalDateTime && arrivalDateTime !== '—' ? new Date(arrivalDateTime) : null;

    const durationMinutes = arrival
      ? Math.max(0, Math.round((arrival.getTime() - departure.getTime()) / 60000))
      : 0;

    const priority = getPassengerPriority({
      className,
      boardingGroup,
      serviceFeatures,
      ticketDocument,
    });

    const isLongFlight = durationMinutes >= 180;

    let startOffsetMinutes;
    let endOffsetMinutes;

    if (priority.level === 'priority') {
      startOffsetMinutes = isLongFlight ? 240 : 180;
      endOffsetMinutes = 60;
    } else {
      startOffsetMinutes = isLongFlight ? 180 : 120;
      endOffsetMinutes = isLongFlight ? 60 : 45;
    }

    const explicitStart = ticketDocument?.check_in_start;
    const explicitEnd = ticketDocument?.check_in_end;

    const start = explicitStart
      ? new Date(explicitStart)
      : subtractMinutes(departure, startOffsetMinutes);

    const end = explicitEnd
      ? new Date(explicitEnd)
      : subtractMinutes(departure, endOffsetMinutes);

    return {
      start,
      end,
      priority,
      shortText: `${formatTicketHour(start)} - ${formatTicketHour(end)}`,
      bannerText: `CHECK-IN WINDOW ${formatTicketHour(start)} - ${formatTicketHour(
        end
      )} ON ${formatTicketBannerDate(start)}`,
    };
  } catch {
    return {
      start: null,
      end: null,
      priority: {
        level: 'standard',
        label: 'STANDARD PASSENGER',
      },
      shortText: '—',
      bannerText: 'CHECK-IN TIME NOT AVAILABLE',
    };
  }
};

const TicketPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { orderId } = useParams();

  const orderFromState = location.state?.order || null;
  const ticketsFromState = Array.isArray(location.state?.tickets)
    ? location.state.tickets
    : [];

  const [order, setOrder] = useState(orderFromState);
  const [tickets, setTickets] = useState(ticketsFromState);
  const [loading, setLoading] = useState(!orderFromState);
  const [error, setError] = useState('');

  useEffect(() => {
    const loadOrderDetail = async () => {
      const resolvedOrderId = Number(orderId || orderFromState?.id || 0);

      if (!resolvedOrderId) {
        setLoading(false);
        setError('Не найден идентификатор заказа');
        return;
      }

      try {
        setLoading(true);
        setError('');
        const data = await getOrderDetail(resolvedOrderId);
        setOrder(data);
        setTickets(Array.isArray(data?.tickets) ? data.tickets : []);
      } catch (err) {
        setError(err.message || 'Не удалось загрузить билет');
      } finally {
        setLoading(false);
      }
    };

    if (!orderFromState || !ticketsFromState.length) {
      loadOrderDetail();
    } else {
      setLoading(false);
    }
  }, [orderId, orderFromState, ticketsFromState]);

  const meta = useMemo(() => safeParseComment(order?.comment), [order?.comment]);
  const ticketDocument = meta?.ticket_document || {};

  const firstTicket = tickets[0] || null;
  const firstPassenger =
    Array.isArray(order?.passengers) && order.passengers.length
      ? order.passengers[0]
      : null;

  const passengerName = pickValue(
    firstTicket?.passenger_name,
    buildPassengerName(firstPassenger)
  );

  const agencyName = pickValue(ticketDocument.agency_name, 'AIRLINE Guiné-Bissau');
  const agencyContacts = pickValue(
    ticketDocument.agency_contacts,
    ticketDocument.contact,
    '—'
  );
  const agencyEmail = pickValue(ticketDocument.agency_email, '—');
  const galileoReference = pickValue(
    ticketDocument.galileo_reference,
    order?.order_number,
    '—'
  );
  const consultantName = pickValue(ticketDocument.consultant_name, '—');

  const departureAirportCode = pickValue(
    firstTicket?.departure_airport_code,
    order?.departure_airport_code,
    ticketDocument.departure_airport_code
  );

  const arrivalAirportCode = pickValue(
    firstTicket?.arrival_airport_code,
    order?.arrival_airport_code,
    ticketDocument.arrival_airport_code
  );

  const departureCity = pickValue(firstTicket?.departure_city, order?.departure_city);
  const arrivalCity = pickValue(firstTicket?.arrival_city, order?.arrival_city);

  const airlineName = pickValue(
    firstTicket?.airline_name,
    order?.airline_name,
    ticketDocument.airline_name
  );

  const className = pickValue(
    firstTicket?.class_name,
    order?.class_name,
    ticketDocument.class_name,
    'Economy'
  );

  const aircraftType = pickValue(
    firstTicket?.aircraft_type,
    order?.aircraft_type,
    ticketDocument.aircraft_type,
    '—'
  );

  const departureAirportName = pickValue(
    ticketDocument.departure_airport_name,
    firstTicket?.departure_airport_name,
    departureCity
  );

  const arrivalAirportName = pickValue(
    ticketDocument.arrival_airport_name,
    firstTicket?.arrival_airport_name,
    arrivalCity
  );

  const operatedBy = pickValue(
    ticketDocument.operated_by,
    firstTicket?.airline_name,
    order?.airline_name,
    airlineName
  );

  const inFlightService = pickValue(
    ticketDocument.services_text,
    ticketDocument.in_flight_service,
    'Standard in-flight service'
  );

  const vendorCode = pickValue(ticketDocument.vendor_code, ticketDocument.vendor, '—');

  const locator = pickValue(
    ticketDocument.locator,
    ticketDocument.booking_locator,
    firstTicket?.booking_reference,
    order?.order_number
  );

  const servicesLine = pickValue(
    ticketDocument.services_line,
    firstTicket?.ticket_number
      ? `Ticket Numbers (E-tickets) ${firstTicket.ticket_number} - Confirmed`
      : null
  );

  const departureDateTime = pickValue(
    order?.departure_datetime,
    firstTicket?.departure_datetime,
    ticketDocument.departure_datetime
  );

  const arrivalDateTime = pickValue(
    order?.arrival_datetime,
    firstTicket?.arrival_datetime,
    ticketDocument.arrival_datetime
  );

  const departureDateFormatted = formatDateLong(departureDateTime);
  const departureTimeFormatted = extractTime(departureDateTime);
  const arrivalTimeFormatted = extractTime(arrivalDateTime);

  const calculatedDuration = calculateDuration(departureDateTime, arrivalDateTime);

  const baggageText = pickValue(
    ticketDocument.baggage_allowance_text,
    firstTicket?.baggage_allowance_text,
    firstTicket?.baggage_count ? `${firstTicket.baggage_count} PC` : null,
    '1 PC'
  );

  const durationText = pickValue(
    ticketDocument.duration,
    firstTicket?.duration,
    calculatedDuration
  );

  const flightLabel = pickValue(order?.flight_number, firstTicket?.flight_number, '—');
  const ticketStatus = pickValue(firstTicket?.ticket_status, ticketDocument.status, 'issued');
  const seatNumber = pickValue(firstTicket?.seat_number, ticketDocument.seat_number, '—');
  const stopInfo = pickValue(ticketDocument.stops, 'Non-stop');

  const terminal = pickValue(ticketDocument.terminal, firstTicket?.terminal, 'T1');
  const gate = pickValue(ticketDocument.gate, firstTicket?.gate, 'A1');
  const boardingGroup = pickValue(
    ticketDocument.boarding_group,
    firstTicket?.boarding_group,
    'G1'
  );

  const ticketPrice = pickValue(
    ticketDocument.ticket_price,
    firstTicket?.ticket_price,
    formatMoney(order?.total_amount, order?.currency_code)
  );

  const serviceFeatures = Array.isArray(ticketDocument.service_features)
    ? ticketDocument.service_features
    : [className, baggageText, stopInfo, 'QR Boarding'];

  const checkInWindow = calculateCheckInWindow({
    departureDateTime,
    arrivalDateTime,
    className,
    boardingGroup,
    serviceFeatures,
    ticketDocument,
  });

  const checkInTime = pickValue(ticketDocument.check_in_time, checkInWindow.shortText);

  const passengerPriority = checkInWindow.priority || {
    level: 'standard',
    label: 'STANDARD PASSENGER',
  };

  const boardingTime = pickValue(
    ticketDocument.boarding_time,
    extractTime(subtractMinutes(departureDateTime, passengerPriority.level === 'priority' ? 45 : 35)),
    '—'
  );

  const qrValue = pickValue(
    ticketDocument.qr_value,
    firstTicket?.qr_value,
    JSON.stringify({
      order_id: order?.id || null,
      order_number: order?.order_number || null,
      ticket_number: firstTicket?.ticket_number || null,
      passenger: passengerName,
      priority: passengerPriority.label,
      flight: flightLabel,
      from: departureCity,
      to: arrivalCity,
      departure: departureDateTime,
      seat: seatNumber,
      gate,
      terminal,
      locator,
    })
  );

  const departureCode = getAirportCode(departureAirportCode, departureCity);
  const arrivalCode = getAirportCode(arrivalAirportCode, arrivalCity);

  if (loading) {
    return (
      <div className="ticket-page">
        <main className="ticket-container">
          <div className="ticket-empty-card">
            <div className="ticket-empty-card__icon">⏳</div>
            <h3>Загрузка билета</h3>
            <p>Подождите, данные билета загружаются.</p>
          </div>
        </main>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="ticket-page">
        <main className="ticket-container">
          <div className="ticket-empty-card">
            <div className="ticket-empty-card__icon">⚠</div>
            <h3>Билет не найден</h3>
            <p>{error || 'Не удалось получить данные по билету.'}</p>
            <button
              className="ticket-btn ticket-btn--primary"
              onClick={() => navigate('/my-bookings')}
            >
              Вернуться к бронированиям
            </button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="ticket-page">
      <section className="ticket-hero no-print">
        <div className="ticket-hero__content">
          <div>
            <span className="ticket-hero__badge">Airline Ticket System</span>
            <h1>Электронный билет</h1>
            <p>
              Обновлённая версия билета с QR-кодом, приоритетом пассажира и печатью
              только самого билета на всю страницу.
            </p>
          </div>

          <div className="ticket-hero__actions">
            <button
              className="ticket-btn ticket-btn--ghost"
              onClick={() => navigate('/my-bookings')}
            >
              Назад
            </button>
            <button className="ticket-btn ticket-btn--primary" onClick={() => window.print()}>
              Печать билета
            </button>
          </div>
        </div>
      </section>

      <main className="ticket-container">
        <div className="ticket-print-area">
          <section className="ticket-document ticket-document--modern">
            <header className="ticket-document__header">
              <div className="ticket-brand">
                <div className="ticket-brand__name">{agencyName}</div>
                <div className="ticket-brand__meta">
                  <span>
                    <strong>Contact:</strong> {agencyContacts}
                  </span>
                  <span>
                    <strong>E-Mail:</strong> {agencyEmail}
                  </span>
                  <span>
                    <strong>Consultant:</strong> {consultantName}
                  </span>
                </div>
              </div>

              <div className="ticket-document__stamp">
                <div className="ticket-document__stamp-title">eTicket</div>
                <div className="ticket-document__stamp-subtitle">
                  Airline Ticket System Guiné-Bissau
                </div>
                <div className={getStatusClass(ticketStatus)}>
                  {getStatusLabel(ticketStatus)}
                </div>
              </div>
            </header>

            <section
              className={`ticket-checkin-banner ticket-checkin-banner--${passengerPriority.level}`}
            >
              <div className="ticket-checkin-banner__main">
                {checkInWindow.bannerText}
              </div>

              <div className="ticket-checkin-banner__priority">
                {passengerPriority.label}
              </div>
            </section>

            <section className="ticket-main-board">
              <div className="ticket-main-board__left">
                <div className="ticket-route-codes">
                  <div className="ticket-airport-card">
                    <span className="ticket-airport-card__code">{departureCode}</span>
                    <strong>{departureCity}</strong>
                    <small>{departureAirportName}</small>
                    <em>{departureTimeFormatted}</em>
                  </div>

                  <div className="ticket-route-line">
                    <div className="ticket-route-line__track" />
                    <span>{durationText}</span>
                  </div>

                  <div className="ticket-airport-card ticket-airport-card--arrival">
                    <span className="ticket-airport-card__code">{arrivalCode}</span>
                    <strong>{arrivalCity}</strong>
                    <small>{arrivalAirportName}</small>
                    <em>{arrivalTimeFormatted}</em>
                  </div>
                </div>

                <div className="ticket-primary-info">
                  <div className="ticket-primary-info__item ticket-primary-info__item--wide">
                    <span>Passenger</span>
                    <strong>{passengerName}</strong>
                  </div>

                  <div className="ticket-primary-info__item">
                    <span>Flight</span>
                    <strong className="ticket-mono">{flightLabel}</strong>
                  </div>

                  <div className="ticket-primary-info__item">
                    <span>Date</span>
                    <strong>{departureDateFormatted}</strong>
                  </div>

                  <div className="ticket-primary-info__item">
                    <span>Class</span>
                    <strong>{className}</strong>
                  </div>

                  <div className="ticket-primary-info__item">
                    <span>Seat</span>
                    <strong className="ticket-mono">{seatNumber}</strong>
                  </div>

                  <div className="ticket-primary-info__item">
                    <span>Terminal</span>
                    <strong>{terminal}</strong>
                  </div>

                  <div className="ticket-primary-info__item">
                    <span>Gate</span>
                    <strong>{gate}</strong>
                  </div>

                  <div className="ticket-primary-info__item">
                    <span>Boarding Group</span>
                    <strong>{boardingGroup}</strong>
                  </div>

                  <div className="ticket-primary-info__item">
                    <span>Boarding Time</span>
                    <strong>{boardingTime}</strong>
                  </div>

                  <div className="ticket-primary-info__item">
                    <span>Check-in Window</span>
                    <strong>{checkInTime}</strong>
                  </div>

                  <div className="ticket-primary-info__item">
                    <span>Locator</span>
                    <strong className="ticket-mono">{locator}</strong>
                  </div>

                  <div className="ticket-primary-info__item">
                    <span>Galileo Ref</span>
                    <strong className="ticket-mono">{galileoReference}</strong>
                  </div>
                </div>
              </div>

              <aside className="ticket-main-board__right">
                <div className="ticket-qr-card">
                  <div className="ticket-qr-card__title">Boarding QR</div>
                  <div className="ticket-qr-card__box">
                    <QRCode
                      value={String(qrValue)}
                      size={160}
                      bgColor="#FFFFFF"
                      fgColor="#0f172a"
                      level="M"
                    />
                  </div>
                  <div className="ticket-qr-card__caption">
                    Scan code for ticket validation
                  </div>
                </div>

                <div className="ticket-side-card">
                  <span>Total price</span>
                  <strong>{ticketPrice}</strong>
                </div>

                <div className="ticket-side-card">
                  <span>Airline</span>
                  <strong>{airlineName}</strong>
                  <small>Operated by {operatedBy}</small>
                </div>

                <div className="ticket-side-card">
                  <span>Aircraft</span>
                  <strong>{aircraftType}</strong>
                </div>

                <div className="ticket-side-card">
                  <span>Baggage</span>
                  <strong>{baggageText}</strong>
                </div>
              </aside>
            </section>

            <section className="ticket-service-section">
              <div className="ticket-service-section__head">
                <h2>In flight service</h2>
                <p>{inFlightService}</p>
              </div>

              <div className="ticket-chip-list">
                {serviceFeatures.map((feature, index) => (
                  <span key={`${feature}-${index}`} className="ticket-chip">
                    {feature}
                  </span>
                ))}
                <span className="ticket-chip">Vendor: {vendorCode}</span>
                <span className="ticket-chip">{servicesLine}</span>
              </div>
            </section>
          </section>
        </div>

        {tickets.length > 1 && (
          <section className="ticket-extra-section no-print">
            <div className="ticket-extra-section__head">
              <h2>Все билеты по заказу</h2>
              <p>Этот блок не печатается и остаётся только на экране.</p>
            </div>

            <div className="ticket-extra-grid">
              {tickets.map((ticket) => (
                <article key={ticket.id || ticket.ticket_number} className="ticket-extra-card">
                  <div className="ticket-extra-card__top">
                    <strong className="ticket-mono">{ticket.ticket_number || '—'}</strong>
                    <span className={getStatusClass(ticket.ticket_status)}>
                      {getStatusLabel(ticket.ticket_status)}
                    </span>
                  </div>

                  <div className="ticket-extra-card__grid">
                    <div>
                      <span>Passenger</span>
                      <strong>{ticket.passenger_name || '—'}</strong>
                    </div>
                    <div>
                      <span>Seat</span>
                      <strong className="ticket-mono">{ticket.seat_number || '—'}</strong>
                    </div>
                    <div>
                      <span>Booking reference</span>
                      <strong className="ticket-mono">
                        {ticket.booking_reference || '—'}
                      </strong>
                    </div>
                    <div>
                      <span>Issued at</span>
                      <strong>{formatDateTime(ticket.issued_at)}</strong>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
};

export default TicketPage;