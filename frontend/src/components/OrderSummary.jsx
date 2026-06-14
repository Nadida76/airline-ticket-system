import './OrderSummary.css';

const OrderSummary = ({ orderInfo, ticketInfo, onConfirmPayment, loading }) => {
  if (!orderInfo && !ticketInfo) {
    return (
      <div className="order-summary">
        <h3>Статус заказа</h3>
        <p className="muted">Заполните данные пассажира и создайте заказ</p>
      </div>
    );
  }

  if (ticketInfo) {
    return (
      <div className="order-summary">
        <h3>Билет оформлен!</h3>
        <div className="ticket-info">
          <div className="ticket-number">
            <strong>Номер билета:</strong> {ticketInfo.ticket_number}
          </div>
          <div className="ticket-status">
            <strong>Статус:</strong> <span className="success">{ticketInfo.ticket_status}</span>
          </div>
          <div className="issued-at">
            <strong>Дата оформления:</strong> {new Date(ticketInfo.issued_at).toLocaleString('ru-RU')}
          </div>
        </div>
        <button 
          className="btn-secondary"
          onClick={() => window.print()}
        >
          Распечатать билет
        </button>
      </div>
    );
  }

  return (
    <div className="order-summary">
      <h3>Информация о заказе</h3>
      <div className="order-info">
        <div className="order-number">
          <strong>Номер заказа:</strong> {orderInfo.order_number}
        </div>
        <div className="order-status">
          <strong>Статус:</strong> {orderInfo.order_status}
        </div>
        <div className="order-amount">
          <strong>Сумма:</strong> <span className="price">{orderInfo.total_amount} ₽</span>
        </div>
        {orderInfo.payment_deadline && (
          <div className="payment-deadline">
            <strong>Оплатить до:</strong> {new Date(orderInfo.payment_deadline).toLocaleString('ru-RU')}
          </div>
        )}
      </div>

      <button 
        className="btn-payment"
        onClick={onConfirmPayment}
        disabled={loading || orderInfo.order_status === 'paid'}
      >
        {loading ? 'Обработка...' : 'Подтвердить оплату'}
      </button>

      {orderInfo.order_status === 'paid' && (
        <p className="success-message">Заказ оплачен! Билет будет оформлен в ближайшее время.</p>
      )}
    </div>
  );
};

export default OrderSummary;