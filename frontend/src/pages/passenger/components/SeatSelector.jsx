import { useMemo, useState } from 'react';
import './SeatSelector.css';

const SeatSelector = ({ onSelectSeat, selectedSeat: initialSeat }) => {
  const [selectedSeat, setSelectedSeat] = useState(initialSeat || '');

  const rows = useMemo(() => Array.from({ length: 8 }, (_, i) => i + 1), []);
  const seats = ['A', 'B', 'C', 'D', 'E', 'F'];
  const occupiedSeats = ['1C', '2A', '2B', '3D', '4F', '6A', '7E'];

  const getSeatPrice = (row) => {
    if (row <= 2) return 1500;
    if (row <= 5) return 1000;
    return 700;
  };

  const handleSeatClick = (row, seat) => {
    const seatId = `${row}${seat}`;
    if (occupiedSeats.includes(seatId)) return;
    setSelectedSeat(seatId);
    onSelectSeat?.(seatId, getSeatPrice(row));
  };

  return (
    <div className="seat-selector">
      <div className="seat-selector__header">
        <div>
          <h3>Выбор места</h3>
          <p>Выберите удобное место в салоне самолёта.</p>
        </div>
      </div>

      <div className="seat-map">
        <div className="seat-map__cockpit">Кабина пилотов</div>
        {rows.map((row) => (
          <div key={row} className="seat-row">
            <span className="row-number">{row}</span>
            {seats.map((seat, index) => {
              const seatId = `${row}${seat}`;
              const isOccupied = occupiedSeats.includes(seatId);
              const isSelected = selectedSeat === seatId;
              return (
                <button
                  key={seatId}
                  type="button"
                  className={`seat ${isOccupied ? 'occupied' : ''} ${isSelected ? 'selected' : ''} ${index === 2 ? 'aisle-gap' : ''}`}
                  disabled={isOccupied}
                  onClick={() => handleSeatClick(row, seat)}
                >
                  {seatId}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <div className="seat-legend">
        <span><i className="legend available"></i>Свободно</span>
        <span><i className="legend selected"></i>Выбрано</span>
        <span><i className="legend occupied"></i>Занято</span>
      </div>

      {selectedSeat && (
        <div className="seat-info">
          Вы выбрали место <strong>{selectedSeat}</strong>
        </div>
      )}
    </div>
  );
};

export default SeatSelector;
