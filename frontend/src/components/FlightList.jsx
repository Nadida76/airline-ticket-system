import './FlightList.css';

const FlightList = ({ flights, onSelect, selectedFlight }) => {
  if (!flights || flights.length === 0) {
    return (
      <div className="flight-list">
        <p className="muted">Введите параметры поиска, чтобы увидеть доступные рейсы</p>
      </div>
    );
  }

  const formatDateTime = (datetime) => {
    const date = new Date(datetime);
    return date.toLocaleString('ru-RU');
  };

  return (
    <div className="flight-list">
      <h2>Доступные рейсы ({flights.length})</h2>
      <div className="flight-cards">
        {flights.map((flight) => (
          <div
            key={flight.id}
            className={`flight-card ${selectedFlight?.id === flight.id ? 'selected' : ''}`}
            onClick={() => onSelect(flight)}
          >
            <div className="flight-header">
              <span className="flight-number">{flight.flight_number}</span>
              <span className="airline-name">{flight.airline_name || 'Airline'}</span>
            </div>
            <div className="flight-route">
              <div className="departure">
                <div className="time">{formatDateTime(flight.departure_datetime)}</div>
                <div className="city">{flight.departure_city || 'Departure'}</div>
              </div>
              <div className="arrow">→</div>
              <div className="arrival">
                <div className="time">{formatDateTime(flight.arrival_datetime)}</div>
                <div className="city">{flight.arrival_city || 'Arrival'}</div>
              </div>
            </div>
            <div className="flight-details">
              <span className="price">{flight.price || flight.total_price} ₽</span>
              <span className="seats">Свободно мест: {flight.available_seats}</span>
            </div>
            {flight.class_name && (
              <div className="class-info">Класс: {flight.class_name}</div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default FlightList;