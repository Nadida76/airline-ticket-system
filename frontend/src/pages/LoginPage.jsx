import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import './LoginPage.css';

const demoUsers = {
  admin: {
    username: 'admin',
    password: 'admin123',
    role: 'admin',
    title: 'Администратор',
    description: 'Полный доступ к управлению системой, справочниками и пользователями.',
    icon: '🛡️',
  },
  operator: {
    username: 'operator',
    password: 'operator123',
    role: 'operator',
    title: 'Оператор',
    description: 'Обработка заказов, уведомлений и контроль рабочих операций.',
    icon: '🎛️',
  },
  passenger: {
    username: 'passenger',
    password: 'passenger123',
    role: 'passenger',
    title: 'Пассажир',
    description: 'Просмотр бронирований, билетов, оплат и уведомлений.',
    icon: '✈️',
  },
};

const LoginPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { loginWithCredentials, isAuthenticated, user, loading: authLoading } = useAuth();

  const [form, setForm] = useState({
    username: '',
    password: '',
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState(location.state?.message || '');

  const redirectPath = location.state?.from || null;

  useEffect(() => {
    if (!isAuthenticated) return;

    if (redirectPath) {
      navigate(redirectPath, { replace: true });
      return;
    }

    if (user?.role === 'admin') {
      navigate('/admin', { replace: true });
      return;
    }

    if (user?.role === 'operator') {
      navigate('/operator', { replace: true });
      return;
    }

    if (user?.role === 'passenger') {
      navigate('/passenger', { replace: true });
    }
  }, [isAuthenticated, user, navigate, redirectPath]);

  const demoList = useMemo(() => Object.values(demoUsers), []);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
    if (error) setError('');
  };

  const handleDemoFill = (role) => {
    const selected = demoUsers[role];
    if (!selected) return;

    setForm({
      username: selected.username,
      password: selected.password,
    });
    setError('');
    setMessage(`Данные для роли «${selected.title}» подставлены в форму.`);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setMessage('');

    try {
      const username = form.username.trim();
      const password = form.password;

      if (!username || !password) {
        throw new Error('Введите логин и пароль');
      }

      await loginWithCredentials(username, password);
    } catch (err) {
      setError(err.message || 'Ошибка входа');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      <section className="login-hero">
        <div className="login-hero__content">
          <span className="login-hero__badge">Airline Ticket System</span>
          <h1>Вход в систему</h1>
          <p>
            Авторизуйтесь для доступа к пассажирской, операторской или
            административной панели.
          </p>
        </div>
      </section>

      <main className="login-container">
        <div className="login-grid">
          <section className="login-card">
            <div className="block-header">
              <h2>Авторизация</h2>
              <p>Введите логин и пароль для входа в систему.</p>
            </div>

            <form onSubmit={handleSubmit} className="login-form">
              <div className="field">
                <label htmlFor="username">Логин</label>
                <input
                  id="username"
                  type="text"
                  name="username"
                  value={form.username}
                  onChange={handleChange}
                  placeholder="Введите логин"
                  autoComplete="username"
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="password">Пароль</label>
                <input
                  id="password"
                  type="password"
                  name="password"
                  value={form.password}
                  onChange={handleChange}
                  placeholder="Введите пароль"
                  autoComplete="current-password"
                  required
                />
              </div>

              {message && <div className="message message--success">{message}</div>}
              {error && <div className="message message--error">{error}</div>}

              <button type="submit" className="primary-btn" disabled={loading || authLoading}>
                {loading || authLoading ? 'Вход...' : 'Войти'}
              </button>
            </form>

            <div style={{ marginTop: '16px', display: 'grid', gap: '8px' }}>
              <div>
                Нет аккаунта? <Link to="/register">Зарегистрироваться</Link>
              </div>
              <div>
                <Link to="/forgot-password">Забыли пароль?</Link>
              </div>
            </div>
          </section>

          <aside className="login-card demo-card">
            <div className="block-header">
              <h2>Демо-доступ</h2>
              <p>На backend автоматически создаются тестовые пользователи для проверки ролей.</p>
            </div>

            <div className="demo-list">
              {demoList.map((item) => (
                <div className="demo-item" key={item.role}>
                  <div>
                    <strong>
                      <span style={{ marginRight: '8px' }}>{item.icon}</span>
                      {item.title}
                    </strong>
                    <span style={{ display: 'block', marginBottom: '6px' }}>
                      {item.username} / {item.password}
                    </span>
                    <span>{item.description}</span>
                  </div>

                  <button
                    type="button"
                    className="ghost-btn"
                    onClick={() => handleDemoFill(item.role)}
                  >
                    Использовать
                  </button>
                </div>
              ))}
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
};

export default LoginPage;