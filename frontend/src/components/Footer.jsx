import './Footer.css';

const Footer = () => {
  const currentYear = new Date().getFullYear();
  
  return (
    <footer className="footer">
      <div className="footer-container">
        <p>&copy; {currentYear} Airline Ticket System. Все права защищены.</p>
        <p className="footer-note">Система продажи авиабилетов Республики Гвинея-Бисау</p>
      </div>
    </footer>
  );
};

export default Footer;