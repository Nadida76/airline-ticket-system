import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { resetPassword } from '../api/client';
import './ResetPasswordPage.css';

const ResetPasswordPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const tokenFromQuery = useMemo(() => searchParams.get('token') || '', [searchParams]);

  const [form, setForm] = useState({
    token: tokenFromQuery,
    new_password: '',
    confirm_password: '',
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));

    if (error) setError('');
    if (success) setSuccess('');
  };

  const validateForm = () => {
    if (!form.token.trim()) {
      return 'Введите токен сброса пароля';
    }

    if (!form.new_password) {
      return 'Введите новый пароль';
    }

    if (form.new_password !== form.confirm_password) {
      return 'Новый пароль и подтверждение не совпадают';
    }

    if (form.new_password.length < 8) {
      return 'Новый пароль должен содержать не менее 8 символов';
    }

    if (!/[A-Z]/.test(form.new_password)) {
      return 'Пароль должен содержать хотя бы одну заглавную букву';
    }

    if (!/[a-z]/.test(form.new_password)) {
      return 'Пароль должен содержать хотя бы одну строчную букву';
    }

    if (!/\d/.test(form.new_password)) {
      return 'Пароль должен содержать хотя бы одну цифру';
    }

    return '';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    const validationError = validateForm();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);

    try {
      const result = await resetPassword({
        token: form.token.trim(),
        new_password: form.new_password,
      });

      setSuccess(result?.message || 'Пароль успешно сброшен. Выполняется переход ко входу...');

      setTimeout(() => {
        navigate('/login', {
          replace: true,
          state: { message: 'Пароль обновлён. Теперь войдите с новым паролем.' },
        });
      }, 1400);
    } catch (err) {
      setError(err.message || 'Не удалось сбросить пароль');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="reset-page">
      <section className="reset-hero">
        <div className="reset-hero__content">
          <span className="reset-hero__badge">Airline Ticket System</span>
          <h1>Сброс пароля</h1>
          <p>
            Введите токен сброса и задайте новый пароль для входа в систему.
          </p>
        </div>
      </section>

      <main className="reset-container">
        <div className="reset-grid">
          <section className="reset-card">
            <div className="block-header">
              <h2>Новый пароль</h2>
              <p>Токен можно вставить вручную или передать через ссылку.</p>
            </div>

            <form onSubmit={handleSubmit} className="reset-form">
              <div className="field">
                <label htmlFor="reset-token">Токен</label>
                <input
                  id="reset-token"
                  type="text"
                  name="token"
                  value={form.token}
                  onChange={handleChange}
                  placeholder="Введите токен"
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="reset-password">Новый пароль</label>
                <input
                  id="reset-password"
                  type="password"
                  name="new_password"
                  value={form.new_password}
                  onChange={handleChange}
                  placeholder="Введите новый пароль"
                  autoComplete="new-password"
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="reset-confirm-password">Подтверждение пароля</label>
                <input
                  id="reset-confirm-password"
                  type="password"
                  name="confirm_password"
                  value={form.confirm_password}
                  onChange={handleChange}
                  placeholder="Повторите новый пароль"
                  autoComplete="new-password"
                  required
                />
              </div>

              {error && <div className="message message--error">{error}</div>}
              {success && <div className="message message--success">{success}</div>}

              <button type="submit" className="primary-btn" disabled={loading}>
                {loading ? 'Сохранение...' : 'Сбросить пароль'}
              </button>
            </form>

            <div className="reset-links">
              <Link to="/login">Вернуться ко входу</Link>
              <Link to="/forgot-password">Запросить новый токен</Link>
            </div>
          </section>

          <aside className="reset-card info-card">
            <div className="block-header">
              <h2>Требования к паролю</h2>
              <p>Новый пароль должен быть достаточно сильным.</p>
            </div>

            <ul className="reset-rules">
              <li>не менее 8 символов</li>
              <li>минимум одна заглавная буква</li>
              <li>минимум одна строчная буква</li>
              <li>минимум одна цифра</li>
            </ul>

            <div className="reset-footer-note">
              После успешного сброса используйте новый пароль на странице входа.
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
};

export default ResetPasswordPage;