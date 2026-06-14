import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { fetchOrders, getTicketsByOrder } from '../api/client';
import './MyBookingsPage.css';

const safeParseComment = (comment) => {
  if (!comment || typeof comment !== 'string') return {};

  try {
    const parsed = JSON.parse(comment);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const normalizeText = (value) => String(value || '').trim();

const escapeHtml = (value) =>
  String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');

const printableValue = (value, fallback = '—') => {
  const text = normalizeText(value);
  return text ? escapeHtml(text) : fallback;
};

const getPassengerName = (ticket) => {
  const nestedPassenger = ticket?.passenger || {};

  const directName =
    ticket?.passenger_full_name ||
    ticket?.passenger_name ||
    ticket?.full_name ||
    nestedPassenger.full_name ||
    nestedPassenger.passenger_name;

  if (normalizeText(directName)) {
    return normalizeText(directName);
  }

  const parts = [
    ticket?.passenger_last_name,
    ticket?.passenger_first_name,
    ticket?.passenger_middle_name,
  ].filter(Boolean);

  if (parts.length > 0) {
    return parts.join(' ');
  }

  const nestedParts = [
    nestedPassenger.last_name,
    nestedPassenger.first_name,
    nestedPassenger.middle_name,
  ].filter(Boolean);

  if (nestedParts.length > 0) {
    return nestedParts.join(' ');
  }

  if (ticket?.passenger_id) {
    return `Пассажир #${ticket.passenger_id}`;
  }

  return 'Пассажир';
};

const getFlightNumber = (booking, ticket) =>
  ticket?.flight_number ||
  ticket?.flight?.flight_number ||
  booking?.flight_number ||
  booking?.flight?.flight_number ||
  '—';

const getRouteText = (booking, ticket) => {
  const departure =
    ticket?.departure_city ||
    ticket?.departure_airport_city ||
    ticket?.flight?.departure_city ||
    booking?.departure_city ||
    booking?.departure_airport_city ||
    booking?.flight?.departure_city ||
    '';

  const arrival =
    ticket?.arrival_city ||
    ticket?.arrival_airport_city ||
    ticket?.flight?.arrival_city ||
    booking?.arrival_city ||
    booking?.arrival_airport_city ||
    booking?.flight?.arrival_city ||
    '';

  if (departure || arrival) {
    return `${departure || '—'} → ${arrival || '—'}`;
  }

  return '—';
};

const getAirportCodesText = (booking, ticket) => {
  const departureCode =
    ticket?.departure_airport_code ||
    ticket?.departure_iata_code ||
    ticket?.flight?.departure_airport_code ||
    booking?.departure_airport_code ||
    booking?.departure_iata_code ||
    booking?.flight?.departure_airport_code ||
    '';

  const arrivalCode =
    ticket?.arrival_airport_code ||
    ticket?.arrival_iata_code ||
    ticket?.flight?.arrival_airport_code ||
    booking?.arrival_airport_code ||
    booking?.arrival_iata_code ||
    booking?.flight?.arrival_airport_code ||
    '';

  if (departureCode || arrivalCode) {
    return `${departureCode || '—'} → ${arrivalCode || '—'}`;
  }

  return '—';
};

const getDepartureDateTime = (booking, ticket) =>
  ticket?.departure_datetime ||
  ticket?.flight?.departure_datetime ||
  booking?.departure_datetime ||
  booking?.flight?.departure_datetime ||
  '';

const getArrivalDateTime = (booking, ticket) =>
  ticket?.arrival_datetime ||
  ticket?.flight?.arrival_datetime ||
  booking?.arrival_datetime ||
  booking?.flight?.arrival_datetime ||
  '';

const getTicketIssuedAt = (ticket) =>
  ticket?.issued_at ||
  ticket?.issued_date_at ||
  ticket?.ticket_date_created_at ||
  ticket?.created_at ||
  '';

const buildPrintableTicketsHtml = ({
  booking,
  tickets,
  formatDateTime,
  formatPrice,
}) => {
  const orderNumber = booking?.order_number || booking?.id || '—';
  const totalAmount = formatPrice(
    booking?.total_amount,
    booking?.currency_code || 'XOF'
  );

  const ticketCards = tickets
    .map((ticket, index) => {
      const passengerName = getPassengerName(ticket);
      const flightNumber = getFlightNumber(booking, ticket);
      const routeText = getRouteText(booking, ticket);
      const airportCodesText = getAirportCodesText(booking, ticket);
      const departureDateTime = getDepartureDateTime(booking, ticket);
      const arrivalDateTime = getArrivalDateTime(booking, ticket);
      const issuedAt = getTicketIssuedAt(ticket);

      return `
        <article class="print-ticket">
          <div class="print-ticket__header">
            <div>
              <div class="print-ticket__system">Airline Ticket System</div>
              <h2>Электронный билет</h2>
            </div>
            <div class="print-ticket__number">
              <span>Билет</span>
              <strong>${printableValue(ticket?.ticket_number)}</strong>
            </div>
          </div>

          <div class="print-ticket__route">
            <div>
              <span>Маршрут</span>
              <strong>${printableValue(routeText)}</strong>
              <em>${printableValue(airportCodesText)}</em>
            </div>
            <div>
              <span>Рейс</span>
              <strong>${printableValue(flightNumber)}</strong>
              <em>${printableValue(ticket?.airline_name || booking?.airline_name || '')}</em>
            </div>
          </div>

          <div class="print-ticket__grid">
            <div>
              <span>Пассажир</span>
              <strong>${printableValue(passengerName)}</strong>
            </div>

            <div>
              <span>Место</span>
              <strong>${printableValue(ticket?.seat_number)}</strong>
            </div>

            <div>
              <span>Статус билета</span>
              <strong>${printableValue(ticket?.ticket_status)}</strong>
            </div>

            <div>
              <span>Заказ</span>
              <strong>#${printableValue(orderNumber)}</strong>
            </div>

            <div>
              <span>Вылет</span>
              <strong>${printableValue(formatDateTime(departureDateTime))}</strong>
            </div>

            <div>
              <span>Прилёт</span>
              <strong>${printableValue(formatDateTime(arrivalDateTime))}</strong>
            </div>

            <div>
              <span>Оформлен</span>
              <strong>${printableValue(formatDateTime(issuedAt))}</strong>
            </div>

            <div>
              <span>Сумма заказа</span>
              <strong>${printableValue(totalAmount)}</strong>
            </div>
          </div>

          <div class="print-ticket__footer">
            <div>
              <strong>Важно</strong>
              <span>Сохраните билет до завершения поездки. При регистрации может потребоваться документ пассажира.</span>
            </div>
            <div class="print-ticket__copy">
              Экземпляр ${index + 1} из ${tickets.length}
            </div>
          </div>
        </article>
      `;
    })
    .join('');

  return `
    <!doctype html>
    <html lang="ru">
      <head>
        <meta charset="utf-8" />
        <title>Билеты заказа #${escapeHtml(orderNumber)}</title>
        <style>
          * {
            box-sizing: border-box;
          }

          body {
            margin: 0;
            padding: 28px;
            background: #f8fafc;
            color: #0f172a;
            font-family: Arial, sans-serif;
          }

          .print-page {
            max-width: 980px;
            margin: 0 auto;
          }

          .print-actions {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 12px;
            margin-bottom: 18px;
            padding: 16px;
            border-radius: 18px;
            background: #ffffff;
            border: 1px solid #e2e8f0;
          }

          .print-actions h1 {
            margin: 0;
            font-size: 22px;
          }

          .print-actions p {
            margin: 4px 0 0;
            color: #64748b;
            font-size: 14px;
          }

          .print-actions button {
            height: 42px;
            padding: 0 18px;
            border: none;
            border-radius: 12px;
            background: #2563eb;
            color: #ffffff;
            font-weight: 700;
            cursor: pointer;
          }

          .print-ticket {
            margin-bottom: 22px;
            padding: 26px;
            border-radius: 24px;
            background: #ffffff;
            border: 1px solid #dbe4f0;
            page-break-inside: avoid;
          }

          .print-ticket__header,
          .print-ticket__route,
          .print-ticket__footer {
            display: flex;
            justify-content: space-between;
            gap: 18px;
          }

          .print-ticket__header {
            align-items: flex-start;
            padding-bottom: 18px;
            border-bottom: 1px solid #e2e8f0;
          }

          .print-ticket__system {
            display: inline-flex;
            margin-bottom: 8px;
            padding: 6px 10px;
            border-radius: 999px;
            background: #eff6ff;
            color: #1d4ed8;
            font-size: 12px;
            font-weight: 800;
            text-transform: uppercase;
          }

          .print-ticket h2 {
            margin: 0;
            font-size: 28px;
            letter-spacing: -0.03em;
          }

          .print-ticket__number {
            text-align: right;
          }

          .print-ticket span,
          .print-ticket em {
            display: block;
            color: #64748b;
            font-size: 13px;
            font-style: normal;
          }

          .print-ticket strong {
            display: block;
            margin-top: 5px;
            color: #0f172a;
            font-size: 16px;
          }

          .print-ticket__number strong {
            font-size: 20px;
          }

          .print-ticket__route {
            margin: 20px 0;
            padding: 18px;
            border-radius: 18px;
            background: #f8fbff;
            border: 1px solid #e2e8f0;
          }

          .print-ticket__route strong {
            font-size: 22px;
          }

          .print-ticket__grid {
            display: grid;
            grid-template-columns: repeat(2, minmax(0, 1fr));
            gap: 12px;
          }

          .print-ticket__grid div {
            padding: 14px;
            border-radius: 16px;
            border: 1px solid #e2e8f0;
            background: #ffffff;
          }

          .print-ticket__footer {
            margin-top: 20px;
            padding-top: 16px;
            border-top: 1px solid #e2e8f0;
            align-items: flex-end;
          }

          .print-ticket__footer div:first-child {
            max-width: 620px;
          }

          .print-ticket__footer strong {
            font-size: 14px;
          }

          .print-ticket__footer span {
            margin-top: 5px;
            line-height: 1.5;
          }

          .print-ticket__copy {
            color: #64748b;
            font-size: 13px;
            font-weight: 700;
            white-space: nowrap;
          }

          @media print {
            body {
              padding: 0;
              background: #ffffff;
            }

            .print-actions {
              display: none;
            }

            .print-ticket {
              border-radius: 0;
              border: none;
              margin: 0 0 18px;
              padding: 18px;
              page-break-inside: avoid;
            }
          }
        </style>
      </head>

      <body>
        <main class="print-page">
          <section class="print-actions">
            <div>
              <h1>Печать билетов заказа #${escapeHtml(orderNumber)}</h1>
              <p>Всего билетов: ${tickets.length}</p>
            </div>

            <button onclick="window.print()">Печать</button>
          </section>

          ${ticketCards}
        </main>
      </body>
    </html>
  `;
};

const MyBookingsPage = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [printing, setPrinting] = useState(false);
  const [error, setError] = useState('');

  const highlightOrderId = location.state?.highlightOrderId;

  useEffect(() => {
    const loadBookings = async () => {
      try {
        setLoading(true);
        setError('');

        const orders = await fetchOrders();

        const bookingsWithTickets = await Promise.all(
          (Array.isArray(orders) ? orders : []).map(async (order) => {
            try {
              const tickets = await getTicketsByOrder(order.id);

              return {
                ...order,
                tickets: Array.isArray(tickets) ? tickets : [],
                paid:
                  order.order_status === 'paid' ||
                  order.order_status === 'ticketed',
              };
            } catch {
              return {
                ...order,
                tickets: [],
                paid:
                  order.order_status === 'paid' ||
                  order.order_status === 'ticketed',
              };
            }
          })
        );

        setBookings(bookingsWithTickets);
      } catch (err) {
        setError(err.message || 'Не удалось загрузить бронирования');
      } finally {
        setLoading(false);
      }
    };

    loadBookings();
  }, [location.state]);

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

  const formatPrice = (value, currency = 'XOF') => {
    const amount = Number(value || 0);
    return `${amount.toLocaleString('ru-RU')} ${currency}`;
  };

  const getCancelReasonText = (booking) => {
    const meta = safeParseComment(booking.comment);

    const reason =
      meta.reservation_cancel_reason ||
      meta.cancel_reason ||
      meta.order_cancel_reason ||
      meta.reason ||
      '';

    if (reason === 'payment_deadline_passed') {
      return 'Бронирование было автоматически отменено, потому что оплата не была выполнена до установленного срока.';
    }

    if (reason === 'payment_deleted') {
      return 'Заказ был отменён после удаления связанного платежа.';
    }

    if (reason === 'user_cancelled') {
      return 'Заказ был отменён пользователем.';
    }

    if (reason === 'operator_cancelled' || reason === 'admin_cancelled') {
      return 'Заказ был отменён оператором или администратором.';
    }

    if (booking.payment_deadline) {
      return `Заказ отменён. Повторная оплата недоступна. Срок оплаты: ${formatDateTime(
        booking.payment_deadline
      )}.`;
    }

    return 'Заказ отменён. Повторная оплата недоступна. Для поездки нужно создать новое бронирование.';
  };

  const getBookingUiState = (booking) => {
    const status = String(booking.order_status || '').toLowerCase();
    const tickets = Array.isArray(booking.tickets) ? booking.tickets : [];
    const hasTickets = tickets.length > 0;
    const isPaidLike = booking.paid || status === 'paid' || status === 'ticketed';
    const now = new Date();

    const paymentDeadlineDate = booking.payment_deadline
      ? new Date(booking.payment_deadline)
      : null;

    const paymentDeadlinePassed =
      paymentDeadlineDate &&
      !Number.isNaN(paymentDeadlineDate.getTime()) &&
      paymentDeadlineDate <= now;

    if (status === 'ticketed' || hasTickets) {
      return {
        label: 'Билет оформлен',
        rawStatusLabel: 'ticketed',
        note: 'Билеты выпущены. Можно открыть маршрут-квитанцию, распечатать билеты и проверить детали поездки.',
        noteVariant: 'success',
        canPay: false,
        canOpenTicket: true,
        isFinal: false,
      };
    }

    if (status === 'paid') {
      return {
        label: 'Оплата подтверждена',
        rawStatusLabel: 'paid',
        note: 'Оплата получена. Система завершает выпуск билета.',
        noteVariant: 'success',
        canPay: false,
        canOpenTicket: false,
        isFinal: false,
      };
    }

    if (status === 'refunded') {
      return {
        label: 'Возвращён',
        rawStatusLabel: 'refunded',
        note: 'По этому заказу выполнен возврат. Повторная оплата и выпуск билета недоступны.',
        noteVariant: 'info',
        canPay: false,
        canOpenTicket: false,
        isFinal: true,
      };
    }

    if (status === 'cancelled') {
      return {
        label: 'Отменён',
        rawStatusLabel: 'cancelled',
        note: getCancelReasonText(booking),
        noteVariant: 'danger',
        canPay: false,
        canOpenTicket: false,
        isFinal: true,
      };
    }

    if (status === 'reserved') {
      if (paymentDeadlinePassed) {
        return {
          label: 'Срок оплаты истёк',
          rawStatusLabel: 'reserved_expired',
          note: 'Срок оплаты уже истёк. Этот заказ больше нельзя оплачивать. Если автоотмена ещё не отразилась в списке, страница обновится автоматически позже.',
          noteVariant: 'danger',
          canPay: false,
          canOpenTicket: false,
          isFinal: true,
        };
      }

      return {
        label: 'Ожидается оплата',
        rawStatusLabel: 'reserved',
        note: booking.payment_deadline
          ? `Оплатите заказ до ${formatDateTime(
              booking.payment_deadline
            )}, иначе бронирование будет автоматически отменено.`
          : 'Ожидается оплата. После успешной оплаты билет появится автоматически.',
        noteVariant: 'warning',
        canPay: true,
        canOpenTicket: false,
        isFinal: false,
      };
    }

    if (status === 'created') {
      return {
        label: 'Создан',
        rawStatusLabel: 'created',
        note: booking.payment_deadline
          ? `Заказ создан. Для завершения бронирования выполните оплату до ${formatDateTime(
              booking.payment_deadline
            )}.`
          : 'Заказ создан. Для завершения бронирования выполните оплату.',
        noteVariant: 'warning',
        canPay: true,
        canOpenTicket: false,
        isFinal: false,
      };
    }

    if (isPaidLike) {
      return {
        label: 'Оплачен',
        rawStatusLabel: 'paid',
        note: 'Оплата подтверждена. Ожидается выпуск билета.',
        noteVariant: 'success',
        canPay: false,
        canOpenTicket: false,
        isFinal: false,
      };
    }

    return {
      label: status || '—',
      rawStatusLabel: status || 'unknown',
      note: 'Проверьте детали заказа.',
      noteVariant: 'info',
      canPay: false,
      canOpenTicket: false,
      isFinal: false,
    };
  };

  const normalizedBookings = useMemo(() => {
    return [...bookings]
      .map((booking) => ({
        ...booking,
        bookingKey: booking.order_number || `order-${booking.id}`,
      }))
      .sort((a, b) => {
        const first = a.order_date_created_at
          ? new Date(a.order_date_created_at).getTime()
          : 0;

        const second = b.order_date_created_at
          ? new Date(b.order_date_created_at).getTime()
          : 0;

        return second - first;
      });
  }, [bookings]);

  const openOrderDetail = (booking) => {
    const orderId = Number(booking?.id || 0);
    if (!orderId) return;

    navigate(`/orders/${orderId}/detail`, {
      state: {
        order: booking,
      },
    });
  };

  const handlePrintTickets = (booking, ticketsToPrint) => {
    const printableTickets = Array.isArray(ticketsToPrint)
      ? ticketsToPrint.filter(Boolean)
      : [];

    if (printableTickets.length === 0) {
      setError('Нет билетов для печати');
      return;
    }

    try {
      setPrinting(true);
      setError('');

      const printWindow = window.open('', '_blank', 'width=980,height=720');

      if (!printWindow) {
        setError('Браузер заблокировал окно печати. Разрешите всплывающие окна для сайта.');
        return;
      }

      const html = buildPrintableTicketsHtml({
        booking,
        tickets: printableTickets,
        formatDateTime,
        formatPrice,
      });

      printWindow.document.open();
      printWindow.document.write(html);
      printWindow.document.close();

      printWindow.focus();

      window.setTimeout(() => {
        printWindow.print();
      }, 350);
    } catch (err) {
      setError(err.message || 'Не удалось открыть печать билетов');
    } finally {
      setPrinting(false);
    }
  };

  return (
    <div className="my-bookings-page">
      <section className="bookings-hero">
        <div className="bookings-hero__content">
          <span className="bookings-hero__badge">Airline Ticket System</span>
          <h1>Мои бронирования</h1>
          <p>
            Здесь отображаются заказы, оплаты и выпущенные билеты из базы данных.
          </p>
        </div>
      </section>

      <main className="bookings-container">
        <div className="bookings-card">
          <div className="bookings-header">
            <h2>Список бронирований</h2>
            <p>Проверяйте статус заказов, сроки оплаты и выпущенные билеты.</p>
          </div>

          {loading ? (
            <div className="bookings-empty">
              <div className="bookings-empty__icon">⏳</div>
              <h3>Загрузка бронирований...</h3>
              <p>Подождите немного, данные загружаются из базы данных.</p>
            </div>
          ) : error ? (
            <div className="bookings-empty">
              <div className="bookings-empty__icon">⚠️</div>
              <h3>Ошибка</h3>
              <p>{error}</p>
            </div>
          ) : normalizedBookings.length === 0 ? (
            <div className="bookings-empty">
              <div className="bookings-empty__icon">✈️</div>
              <h3>Бронирований пока нет</h3>
              <p>После оформления заказа и оплаты ваши билеты появятся здесь.</p>
            </div>
          ) : (
            <div className="bookings-list">
              {normalizedBookings.map((booking) => {
                const isHighlighted =
                  Number(highlightOrderId) &&
                  Number(booking.id) === Number(highlightOrderId);

                const tickets = Array.isArray(booking.tickets)
                  ? booking.tickets
                  : [];

                const payableOrderId = Number(booking.id || 0);
                const ui = getBookingUiState(booking);

                return (
                  <section
                    key={booking.bookingKey}
                    className={`booking-card ${
                      isHighlighted ? 'booking-card--highlight' : ''
                    }`}
                  >
                    <div className="booking-card__top">
                      <div>
                        <div className="booking-order-number">
                          Заказ #{booking.order_number || booking.id}
                        </div>

                        <div className="booking-status">{ui.label}</div>
                      </div>

                      <div className="booking-price">
                        {formatPrice(
                          booking.total_amount,
                          booking.currency_code || 'XOF'
                        )}
                      </div>
                    </div>

                    <div className="booking-meta">
                      <div className="booking-meta-box">
                        <span>Создан</span>
                        <strong>
                          {formatDateTime(booking.order_date_created_at)}
                        </strong>
                      </div>

                      <div className="booking-meta-box">
                        <span>Оплатить до</span>
                        <strong>{formatDateTime(booking.payment_deadline)}</strong>
                      </div>

                      <div className="booking-meta-box">
                        <span>Статус</span>
                        <strong>{ui.label}</strong>
                      </div>
                    </div>

                    <div
                      className={`booking-state-note booking-state-note--${ui.noteVariant}`}
                    >
                      {ui.note}
                    </div>

                    <div className="booking-tickets">
                      <div className="booking-tickets__header">
                        <h4>Билеты</h4>

                        {tickets.length > 0 && (
                          <button
                            type="button"
                            className="booking-print-btn"
                            onClick={() => handlePrintTickets(booking, tickets)}
                            disabled={printing}
                          >
                            {tickets.length > 1
                              ? `Печать всех билетов (${tickets.length})`
                              : 'Печать билета'}
                          </button>
                        )}
                      </div>

                      {tickets.length === 0 ? (
                        <div className="booking-tickets-empty">
                          <div className="booking-tickets-empty__icon">🎫</div>

                          <div className="booking-tickets-empty__content">
                            <strong>
                              {ui.canOpenTicket
                                ? 'Билет доступен'
                                : ui.rawStatusLabel === 'paid'
                                ? 'Билет оформляется'
                                : ui.isFinal
                                ? 'Билеты недоступны'
                                : 'Билеты пока не выпущены'}
                            </strong>

                            <p>{ui.note}</p>

                            <div className="booking-action-row">
                              <button
                                className="booking-pay-btn"
                                onClick={() => openOrderDetail(booking)}
                              >
                                Детали заказа
                              </button>

                              {ui.canPay && payableOrderId > 0 && (
                                <button
                                  className="booking-pay-btn"
                                  onClick={() =>
                                    navigate(`/payment/${payableOrderId}`, {
                                      state: {
                                        order: booking,
                                        totalAmount: booking.total_amount || 0,
                                      },
                                    })
                                  }
                                >
                                  Перейти к оплате
                                </button>
                              )}

                              {ui.isFinal && (
                                <button
                                  className="booking-pay-btn"
                                  onClick={() => navigate('/')}
                                >
                                  Найти новый рейс
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ) : (
                        <>
                          <div className="booking-tickets-list">
                            {tickets.map((ticket, index) => (
                              <div
                                key={ticket.id || ticket.ticket_number || index}
                                className="booking-ticket-card"
                              >
                                <div className="booking-ticket-card__row">
                                  <span>Номер билета</span>
                                  <strong>{ticket.ticket_number || '—'}</strong>
                                </div>

                                <div className="booking-ticket-card__row">
                                  <span>Пассажир</span>
                                  <strong>{getPassengerName(ticket)}</strong>
                                </div>

                                <div className="booking-ticket-card__row">
                                  <span>Статус</span>
                                  <strong>{ticket.ticket_status || '—'}</strong>
                                </div>

                                <div className="booking-ticket-card__row">
                                  <span>Место</span>
                                  <strong>{ticket.seat_number || '—'}</strong>
                                </div>

                                <div className="booking-ticket-card__row">
                                  <span>Оформлен</span>
                                  <strong>{formatDateTime(getTicketIssuedAt(ticket))}</strong>
                                </div>

                                <div className="booking-ticket-card__actions">
                                  <button
                                    type="button"
                                    className="booking-print-small-btn"
                                    onClick={() =>
                                      handlePrintTickets(booking, [ticket])
                                    }
                                    disabled={printing}
                                  >
                                    Печать этого билета
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>

                          <div className="booking-footer">
                            <button
                              className="booking-pay-btn"
                              onClick={() => openOrderDetail(booking)}
                            >
                              Детали заказа
                            </button>

                            <button
                              className="booking-pay-btn"
                              onClick={() => handlePrintTickets(booking, tickets)}
                              disabled={printing}
                            >
                              {tickets.length > 1
                                ? 'Печать всех билетов'
                                : 'Печать билета'}
                            </button>

                            {ui.canOpenTicket ? (
                              <>
                                <button
                                  className="booking-pay-btn"
                                  onClick={() =>
                                    navigate(`/tickets/${payableOrderId}`, {
                                      state: {
                                        order: booking,
                                        tickets,
                                      },
                                    })
                                  }
                                >
                                  Открыть билет
                                </button>

                                <button
                                  className="booking-pay-btn"
                                  onClick={() =>
                                    navigate(`/tickets/${payableOrderId}/pdf`, {
                                      state: {
                                        order: booking,
                                        tickets,
                                      },
                                    })
                                  }
                                >
                                  Скачать PDF
                                </button>
                              </>
                            ) : ui.canPay && payableOrderId > 0 ? (
                              <button
                                className="booking-pay-btn"
                                onClick={() =>
                                  navigate(`/payment/${payableOrderId}`, {
                                    state: {
                                      order: booking,
                                      totalAmount: booking.total_amount || 0,
                                    },
                                  })
                                }
                              >
                                Перейти к оплате
                              </button>
                            ) : (
                              <div className="ticket-badge">{ui.label}</div>
                            )}
                          </div>
                        </>
                      )}
                    </div>

                    <div className="booking-footer">
                      {tickets.length > 0 ? (
                        <div className="ticket-badge">
                          Билетов: {tickets.length}
                        </div>
                      ) : (
                        <div className="ticket-badge">{ui.label}</div>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default MyBookingsPage;