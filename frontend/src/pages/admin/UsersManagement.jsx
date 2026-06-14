import { useEffect, useMemo, useState } from 'react';
import {
  createUser,
  deleteUser,
  fetchUsers,
  updateUser,
} from '../../api/client';
import './Management.css';

const initialEditForm = {
  email: '',
  phone: '',
  role: 'passenger',
  account_status: 'active',
};

const initialCreateForm = {
  username: '',
  password: '',
  email: '',
  phone: '',
  role: 'passenger',
  account_status: 'active',
};

const UsersManagement = () => {
  const [items, setItems] = useState([]);
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [selectedUser, setSelectedUser] = useState(null);

  const [editForm, setEditForm] = useState(initialEditForm);
  const [createForm, setCreateForm] = useState(initialCreateForm);

  const [showCreateForm, setShowCreateForm] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const loadUsers = async (searchValue = '') => {
    try {
      setLoading(true);
      setError('');
      const data = await fetchUsers(searchValue);
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Не удалось загрузить пользователей');
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return items;
    return items.filter((item) =>
      JSON.stringify(item).toLowerCase().includes(q)
    );
  }, [items, search]);

  const resetEditForm = () => {
    setEditingId(null);
    setSelectedUser(null);
    setEditForm(initialEditForm);
  };

  const resetCreateForm = () => {
    setCreateForm(initialCreateForm);
    setShowCreateForm(false);
  };

  const clearMessages = () => {
    setError('');
    setSuccess('');
  };

  const handleSearchSubmit = async (e) => {
    e.preventDefault();
    await loadUsers(search);
  };

  const handleEditChange = (e) => {
    const { name, value } = e.target;
    setEditForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleCreateChange = (e) => {
    const { name, value } = e.target;
    setCreateForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleEdit = (item) => {
    setEditingId(item.id);
    setSelectedUser(item);
    setEditForm({
      email: item.email ?? '',
      phone: item.phone ?? '',
      role: item.role ?? 'passenger',
      account_status: item.account_status ?? 'active',
    });
    setShowCreateForm(false);
    clearMessages();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Удалить пользователя?')) return;

    try {
      clearMessages();
      await deleteUser(id);
      setItems((prev) => prev.filter((item) => item.id !== id));

      if (editingId === id) {
        resetEditForm();
      }

      setSuccess('Пользователь успешно удалён');
    } catch (err) {
      setError(err.message || 'Не удалось удалить пользователя');
    }
  };

  const handleUpdateSubmit = async (e) => {
    e.preventDefault();

    if (!editingId) {
      setError('Сначала выберите пользователя из таблицы для редактирования');
      return;
    }

    try {
      setSaving(true);
      clearMessages();

      const payload = {
        email: editForm.email,
        phone: editForm.phone || null,
        role: editForm.role,
        account_status: editForm.account_status,
      };

      const updated = await updateUser(editingId, payload);

      setItems((prev) =>
        prev.map((item) => (item.id === editingId ? updated : item))
      );

      setSelectedUser(updated);
      setSuccess('Изменения по пользователю сохранены');
      await loadUsers(search);
    } catch (err) {
      setError(err.message || 'Не удалось сохранить изменения');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateSubmit = async (e) => {
    e.preventDefault();

    try {
      setCreating(true);
      clearMessages();

      const payload = {
        username: createForm.username.trim(),
        password: createForm.password,
        email: createForm.email,
        phone: createForm.phone || null,
        role: createForm.role,
        account_status: createForm.account_status,
      };

      const created = await createUser(payload);

      setItems((prev) => [created, ...prev]);
      setSuccess('Пользователь успешно создан');
      setCreateForm(initialCreateForm);
      setShowCreateForm(false);
      await loadUsers(search);
    } catch (err) {
      setError(err.message || 'Не удалось создать пользователя');
    } finally {
      setCreating(false);
    }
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

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <div>
          <h1>Управление пользователями</h1>
          <p>
            Просмотр, создание, редактирование и удаление пользователей системы.
          </p>
        </div>
      </div>

      <form className="admin-toolbar" onSubmit={handleSearchSubmit}>
        <div className="admin-toolbar-left">
          <input
            type="text"
            placeholder="Поиск по логину, email, роли, статусу"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button type="submit" className="admin-button">
            Найти
          </button>
          <button
            type="button"
            className="admin-button"
            onClick={() => {
              setShowCreateForm((prev) => !prev);
              resetEditForm();
              clearMessages();
            }}
          >
            {showCreateForm ? 'Скрыть форму создания' : 'Создать пользователя'}
          </button>
        </div>
      </form>

      {(error || success) && (
        <div style={{ marginBottom: '16px' }}>
          {error && <div className="message message--error">{error}</div>}
          {success && <div className="message message--success">{success}</div>}
        </div>
      )}

      {showCreateForm && (
        <section className="admin-form-card">
          <h2>Создание пользователя</h2>
          <p style={{ marginTop: 0, color: '#64748b' }}>
            Заполните данные нового пользователя и сохраните запись.
          </p>

          <form onSubmit={handleCreateSubmit}>
            <div className="admin-form-grid">
              <div className="admin-field">
                <label>Логин</label>
                <input
                  name="username"
                  value={createForm.username}
                  onChange={handleCreateChange}
                  required
                />
              </div>

              <div className="admin-field">
                <label>Пароль</label>
                <input
                  type="password"
                  name="password"
                  value={createForm.password}
                  onChange={handleCreateChange}
                  required
                />
              </div>

              <div className="admin-field">
                <label>Email</label>
                <input
                  type="email"
                  name="email"
                  value={createForm.email}
                  onChange={handleCreateChange}
                  required
                />
              </div>

              <div className="admin-field">
                <label>Телефон</label>
                <input
                  name="phone"
                  value={createForm.phone}
                  onChange={handleCreateChange}
                />
              </div>

              <div className="admin-field">
                <label>Роль</label>
                <select
                  name="role"
                  value={createForm.role}
                  onChange={handleCreateChange}
                >
                  <option value="passenger">Пассажир</option>
                  <option value="operator">Оператор</option>
                  <option value="admin">Администратор</option>
                  <option value="service">Сервис</option>
                </select>
              </div>

              <div className="admin-field">
                <label>Статус учётной записи</label>
                <select
                  name="account_status"
                  value={createForm.account_status}
                  onChange={handleCreateChange}
                >
                  <option value="active">Активен</option>
                  <option value="blocked">Заблокирован</option>
                  <option value="inactive">Неактивен</option>
                </select>
              </div>
            </div>

            <div className="admin-form-actions">
              <button
                type="submit"
                className="admin-button"
                disabled={creating}
              >
                {creating ? 'Создание...' : 'Создать пользователя'}
              </button>

              <button
                type="button"
                className="admin-button-secondary"
                onClick={resetCreateForm}
              >
                Отмена
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="admin-form-card">
        <h2>
          {editingId
            ? `Редактирование пользователя #${editingId}`
            : 'Редактирование пользователя'}
        </h2>
        <p style={{ marginTop: 0, color: '#64748b' }}>
          {editingId
            ? 'Измените допустимые поля выбранного пользователя и сохраните изменения.'
            : 'Выберите пользователя в таблице ниже, чтобы открыть форму редактирования.'}
        </p>

        {selectedUser && (
          <div className="admin-form-grid" style={{ marginBottom: '20px' }}>
            <div className="admin-field">
              <label>ID пользователя</label>
              <input value={selectedUser.id ?? ''} disabled />
            </div>

            <div className="admin-field">
              <label>Логин</label>
              <input value={selectedUser.username ?? ''} disabled />
            </div>

            <div className="admin-field">
              <label>Дата регистрации</label>
              <input value={formatDateTime(selectedUser.registration_date)} disabled />
            </div>
          </div>
        )}

        <form onSubmit={handleUpdateSubmit}>
          <div className="admin-form-grid">
            <div className="admin-field">
              <label>Email</label>
              <input
                type="email"
                name="email"
                value={editForm.email}
                onChange={handleEditChange}
                disabled={!editingId}
              />
            </div>

            <div className="admin-field">
              <label>Телефон</label>
              <input
                name="phone"
                value={editForm.phone}
                onChange={handleEditChange}
                disabled={!editingId}
              />
            </div>

            <div className="admin-field">
              <label>Роль</label>
              <select
                name="role"
                value={editForm.role}
                onChange={handleEditChange}
                disabled={!editingId}
              >
                <option value="passenger">Пассажир</option>
                <option value="operator">Оператор</option>
                <option value="admin">Администратор</option>
                <option value="service">Сервис</option>
              </select>
            </div>

            <div className="admin-field">
              <label>Статус учётной записи</label>
              <select
                name="account_status"
                value={editForm.account_status}
                onChange={handleEditChange}
                disabled={!editingId}
              >
                <option value="active">Активен</option>
                <option value="blocked">Заблокирован</option>
                <option value="inactive">Неактивен</option>
              </select>
            </div>
          </div>

          <div className="admin-form-actions">
            <button
              type="submit"
              className="admin-button"
              disabled={saving || !editingId}
            >
              {saving ? 'Сохранение...' : 'Сохранить изменения'}
            </button>

            <button
              type="button"
              className="admin-button-secondary"
              onClick={resetEditForm}
            >
              {editingId ? 'Сбросить редактирование' : 'Очистить выбор'}
            </button>
          </div>
        </form>
      </section>

      <section className="admin-table-card">
        <h2>Список пользователей</h2>

        {loading ? (
          <div className="empty-state">Загрузка данных...</div>
        ) : filteredItems.length === 0 ? (
          <div className="empty-state">Нет данных для отображения</div>
        ) : (
          <div className="admin-table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Логин</th>
                  <th>Email</th>
                  <th>Телефон</th>
                  <th>Роль</th>
                  <th>Статус</th>
                  <th>Регистрация</th>
                  <th>Действия</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((item) => (
                  <tr key={item.id}>
                    <td>{item.id}</td>
                    <td>{item.username}</td>
                    <td>{item.email}</td>
                    <td>{item.phone || '—'}</td>
                    <td>
                      <span
                        className={`status-badge status-${String(
                          item.role || ''
                        ).toLowerCase()}`}
                      >
                        {item.role}
                      </span>
                    </td>
                    <td>
                      <span
                        className={`status-badge status-${String(
                          item.account_status || ''
                        ).toLowerCase()}`}
                      >
                        {item.account_status}
                      </span>
                    </td>
                    <td>{formatDateTime(item.registration_date)}</td>
                    <td>
                      <div className="admin-actions">
                        <button
                          type="button"
                          className="admin-icon-button"
                          onClick={() => handleEdit(item)}
                          title="Редактировать"
                        >
                          ✏️
                        </button>
                        <button
                          type="button"
                          className="admin-icon-button delete"
                          onClick={() => handleDelete(item.id)}
                          title="Удалить"
                        >
                          🗑️
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};

export default UsersManagement;