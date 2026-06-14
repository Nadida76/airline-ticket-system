import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import './RegisterPage.css';

const RegisterPage = () => {
  const navigate = useNavigate();
  const { registerWithCredentials, isAuthenticated, user, loading: authLoading } = useAuth();

  const [form, setForm] = useState({
    username: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!isAuthenticated) return;

    if (user?.role === 'admin') {
      navigate('/admin', { replace: true });
      return;
    }

    if (user?.role === 'operator') {
      navigate('/operator', { replace: true });
      return;
    }

    navigate('/passenger', { replace: true });
  }, [isAuthenticated, navigate, user]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));

    if (error) setError('');
    if (message) setMessage('');
  };

  const validateForm = () => {
    const username = form.username.trim();
    const email = form.email.trim();
    const phone = form.phone.trim();

    if (!username) {
      return 'Введите логин';
    }

    if (!email) {
      return 'Введите email';
    }

    if (!form.password) {
      return 'Введите пароль';
    }

    if (form.password !== form.confirmPassword) {
      return 'Пароли не совпадают';
    }

    if (form.password.length < 8) {
      return 'Пароль должен содержать не менее 8 символов';
    }

    if (!/[A-Z]/.test(form.password)) {
      return 'Пароль должен содержать хотя бы одну заглавную букву';
    }

    if (!/[a-z]/.test(form.password)) {
      return 'Пароль должен содержать хотя бы одну строчную букву';
    }

    if (!/\d/.test(form.password)) {
      return 'Пароль должен содержать хотя бы одну цифру';
    }

    if (phone && phone.length < 7) {
      return 'Телефон указан слишком коротко';
    }

    return '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);

    try {
      await registerWithCredentials({
        username: form.username.trim(),
        email: form.email.trim(),
        phone: form.phone.trim() || null,
        password: form.password,
      });

      setMessage('Аккаунт успешно создан. Выполняется вход...');
    } catch (err) {
      setError(err.message || 'Ошибка регистрации');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="register-page">
      <section className="register-hero">
        <div className="register-hero__content">
          <span className="register-hero__badge">Airline Ticket System</span>
          <h1>Регистрация пассажира</h1>
          <p>
            Создайте аккаунт, чтобы бронировать рейсы, оплачивать заказы и
            хранить билеты в системе.
          </p>
        </div>
      </section>

      <main className="register-container">
        <div className="register-grid">
          <section className="register-card">
            <div className="block-header">
              <h2>Новый аккаунт</h2>
              <p>После регистрации вы сразу войдёте в систему как пассажир.</p>
            </div>

            <form onSubmit={handleSubmit} className="register-form">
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
                <label htmlFor="email">Email</label>
                <input
                  id="email"
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="Введите email"
                  autoComplete="email"
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="phone">Телефон</label>
                <input
                  id="phone"
                  type="text"
                  name="phone"
                  value={form.phone}
                  onChange={handleChange}
                  placeholder="+245..."
                  autoComplete="tel"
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
                  autoComplete="new-password"
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="confirmPassword">Подтверждение пароля</label>
                <input
                  id="confirmPassword"
                  type="password"
                  name="confirmPassword"
                  value={form.confirmPassword}
                  onChange={handleChange}
                  placeholder="Повторите пароль"
                  autoComplete="new-password"
                  required
                />
              </div>

              <div className="message" style={{ background: 'rgba(255,255,255,0.55)' }}>
                Пароль должен содержать не менее 8 символов, заглавную букву,
                строчную букву и цифру.
              </div>

              {message && <div className="message message--success">{message}</div>}
              {error && <div className="message message--error">{error}</div>}

              <button
                type="submit"
                className="primary-btn"
                disabled={loading || authLoading}
              >
                {loading || authLoading ? 'Регистрация...' : 'Создать аккаунт'}
              </button>
            </form>
          </section>

          <aside className="register-card info-card">
            <div className="block-header">
              <h2>Что вы получите</h2>
              <p>Регистрация открывает полноценный пассажирский workflow.</p>
            </div>

            <ul className="register-benefits">
              <li>поиск и бронирование рейсов</li>
              <li>хранение заказов и билетов</li>
              <li>оплата из личного кабинета</li>
              <li>просмотр уведомлений и истории поездок</li>
              <li>редактирование собственного профиля</li>
            </ul>

            <div className="register-footer-link">
              Уже есть аккаунт? <Link to="/login">Войти</Link>
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
};

export default RegisterPage;