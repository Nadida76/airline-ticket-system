import { Link } from 'react-router-dom';

const NotFoundPage = () => {
  return (
    <div style={{ minHeight: '60vh', display: 'grid', placeItems: 'center', padding: '40px 20px' }}>
      <div style={{ textAlign: 'center', maxWidth: 520 }}>
        <h1 style={{ marginBottom: 12, fontSize: '42px', color: '#0f172a' }}>404</h1>
        <p style={{ marginBottom: 20, color: '#64748b', fontSize: '16px' }}>Страница не найдена или была перемещена.</p>
        <Link to="/" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', height: 46, padding: '0 18px', borderRadius: 14, background: '#0f172a', color: '#fff', textDecoration: 'none', fontWeight: 700 }}>Вернуться на главную</Link>
      </div>
    </div>
  );
};

export default NotFoundPage;
