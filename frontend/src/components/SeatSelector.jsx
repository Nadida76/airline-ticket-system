import { useState } from 'react';
import './SeatSelector.css';

const SeatSelector = ({ flightId, passengerId, onSelectSeat, selectedSeat: initialSeat }) => {
  const [selectedSeat, setSelectedSeat] = useState(initialSeat);
  const [hoveredSeat, setHoveredSeat] = useState(null);

  // Схема салона: 8 рядов, 6 мест в ряду (A,B,C,D,E,F)
  const rows = Array.from({ length: 8 }, (_, i) => i + 1);
  const seats = ['A', 'B', 'C', 'D', 'E', 'F'];

  // Имитация занятых мест (в реальном приложении загружается с бэкенда)
  const occupiedSeats = ['2A', '2B', '3C', '3D', '4F', '5E', '6A', '7C'];
  
  // Имитация цен на места
  const getSeatPrice = (row, seat) => {
    if (row <= 2) return 500; // Передние ряды
    if (row >= 7) return 300; // Задние ряды
    if (seat === 'A' || seat === 'F') return 450; // Окна
    if (seat === 'C' || seat === 'D') return 400; // Проход
    return 350; // Средние места
  };

  const isOccupied = (row, seat) => {
    return occupiedSeats.includes(`${row}${seat}`);
  };

  const handleSeatClick = (row, seat) => {
    const seatId = `${row}${seat}`;
    if (!isOccupied(row, seat)) {
      const price = getSeatPrice(row, seat);
      setSelectedSeat(seatId);
      onSelectSeat(seatId, price);
    }
  };

  const getSeatClass = (row, seat) => {
    const seatId = `${row}${seat}`;
    if (selectedSeat === seatId) return 'seat selected';
    if (isOccupied(row, seat)) return 'seat occupied';
    if (hoveredSeat === seatId) return 'seat hovered';
    return 'seat available';
  };

  const getSeatType = (seat) => {
    if (seat === 'A' || seat === 'F') return 'window';
    if (seat === 'C' || seat === 'D') return 'aisle';
    return 'middle';
  };

  return (
    <div className="seat-selector">
      <h3>Выбор места</h3>
      <p className="seat-info">Выберите удобное место для пассажира</p>
      
      <div className="seat-map">
        <div className="cockpit">✈️ КАБИНА ПИЛОТОВ</div>
        
        {rows.map(row => (
          <div key={row} className="seat-row">
            <div className="row-number">{row}</div>
            <div className="seats-group">
              {seats.map(seat => {
                const seatType = getSeatType(seat);
                const isWindowSeat = seatType === 'window';
                const isAisleSeat = seatType === 'aisle';
                
                return (
                  <button
                    key={`${row}${seat}`}
                    className={`${getSeatClass(row, seat)} seat-type-${seatType}`}
                    onClick={() => handleSeatClick(row, seat)}
                    onMouseEnter={() => setHoveredSeat(`${row}${seat}`)}
                    onMouseLeave={() => setHoveredSeat(null)}
                    disabled={isOccupied(row, seat)}
                    title={`Место ${row}${seat}${isWindowSeat ? ' (у окна)' : isAisleSeat ? ' (у прохода)' : ''}`}
                  >
                    <span className="seat-label">{row}{seat}</span>
                    {!isOccupied(row, seat) && !selectedSeat && (
                      <span className="seat-price">{getSeatPrice(row, seat)}₽</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        
        <div className="exits">
          <div className="exit left">АВАРИЙНЫЙ ВЫХОД</div>
          <div className="exit right">АВАРИЙНЫЙ ВЫХОД</div>
        </div>
      </div>
      
      <div className="seat-legend">
        <div className="legend-item">
          <div className="legend-color available"></div>
          <span>Свободно</span>
        </div>
        <div className="legend-item">
          <div className="legend-color selected"></div>
          <span>Выбрано</span>
        </div>
        <div className="legend-item">
          <div className="legend-color occupied"></div>
          <span>Занято</span>
        </div>
        <div className="legend-item">
          <div className="legend-color window"></div>
          <span>У окна</span>
        </div>
        <div className="legend-item">
          <div className="legend-color aisle"></div>
          <span>У прохода</span>
        </div>
        <div className="legend-item">
          <div className="legend-color middle"></div>
          <span>Среднее место</span>
        </div>
      </div>
      
      {selectedSeat && (
        <div className="selected-info">
          ✅ Выбрано место: <strong>{selectedSeat}</strong>
          <span className="seat-price-info">(+{getSeatPrice(parseInt(selectedSeat[0]), selectedSeat[1])} ₽)</span>
        </div>
      )}
    </div>
  );
};

export default SeatSelector;