import { useLocation } from 'react-router-dom';
import { useRef } from 'react';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import './TicketsPdfPage.css';

const TicketsPdfPage = () => {
  const { state } = useLocation();
  const { tickets = [], order } = state || {};

  const printRef = useRef();

  const generatePDF = () => {
    const pdf = new jsPDF('p', 'mm', 'a4');

    let y = 20;

    tickets.forEach((ticket, index) => {
        if (index !== 0) {
        pdf.addPage();
        y = 20;
        }

        // HEADER
        pdf.setFillColor(30, 60, 114);
        pdf.rect(0, 0, 210, 25, 'F');

        pdf.setTextColor(255, 255, 255);
        pdf.setFontSize(16);
        pdf.text('ELECTRONIC TICKET', 10, 15);

        pdf.setFontSize(10);
        pdf.text(`Order #${order?.id}`, 150, 15);

        // RESET TEXT COLOR
        pdf.setTextColor(0, 0, 0);

        // PASSENGER
        pdf.setFontSize(12);
        pdf.text('Passenger:', 10, y);
        pdf.setFontSize(14);
        pdf.text(ticket.passenger_name || `Passenger ${index + 1}`, 10, y + 6);

        y += 20;

        // FLIGHT BLOCK (пример)
        pdf.setDrawColor(200);
        pdf.rect(10, y, 190, 40);

        pdf.setFontSize(10);
        pdf.text('FROM', 15, y + 10);
        pdf.text('TO', 120, y + 10);

        pdf.setFontSize(16);
        pdf.text(order?.departure_city || 'SVO', 15, y + 20);
        pdf.text(order?.arrival_city || 'OXB', 120, y + 20);

        pdf.setFontSize(10);
        pdf.text('DEPARTURE', 15, y + 30);
        pdf.text('ARRIVAL', 120, y + 30);

        pdf.text(
        new Date(order?.departure_datetime || '').toLocaleString(),
        15,
        y + 36
        );

        pdf.text(
        new Date(order?.arrival_datetime || '').toLocaleString(),
        120,
        y + 36
        );

        y += 50;

        // TICKET INFO
        pdf.setFontSize(10);
        pdf.text(`Ticket: ${ticket.ticket_number}`, 10, y);
        pdf.text(`Seat: ${ticket.seat_number}`, 80, y);
        pdf.text(`Status: ${ticket.ticket_status}`, 140, y);

        y += 10;

        pdf.text(
        `Issued: ${new Date(ticket.issued_at).toLocaleString()}`,
        10,
        y
        );

        y += 20;

        // QR (можно потом вставить реальный)
        pdf.setDrawColor(0);
        pdf.rect(150, y - 10, 40, 40);
        pdf.text('QR', 165, y + 10);

        // FOOTER
        pdf.setFontSize(8);
        pdf.setTextColor(120);
        pdf.text(
        'This is a computer generated ticket. Please carry valid ID.',
        10,
        285
        );
    });

    pdf.save(`tickets-${order?.id}.pdf`);
    };

  return (
    <div className="pdf-page">
      <button onClick={generatePDF} className="pdf-btn">
        Скачать PDF
      </button>

      <div ref={printRef} className="pdf-container">
        {tickets.map((ticket, index) => (
          <div key={index} className="pdf-ticket">
            <h2>✈ Электронный билет</h2>

            <div className="row">
              <span>Номер билета:</span>
              <strong>{ticket.ticket_number}</strong>
            </div>

            <div className="row">
              <span>Пассажир:</span>
              <strong>
                {ticket.passenger_name || `Passenger ${index + 1}`}
              </strong>
            </div>

            <div className="row">
              <span>Место:</span>
              <strong>{ticket.seat_number}</strong>
            </div>

            <div className="row">
              <span>Статус:</span>
              <strong>{ticket.ticket_status}</strong>
            </div>

            <div className="row">
              <span>Дата оформления:</span>
              <strong>{ticket.issued_at}</strong>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

export default TicketsPdfPage;