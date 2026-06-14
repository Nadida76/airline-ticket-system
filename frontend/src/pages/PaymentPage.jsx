import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  createPayment,
  confirmPayment,
  getOrderDetail,
} from '../api/client';
import './PaymentPage.css';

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

const safeParseComment = (comment) => {
  if (!comment || typeof comment !== 'string') return {};
  try {
    const parsed = JSON.parse(comment);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

const getCancelReasonText = (order, meta) => {
  const reason =
    meta?.reservation_cancel_reason ||
    meta?.cancel_reason ||
    meta?.order_cancel_reason ||
    meta?.reason ||
    '';

  if (reason === 'payment_deadline_passed') {
    return 'Этот заказ был автоматически отменён, потому что оплата не была выполнена до установленного срока.';
  }

  if (reason === 'payment_deleted') {
    return 'Этот заказ был отменён после удаления или аннулирования связанного платежа.';
  }

  if (reason === 'user_cancelled') {
    return 'Этот заказ был отменён пользователем.';
  }

  if (reason === 'operator_cancelled' || reason === 'admin_cancelled') {
    return 'Этот заказ был отменён оператором или администратором.';
  }

  if (order?.payment_deadline) {
    return `Этот заказ отменён. Повторная оплата недоступна. Срок оплаты был до ${formatDateTime(
      order.payment_deadline
    )}.`;
  }

  return 'Этот заказ отменён. Повторная оплата недоступна. Для поездки нужно создать новое бронирование.';
};

const getOrderPaymentState = (order, meta) => {
  const status = String(order?.order_status || '').toLowerCase();
  const hasTickets =
    Array.isArray(order?.tickets) && order.tickets.length > 0;

  const deadlineDate = order?.payment_deadline
    ? new Date(order.payment_deadline)
    : null;

  const now = new Date();
  const deadlinePassed =
    deadlineDate &&
    !Number.isNaN(deadlineDate.getTime()) &&
    deadlineDate <= now;

  if (status === 'ticketed' || hasTickets) {
    return {
      label: 'Билет уже оформлен',
      note: 'Этот заказ уже завершён. Повторная оплата не требуется.',
      noteVariant: 'success',
      canPay: false,
      canOpenTicket: true,
      isFinal: false,
    };
  }

  if (status === 'paid') {
    return {
      label: 'Заказ уже оплачен',
      note: 'Оплата уже подтверждена. Система завершает выпуск билета.',
      noteVariant: 'success',
      canPay: false,
      canOpenTicket: false,
      isFinal: false,
    };
  }

  if (status === 'refunded') {
    return {
      label: 'Заказ возвращён',
      note: 'По этому заказу уже выполнен возврат. Повторная оплата недоступна.',
      noteVariant: 'info',
      canPay: false,
      canOpenTicket: false,
      isFinal: true,
    };
  }

  if (status === 'cancelled') {
    return {
      label: 'Заказ отменён',
      note: getCancelReasonText(order, meta),
      noteVariant: 'danger',
      canPay: false,
      canOpenTicket: false,
      isFinal: true,
    };
  }

  if (status === 'reserved') {
    if (deadlinePassed) {
      return {
        label: 'Срок оплаты истёк',
        note: 'Срок оплаты уже истёк. Этот заказ больше нельзя оплачивать. Если автоотмена ещё не отразилась в интерфейсе, она будет завершена автоматически.',
        noteVariant: 'danger',
        canPay: false,
        canOpenTicket: false,
        isFinal: true,
      };
    }

    return {
      label: 'Ожидается оплата',
      note: order?.payment_deadline
        ? `Оплатите заказ до ${formatDateTime(
            order.payment_deadline
          )}, иначе бронирование будет автоматически отменено.`
        : 'Ожидается оплата. После успешной оплаты билет будет выпущен автоматически.',
      noteVariant: 'warning',
      canPay: true,
      canOpenTicket: false,
      isFinal: false,
    };
  }

  if (status === 'created') {
    return {
      label: 'Заказ создан',
      note: order?.payment_deadline
        ? `Для завершения бронирования выполните оплату до ${formatDateTime(
            order.payment_deadline
          )}.`
        : 'Для завершения бронирования требуется оплата.',
      noteVariant: 'warning',
      canPay: true,
      canOpenTicket: false,
      isFinal: false,
    };
  }

  return {
    label: order?.order_status || '—',
    note: 'Проверьте состояние заказа перед оплатой.',
    noteVariant: 'info',
    canPay: false,
    canOpenTicket: false,
    isFinal: false,
  };
};

const PaymentPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { orderId } = useParams();

  const orderFromState = location.state?.order || null;
  const totalAmountFromState = location.state?.totalAmount || 0;

  const resolvedOrderId = Number(orderId) || Number(orderFromState?.id) || 0;

  const [order, setOrder] = useState(orderFromState);
  const [paymentMethod, setPaymentMethod] = useState('card');
  const [cardData, setCardData] = useState({
    cardNumber: '',
    cardHolder: '',
    expiryDate: '',
    cvv: '',
  });
  const [loading, setLoading] = useState(false);
  const [loadingOrder, setLoadingOrder] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    const loadOrder = async () => {
      if (!resolvedOrderId) return;

      try {
        setLoadingOrder(true);
        setError('');
        const freshOrder = await getOrderDetail(resolvedOrderId);
        setOrder(freshOrder);
      } catch (err) {
        setError(err.message || 'Не удалось загрузить данные заказа');
      } finally {
        setLoadingOrder(false);
      }
    };

    loadOrder();
  }, [resolvedOrderId]);

  const meta = useMemo(() => safeParseComment(order?.comment), [order?.comment]);

  const totalAmount = useMemo(
    () => Number(order?.total_amount || totalAmountFromState || 0),
    [order, totalAmountFromState]
  );

  const currencyCode = order?.currency_code || 'XOF';

  const routeText = useMemo(() => {
    const departure = order?.departure_city || '—';
    const arrival = order?.arrival_city || '—';
    return `${departure} → ${arrival}`;
  }, [order]);

  const flightLabel = order?.flight_number || '—';
  const passengersCount = Array.isArray(order?.passengers) ? order.passengers.length : 0;

  const paymentUi = useMemo(
    () => getOrderPaymentState(order, meta),
    [order, meta]
  );

  const handleCardChange = (e) => {
    const { name, value } = e.target;
    setCardData((prev) => ({ ...prev, [name]: value }));
  };

  const handlePayment = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess('');

    try {
      if (!resolvedOrderId || Number.isNaN(resolvedOrderId)) {
        throw new Error('Не найден корректный id заказа для оплаты');
      }

      if (!paymentUi.canPay) {
        throw new Error('Оплата для этого заказа недоступна.');
      }

      if (!totalAmount || Number(totalAmount) <= 0) {
        throw new Error('Некорректная сумма оплаты');
      }

      if (paymentMethod === 'card') {
        if (
          !cardData.cardNumber.trim() ||
          !cardData.cardHolder.trim() ||
          !cardData.expiryDate.trim() ||
          !cardData.cvv.trim()
        ) {
          throw new Error('Заполните данные банковской карты');
        }
      }

      const payload = {
        order_id: resolvedOrderId,
        payment_method: String(paymentMethod),
        amount: Number(totalAmount),
        currency_code: String(currencyCode || 'XOF'),
      };

      const createdPayment = await createPayment(payload);
      const paymentId = Number(createdPayment?.id || 0);

      if (!paymentId) {
        throw new Error('Платёж создан, но сервер не вернул корректный идентификатор платежа');
      }

      await confirmPayment(paymentId);
      const freshOrder = await getOrderDetail(resolvedOrderId);

      setSuccess('Оплата прошла успешно.');

      const hasTickets =
        Array.isArray(freshOrder?.tickets) && freshOrder.tickets.length > 0;
      const orderStatus = String(freshOrder?.order_status || '').toLowerCase();

      if (hasTickets || orderStatus === 'ticketed') {
        navigate(`/tickets/${resolvedOrderId}`, {
          state: {
            order: freshOrder,
            tickets: freshOrder?.tickets || [],
            payment: {
              payment_method: paymentMethod,
              payment_date_at: new Date().toISOString(),
            },
          },
        });
        return;
      }

      navigate(`/orders/${resolvedOrderId}/detail`, {
        state: {
          order: freshOrder,
          paymentSuccess: true,
        },
      });
    } catch (err) {
      setError(err.message || 'Ошибка при оплате');
    } finally {
      setLoading(false);
    }
  };

  if (!resolvedOrderId && !loadingOrder) {
    return (
      <div className="payment-page">
        <main className="payment-container">
          <div className="payment-card payment-empty-card">
            <div className="payment-empty-card__icon">⚠</div>
            <h3>Заказ не найден</h3>
            <p>Не удалось определить заказ для оплаты.</p>
            <button className="primary-btn" onClick={() => navigate('/my-bookings')}>
              Вернуться к бронированиям
            </button>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="payment-page">
      <section className="payment-hero">
        <div className="payment-hero__content">
          <span className="payment-hero__badge">Airline Ticket System</span>
          <h1>Оплата заказа</h1>
          <p>Подтвердите оплату, чтобы завершить оформление и получить билет.</p>
        </div>
      </section>

      <main className="payment-container">
        <div className="payment-grid">
          <section className="payment-card">
            <div className="block-header">
              <h2>Способ оплаты</h2>
              <p>Выберите способ оплаты и заполните необходимые данные.</p>
            </div>

            <div className={`payment-state-note payment-state-note--${paymentUi.noteVariant}`}>
              <strong>{paymentUi.label}</strong>
              <p>{paymentUi.note}</p>
            </div>

            <form onSubmit={handlePayment} className="payment-form">
              <div className="payment-methods">
                <label className={`payment-method ${paymentMethod === 'card' ? 'active' : ''} ${!paymentUi.canPay ? 'disabled' : ''}`}>
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="card"
                    checked={paymentMethod === 'card'}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    disabled={!paymentUi.canPay}
                  />
                  <span>Банковская карта</span>
                </label>

                <label className={`payment-method ${paymentMethod === 'bank_transfer' ? 'active' : ''} ${!paymentUi.canPay ? 'disabled' : ''}`}>
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="bank_transfer"
                    checked={paymentMethod === 'bank_transfer'}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    disabled={!paymentUi.canPay}
                  />
                  <span>Банковский перевод</span>
                </label>

                <label className={`payment-method ${paymentMethod === 'mobile_money' ? 'active' : ''} ${!paymentUi.canPay ? 'disabled' : ''}`}>
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="mobile_money"
                    checked={paymentMethod === 'mobile_money'}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    disabled={!paymentUi.canPay}
                  />
                  <span>Mobile Money</span>
                </label>

                <label className={`payment-method ${paymentMethod === 'cash' ? 'active' : ''} ${!paymentUi.canPay ? 'disabled' : ''}`}>
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="cash"
                    checked={paymentMethod === 'cash'}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    disabled={!paymentUi.canPay}
                  />
                  <span>Наличные</span>
                </label>
              </div>

              {paymentMethod === 'card' && paymentUi.canPay && (
                <div className="card-form">
                  <div className="field">
                    <label>Номер карты</label>
                    <input
                      type="text"
                      name="cardNumber"
                      value={cardData.cardNumber}
                      onChange={handleCardChange}
                      placeholder="0000 0000 0000 0000"
                      autoComplete="off"
                    />
                  </div>

                  <div className="field">
                    <label>Имя владельца</label>
                    <input
                      type="text"
                      name="cardHolder"
                      value={cardData.cardHolder}
                      onChange={handleCardChange}
                      placeholder="IVAN IVANOV"
                      autoComplete="off"
                    />
                  </div>

                  <div className="payment-form-row">
                    <div className="field">
                      <label>Срок действия</label>
                      <input
                        type="text"
                        name="expiryDate"
                        value={cardData.expiryDate}
                        onChange={handleCardChange}
                        placeholder="MM/YY"
                        autoComplete="off"
                      />
                    </div>

                    <div className="field">
                      <label>CVV</label>
                      <input
                        type="password"
                        name="cvv"
                        value={cardData.cvv}
                        onChange={handleCardChange}
                        placeholder="***"
                        autoComplete="off"
                      />
                    </div>
                  </div>
                </div>
              )}

              {loadingOrder && <div className="message">Загрузка данных заказа...</div>}
              {error && <div className="message message--error">{error}</div>}
              {success && <div className="message message--success">{success}</div>}

              <div className="submit-row">
                {paymentUi.canPay ? (
                  <button
                    type="submit"
                    className="primary-btn"
                    disabled={loading || loadingOrder}
                  >
                    {loading
                      ? 'Обработка оплаты...'
                      : `Оплатить ${totalAmount} ${currencyCode}`}
                  </button>
                ) : paymentUi.canOpenTicket ? (
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={() =>
                      navigate(`/tickets/${resolvedOrderId}`, {
                        state: {
                          order,
                          tickets: order?.tickets || [],
                        },
                      })
                    }
                  >
                    Открыть билет
                  </button>
                ) : paymentUi.isFinal ? (
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={() => navigate('/')}
                  >
                    Найти новый рейс
                  </button>
                ) : (
                  <button
                    type="button"
                    className="primary-btn"
                    onClick={() => navigate(`/orders/${resolvedOrderId}/detail`)}
                  >
                    Открыть детали заказа
                  </button>
                )}
              </div>
            </form>
          </section>

          <aside className="payment-card summary-card">
            <div className="block-header">
              <h2>Информация по заказу</h2>
              <p>Проверьте детали перед оплатой.</p>
            </div>

            <div className="summary-group">
              <div className="summary-row">
                <span>Заказ</span>
                <strong>
                  {order?.order_number ? `#${order.order_number}` : `#${resolvedOrderId}`}
                </strong>
              </div>

              <div className="summary-row">
                <span>Статус</span>
                <strong>{paymentUi.label}</strong>
              </div>

              <div className="summary-row">
                <span>Рейс</span>
                <strong>{flightLabel}</strong>
              </div>

              <div className="summary-row">
                <span>Маршрут</span>
                <strong>{routeText}</strong>
              </div>

              <div className="summary-row">
                <span>Пассажиров</span>
                <strong>{passengersCount || '—'}</strong>
              </div>

              <div className="summary-row">
                <span>Оплатить до</span>
                <strong>{formatDateTime(order?.payment_deadline)}</strong>
              </div>
            </div>

            <div className="summary-total">
              <div className="summary-row total-row">
                <span>К оплате</span>
                <strong>
                  {totalAmount} {currencyCode}
                </strong>
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
};

export default PaymentPage;