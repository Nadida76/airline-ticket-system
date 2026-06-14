import { useState } from 'react';
import './FlightSearchForm.css';

const FlightSearchForm = ({ onSearch }) => {
  const [filters, setFilters] = useState({
    departure_city: '',
    arrival_city: '',
    departure_date: '',
    passengers: 1,
  });

  const handleSubmit = (e) => {
    e.preventDefault();
    if (filters.departure_city && filters.arrival_city && filters.departure_date) {
      onSearch(filters);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFilters(prev => ({ ...prev, [name]: value }));
  };

  return (
    <div className="flight-search-form">
      <h2>Поиск рейсов</h2>
      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label>Город отправления:</label>
          <input
            type="text"
            name="departure_city"
            value={filters.departure_city}
            onChange={handleChange}
            placeholder="Например: Bissau"
            required
          />
        </div>

        <div className="form-group">
          <label>Город прибытия:</label>
          <input
            type="text"
            name="arrival_city"
            value={filters.arrival_city}
            onChange={handleChange}
            placeholder="Например: Dakar"
            required
          />
        </div>

        <div className="form-group">
          <label>Дата вылета:</label>
          <input
            type="date"
            name="departure_date"
            value={filters.departure_date}
            onChange={handleChange}
            required
          />
        </div>

        <div className="form-group">
          <label>Количество пассажиров:</label>
          <input
            type="number"
            name="passengers"
            value={filters.passengers}
            onChange={handleChange}
            min="1"
            max="9"
          />
        </div>

        <button type="submit" className="btn-primary">
          Найти рейсы
        </button>
      </form>
    </div>
  );
};

export default FlightSearchForm;