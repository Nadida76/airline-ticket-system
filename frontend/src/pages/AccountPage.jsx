import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import './AccountPage.css';

const roleLabel = (role) => {
  switch (role) {
    case 'admin':
      return 'Администратор';
    case 'operator':
      return 'Оператор';
    default:
      return 'Пассажир';
  }
};

const AccountPage = () => {
  const navigate = useNavigate();
  const {
    user,
    updateProfile,
    changePassword,
    logout,
    logoutEverywhere,
    isAdmin,
    isOperator,
    isPassenger,
  } = useAuth();

  const [profileForm, setProfileForm] = useState({
    username: user?.username || '',
    email: user?.email || '',
    phone: user?.phone || '',
  });

  const [passwordForm, setPasswordForm] = useState({
    current_password: '',
    new_password: '',
    confirm_password: '',
  });

  const [profileMessage, setProfileMessage] = useState('');
  const [passwordMessage, setPasswordMessage] = useState('');
  const [profileError, setProfileError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [sessionError, setSessionError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [closingAllSessions, setClosingAllSessions] = useState(false);

  useEffect(() => {
    setProfileForm({
      username: user?.username || '',
      email: user?.email || '',
      phone: user?.phone || '',
    });
  }, [user]);

  const dashboardLink = useMemo(() => {
    if (isAdmin) return '/admin';
    if (isOperator) return '/operator';
    if (isPassenger) return '/passenger';
    return '/';
  }, [isAdmin, isOperator, isPassenger]);

  const handleProfileChange = (e) => {
    const { name, value } = e.target;
    setProfileForm((prev) => ({ ...prev, [name]: value }));
    if (profileError) setProfileError('');
    if (profileMessage) setProfileMessage('');
  };

  const handlePasswordChange = (e) => {
    const { name, value } = e.target;
    setPasswordForm((prev) => ({ ...prev, [name]: value }));
    if (passwordError) setPasswordError('');
    if (passwordMessage) setPasswordMessage('');
  };

  const validateProfile = () => {
    if (!profileForm.username.trim()) {
      return 'Укажите логин';
    }

    if (!profileForm.email.trim()) {
      return 'Укажите email';
    }

    return '';
  };

  const validatePassword = () => {
    if (!passwordForm.current_password) {
      return 'Введите текущий пароль';
    }

    if (!passwordForm.new_password) {
      return 'Введите новый пароль';
    }

    if (passwordForm.new_password !== passwordForm.confirm_password) {
      return 'Новый пароль и подтверждение не совпадают';
    }

    if (passwordForm.new_password.length < 8) {
      return 'Новый пароль должен содержать не менее 8 символов';
    }

    return '';
  };

  const submitProfile = async (e) => {
    e.preventDefault();
    setProfileError('');
    setProfileMessage('');
    setSessionError('');

    const validationError = validateProfile();
    if (validationError) {
      setProfileError(validationError);
      return;
    }

    setSavingProfile(true);

    try {
      await updateProfile({
        username: profileForm.username.trim(),
        email: profileForm.email.trim(),
        phone: profileForm.phone.trim() || null,
      });

      setProfileMessage('Профиль успешно обновлён');
    } catch (err) {
      setProfileError(err.message || 'Не удалось обновить профиль');
    } finally {
      setSavingProfile(false);
    }
  };

  const submitPassword = async (e) => {
    e.preventDefault();
    setPasswordError('');
    setPasswordMessage('');
    setSessionError('');

    const validationError = validatePassword();
    if (validationError) {
      setPasswordError(validationError);
      return;
    }

    setSavingPassword(true);

    try {
      const result = await changePassword({
        current_password: passwordForm.current_password,
        new_password: passwordForm.new_password,
      });

      setPasswordMessage(result?.message || 'Пароль изменён');

      setPasswordForm({
        current_password: '',
        new_password: '',
        confirm_password: '',
      });

      setTimeout(async () => {
        await logout();
        navigate('/login', {
          replace: true,
          state: { message: 'Пароль изменён. Войдите снова.' },
        });
      }, 1200);
    } catch (err) {
      setPasswordError(err.message || 'Не удалось изменить пароль');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogoutAll = async () => {
    setClosingAllSessions(true);
    setSessionError('');
    setProfileMessage('');
    setPasswordMessage('');

    try {
      await logoutEverywhere();
      navigate('/login', {
        replace: true,
        state: { message: 'Все сессии завершены. Войдите снова.' },
      });
    } catch (err) {
      setSessionError(err.message || 'Не удалось завершить все сессии');
    } finally {
      setClosingAllSessions(false);
    }
  };

  return (
    <div className="account-page">
      <section className="account-hero">
        <div className="account-hero__content">
          <span className="account-hero__badge">Account Settings</span>
          <h1>Мой аккаунт</h1>
          <p>
            Управляйте персональными данными, безопасностью и быстрыми
            переходами по своей роли.
          </p>
        </div>
      </section>

      <main className="account-container">
        <div className="account-grid account-grid--wide">
          <section className="account-card">
            <div className="block-header">
              <h2>Профиль</h2>
              <p>Данные, которые backend хранит для вашего аккаунта.</p>
            </div>

            <div className="account-summary">
              <div className="account-summary__row">
                <span>ID</span>
                <strong>{user?.id || '—'}</strong>
              </div>

              <div className="account-summary__row">
                <span>Роль</span>
                <strong>{roleLabel(user?.role)}</strong>
              </div>

              <div className="account-summary__row">
                <span>Статус</span>
                <strong>{user?.account_status || 'active'}</strong>
              </div>

              <div className="account-summary__row">
                <span>Email</span>
                <strong>{user?.email || '—'}</strong>
              </div>

              <div className="account-summary__row">
                <span>Телефон</span>
                <strong>{user?.phone || '—'}</strong>
              </div>
            </div>

            {sessionError && <div className="message message--error" style={{ marginTop: '16px' }}>{sessionError}</div>}

            <div className="account-actions">
              <Link to={dashboardLink} className="primary-btn">
                Открыть мой раздел
              </Link>

              {isPassenger && (
                <Link to="/my-bookings" className="secondary-btn">
                  Мои бронирования
                </Link>
              )}

              <Link to="/forgot-password" className="ghost-btn">
                Восстановление пароля
              </Link>

              <button
                type="button"
                className="ghost-btn"
                onClick={handleLogoutAll}
                disabled={closingAllSessions}
              >
                {closingAllSessions ? 'Завершение...' : 'Завершить все сессии'}
              </button>
            </div>
          </section>

          <section className="account-card">
            <div className="block-header">
              <h2>Редактирование профиля</h2>
              <p>Можно менять только свои контактные данные и логин.</p>
            </div>

            <form onSubmit={submitProfile} className="account-form">
              <div className="field">
                <label htmlFor="profile-username">Логин</label>
                <input
                  id="profile-username"
                  name="username"
                  value={profileForm.username}
                  onChange={handleProfileChange}
                  autoComplete="username"
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="profile-email">Email</label>
                <input
                  id="profile-email"
                  type="email"
                  name="email"
                  value={profileForm.email}
                  onChange={handleProfileChange}
                  autoComplete="email"
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="profile-phone">Телефон</label>
                <input
                  id="profile-phone"
                  name="phone"
                  value={profileForm.phone}
                  onChange={handleProfileChange}
                  autoComplete="tel"
                />
              </div>

              {profileMessage && <div className="message message--success">{profileMessage}</div>}
              {profileError && <div className="message message--error">{profileError}</div>}

              <button type="submit" className="primary-btn" disabled={savingProfile}>
                {savingProfile ? 'Сохранение...' : 'Сохранить профиль'}
              </button>
            </form>
          </section>

          <section className="account-card">
            <div className="block-header">
              <h2>Смена пароля</h2>
              <p>
                После успешной смены backend завершит текущую сессию, и нужно
                будет войти снова.
              </p>
            </div>

            <form onSubmit={submitPassword} className="account-form">
              <div className="field">
                <label htmlFor="current-password">Текущий пароль</label>
                <input
                  id="current-password"
                  type="password"
                  name="current_password"
                  value={passwordForm.current_password}
                  onChange={handlePasswordChange}
                  autoComplete="current-password"
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="new-password">Новый пароль</label>
                <input
                  id="new-password"
                  type="password"
                  name="new_password"
                  value={passwordForm.new_password}
                  onChange={handlePasswordChange}
                  autoComplete="new-password"
                  required
                />
              </div>

              <div className="field">
                <label htmlFor="confirm-password">Подтвердите новый пароль</label>
                <input
                  id="confirm-password"
                  type="password"
                  name="confirm_password"
                  value={passwordForm.confirm_password}
                  onChange={handlePasswordChange}
                  autoComplete="new-password"
                  required
                />
              </div>

              {passwordMessage && <div className="message message--success">{passwordMessage}</div>}
              {passwordError && <div className="message message--error">{passwordError}</div>}

              <button type="submit" className="primary-btn" disabled={savingPassword}>
                {savingPassword ? 'Обновление...' : 'Изменить пароль'}
              </button>
            </form>
          </section>
        </div>
      </main>
    </div>
  );
};

export default AccountPage;