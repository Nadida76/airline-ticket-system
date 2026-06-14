import './PassengerForm.css';

const PassengerForm = ({ index, passenger, onChange, onRemove, showRemove }) => {
  const handleChange = (e) => {
    const { name, value } = e.target;
    onChange({ [name]: value });
  };

  return (
    <div className="passenger-form">
      <div className="passenger-header">
        <h3>Пассажир {index + 1}</h3>
        {showRemove && (
          <button type="button" onClick={onRemove} className="remove-btn">
            ✕
          </button>
        )}
      </div>
      
      <div className="form-grid">
        <div className="form-group">
          <label>Имя *</label>
          <input
            type="text"
            name="first_name"
            value={passenger.first_name}
            onChange={handleChange}
            placeholder="Имя"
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
            placeholder="Фамилия"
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
          <label>Номер документа *</label>
          <input
            type="text"
            name="document_number"
            value={passenger.document_number}
            onChange={handleChange}
            placeholder="Номер паспорта"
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
            placeholder="email@example.com"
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
            placeholder="+7 (999) 123-45-67"
          />
        </div>
      </div>
    </div>
  );
};

export default PassengerForm;