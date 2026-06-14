import { useState } from 'react';
import { Link } from 'react-router-dom';
import { forgotPassword } from '../api/client';
import './ForgotPasswordPage.css';

const ForgotPasswordPage = () => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [resetToken, setResetToken] = useState('');
  const [resetUrl, setResetUrl] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [copyMessage, setCopyMessage] = useState('');

  const clearResult = () => {
    setResetToken('');
    setResetUrl('');
    setExpiresAt('');
    setCopyMessage('');
  };

  const formatDateTime = (value) => {
    if (!value) return '—';
    try {
      return new Date(value).toLocaleString('ru-RU', {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
    } catch {
      return value;
    }
  };

  const copyToClipboard = async (text, label) => {
    if (!text) return;

    try {
      await navigator.clipboard.writeText(text);
      setCopyMessage(`${label} скопирован.`);
      setTimeout(() => setCopyMessage(''), 1800);
    } catch {
      setCopyMessage(`Не удалось скопировать ${label.toLowerCase()}.`);
      setTimeout(() => setCopyMessage(''), 1800);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    clearResult();

    const normalizedEmail = email.trim();

    if (!normalizedEmail) {
      setError('Введите email');
      return;
    }

    setLoading(true);

    try {
      const result = await forgotPassword({ email: normalizedEmail });

      setSuccess(
        result?.message ||
          'Если учетная запись существует, был создан токен для сброса пароля.'
      );

      setResetToken(
        result?.reset_token ||
          result?.token ||
          result?.password_reset_token ||
          ''
      );

      setResetUrl(
        result?.reset_url ||
          result?.reset_link ||
          result?.password_reset_url ||
          ''
      );

      setExpiresAt(
        result?.expires_at ||
          result?.token_expires_at ||
          ''
      );
    } catch (err) {
      setError(err.message || 'Не удалось отправить запрос на восстановление пароля');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="forgot-page">
      <section className="forgot-hero">
        <div className="forgot-hero__content">
          <span className="forgot-hero__badge">Airline Ticket System</span>
          <h1>Восстановление пароля</h1>
          <p>
            Укажите email, связанный с вашим аккаунтом. Система подготовит данные
            для сброса пароля.
          </p>
        </div>
      </section>

      <main className="forgot-container">
        <div className="forgot-grid">
          <section className="forgot-card">
            <div className="block-header">
              <h2>Запрос на восстановление</h2>
              <p>Введите email, который использовался при регистрации.</p>
            </div>

            <form onSubmit={handleSubmit} className="forgot-form">
              <div className="field">
                <label htmlFor="forgot-email">Email</label>
                <input
                  id="forgot-email"
                  type="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError('');
                    if (success) setSuccess('');
                    clearResult();
                  }}
                  placeholder="Введите email"
                  autoComplete="email"
                  required
                />
              </div>

              {error && <div className="message message--error">{error}</div>}
              {success && <div className="message message--success">{success}</div>}
              {copyMessage && <div className="message message--success">{copyMessage}</div>}

              <button type="submit" className="primary-btn" disabled={loading}>
                {loading ? 'Отправка...' : 'Отправить запрос'}
              </button>
            </form>

            {(resetToken || resetUrl) && (
              <div className="reset-result-card">
                <div className="reset-result-card__header">
                  <h3>Данные для сброса пароля</h3>
                  <p>Пользователь может сразу скопировать токен или ссылку.</p>
                </div>

                {resetToken && (
                  <div className="reset-result-block">
                    <div className="reset-result-block__top">
                      <strong>Токен сброса</strong>
                      <button
                        type="button"
                        className="ghost-btn"
                        onClick={() => copyToClipboard(resetToken, 'Токен')}
                      >
                        Копировать токен
                      </button>
                    </div>

                    <div className="reset-result-code">
                      {resetToken}
                    </div>
                  </div>
                )}

                {resetUrl && (
                  <div className="reset-result-block">
                    <div className="reset-result-block__top">
                      <strong>Ссылка на сброс</strong>
                      <button
                        type="button"
                        className="ghost-btn"
                        onClick={() => copyToClipboard(resetUrl, 'Ссылка')}
                      >
                        Копировать ссылку
                      </button>
                    </div>

                    <div className="reset-result-link">
                      <a href={resetUrl} target="_blank" rel="noreferrer">
                        {resetUrl}
                      </a>
                    </div>
                  </div>
                )}

                {expiresAt && (
                  <div className="reset-result-expiry">
                    Токен действует до: <strong>{formatDateTime(expiresAt)}</strong>
                  </div>
                )}
              </div>
            )}

            <div className="forgot-links">
              <Link to="/login">Вернуться ко входу</Link>
              <Link to="/reset-password">У меня уже есть токен</Link>
            </div>
          </section>

          <aside className="forgot-card info-card">
            <div className="block-header">
              <h2>Как это работает</h2>
              <p>Коротко о процессе восстановления пароля.</p>
            </div>

            <ul className="forgot-steps">
              <li>вы вводите email аккаунта</li>
              <li>backend создаёт запрос на сброс пароля</li>
              <li>система возвращает токен и ссылку на сброс</li>
              <li>пользователь копирует ссылку или токен и задаёт новый пароль</li>
            </ul>

            <div className="forgot-footer-note">
              Для учебного проекта показывать токен на экране допустимо. В реальной системе
              токен обычно отправляется только по email.
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
};

export default ForgotPasswordPage;