import { useState } from 'react';
import './PassengerOrderPanel.css';

const PassengerOrderPanel = ({ selectedFlight, onCreateOrder, loading }) => {
  const [passenger, setPassenger] = useState({
    first_name: '',
    last_name: '',
    birth_date: '',
    document_number: '',
    document_type: 'passport',
    email: '',
    phone: '',
  });

  if (!selectedFlight) {
    return (
      <div className="passenger-panel">
        <h3>Оформление заказа</h3>
        <p className="muted">Выберите рейс, чтобы продолжить</p>
      </div>
    );
  }

  const handleChange = (e) => {
    const { name, value } = e.target;
    setPassenger(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    
    const orderData = {
      flight_id: selectedFlight.id,
      fare_id: selectedFlight.fare_id || 1,
      passenger_ids: [], // В реальном приложении нужно сначала создать пассажира
      passengers: [passenger] // Для упрощения передаем данные пассажира
    };
    
    onCreateOrder(orderData);
  };

  return (
    <div className="passenger-panel">
      <h3>Оформление заказа</h3>
      <div className="selected-flight-info">
        <strong>Выбранный рейс:</strong> {selectedFlight.flight_number}
        <br />
        <strong>Маршрут:</strong> {selectedFlight.departure_city} → {selectedFlight.arrival_city}
        <br />
        <strong>Стоимость:</strong> {selectedFlight.price || selectedFlight.total_price} ₽
      </div>

      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label>Имя *</label>
          <input
            type="text"
            name="first_name"
            value={passenger.first_name}
            onChange={handleChange}
            required
          />
        </div>

        <div className="form-group">
          <label>Фамилия *</label>
          <input
            type="text"
            name="last_name"
            value={passenger.last_name}
            onChange={handleChange}
            required
          />
        </div>

        <div className="form-group">
          <label>Дата рождения *</label>
          <input
            type="date"
            name="birth_date"
            value={passenger.birth_date}
            onChange={handleChange}
            required
          />
        </div>

        <div className="form-group">
          <label>Тип документа</label>
          <select name="document_type" value={passenger.document_type} onChange={handleChange}>
            <option value="passport">Паспорт</option>
            <option value="id_card">Удостоверение личности</option>
          </select>
        </div>

        <div className="form-group">
          <label>Номер документа *</label>
          <input
            type="text"
            name="document_number"
            value={passenger.document_number}
            onChange={handleChange}
            required
          />
        </div>

        <div className="form-group">
          <label>Email *</label>
          <input
            type="email"
            name="email"
            value={passenger.email}
            onChange={handleChange}
            required
          />
        </div>

        <div className="form-group">
          <label>Телефон</label>
          <input
            type="tel"
            name="phone"
            value={passenger.phone}
            onChange={handleChange}
          />
        </div>

        <button type="submit" className="btn-primary" disabled={loading}>
          {loading ? 'Создание заказа...' : 'Забронировать билет'}
        </button>
      </form>
    </div>
  );
};

export default PassengerOrderPanel;