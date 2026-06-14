import { useEffect, useMemo, useState } from 'react';
import {
  createServiceClass,
  deleteServiceClass,
  fetchServiceClasses,
  updateServiceClass,
} from '../../api/client';
import './Management.css';

const DEFAULT_PAGE_SIZE = 10;

const initialCreateForm = {
  class_name: '',
  class_code: '',
  baggage_allowance_kg: 0,
  cabin_baggage_kg: 0,
  refundable: false,
  exchangeable: false,
  description: '',
};

const initialEditForm = {
  class_name: '',
  class_code: '',
  baggage_allowance_kg: 0,
  cabin_baggage_kg: 0,
  refundable: false,
  exchangeable: false,
  description: '',
};

const SERVICE_CLASS_TEMPLATES = [
  {
    key: 'economy',
    label: 'Economy',
    class_name: 'Economy',
    class_code: 'Y',
    baggage_allowance_kg: 23,
    cabin_baggage_kg: 8,
    refundable: false,
    exchangeable: true,
    description: 'Базовый экономический класс: одно место багажа, ручная кладь, обмен по правилам тарифа.',
  },
  {
    key: 'premium_economy',
    label: 'Premium Economy',
    class_name: 'Premium Economy',
    class_code: 'W',
    baggage_allowance_kg: 32,
    cabin_baggage_kg: 10,
    refundable: true,
    exchangeable: true,
    description: 'Повышенный экономический класс: увеличенная норма багажа и более гибкие условия обмена.',
  },
  {
    key: 'business',
    label: 'Business',
    class_name: 'Business',
    class_code: 'C',
    baggage_allowance_kg: 46,
    cabin_baggage_kg: 12,
    refundable: true,
    exchangeable: true,
    description: 'Бизнес-класс: расширенная норма багажа, приоритетное обслуживание и гибкие правила тарифа.',
  },
  {
    key: 'first',
    label: 'First',
    class_name: 'First',
    class_code: 'F',
    baggage_allowance_kg: 64,
    cabin_baggage_kg: 15,
    refundable: true,
    exchangeable: true,
    description: 'Первый класс: максимальный уровень обслуживания, увеличенный багаж и расширенные условия возврата.',
  },
];

const normalizeServiceClassItems = (data) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.items)) return data.items;
  if (Array.isArray(data?.results)) return data.results;
  return [];
};

const normalizeText = (value) => String(value || '').trim();

const normalizeClassCode = (value) =>
  String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);

const getComparableString = (value) => String(value || '').toLowerCase();

const getBooleanLabel = (value) => (value ? 'Да' : 'Нет');

const getBooleanBadgeClass = (value) =>
  value
    ? 'service-badge service-badge--success'
    : 'service-badge service-badge--muted';

const getPolicySummary = (item) => {
  const parts = [];

  parts.push(item.refundable ? 'возврат разрешён' : 'возврат запрещён');
  parts.push(item.exchangeable ? 'обмен разрешён' : 'обмен запрещён');

  return parts.join(', ');
};

const ServiceClassesManagement = () => {
  const [items, setItems] = useState([]);

  const [search, setSearch] = useState('');
  const [policyFilter, setPolicyFilter] = useState('all');

  const [sortBy, setSortBy] = useState('id');
  const [sortDir, setSortDir] = useState('desc');

  const [editingId, setEditingId] = useState(null);
  const [selectedItem, setSelectedItem] = useState(null);

  const [createForm, setCreateForm] = useState(initialCreateForm);
  const [editForm, setEditForm] = useState(initialEditForm);
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  const clearMessages = () => {
    setError('');
    setSuccess('');
  };

  const loadItems = async (searchValue = '') => {
    try {
      setLoading(true);
      setError('');

      const data = await fetchServiceClasses(searchValue);
      setItems(normalizeServiceClassItems(data));
    } catch (err) {
      setError(err.message || 'Не удалось загрузить классы обслуживания');
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadItems();
  }, []);

  const stats = useMemo(() => {
    const total = items.length;
    const refundable = items.filter((item) => item.refundable).length;
    const exchangeable = items.filter((item) => item.exchangeable).length;

    const baggageValues = items
      .map((item) => Number(item.baggage_allowance_kg || 0))
      .filter((value) => Number.isFinite(value));

    const avgBaggage =
      baggageValues.length > 0
        ? Math.round(
            baggageValues.reduce((sum, value) => sum + value, 0) /
              baggageValues.length
          )
        : 0;

    return {
      total,
      refundable,
      exchangeable,
      avgBaggage,
    };
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();

    return items.filter((item) => {
      const matchesSearch = q
        ? [
            item.id,
            item.class_name,
            item.class_code,
            item.baggage_allowance_kg,
            item.cabin_baggage_kg,
            item.description,
            getPolicySummary(item),
          ]
            .filter((value) => value !== null && value !== undefined)
            .join(' ')
            .toLowerCase()
            .includes(q)
        : true;

      const matchesPolicy =
        policyFilter === 'all' ||
        (policyFilter === 'refundable' && item.refundable) ||
        (policyFilter === 'non_refundable' && !item.refundable) ||
        (policyFilter === 'exchangeable' && item.exchangeable) ||
        (policyFilter === 'non_exchangeable' && !item.exchangeable);

      return matchesSearch && matchesPolicy;
    });
  }, [items, search, policyFilter]);

  const sortedItems = useMemo(() => {
    const next = [...filteredItems];

    const getSortValue = (item) => {
      switch (sortBy) {
        case 'id':
          return Number(item.id || 0);

        case 'class_name':
          return getComparableString(item.class_name);

        case 'class_code':
          return getComparableString(item.class_code);

        case 'baggage_allowance_kg':
          return Number(item.baggage_allowance_kg || 0);

        case 'cabin_baggage_kg':
          return Number(item.cabin_baggage_kg || 0);

        case 'refundable':
          return item.refundable ? 1 : 0;

        case 'exchangeable':
          return item.exchangeable ? 1 : 0;

        default:
          return Number(item.id || 0);
      }
    };

    next.sort((a, b) => {
      const aValue = getSortValue(a);
      const bValue = getSortValue(b);

      if (typeof aValue === 'number' && typeof bValue === 'number') {
        return sortDir === 'asc' ? aValue - bValue : bValue - aValue;
      }

      const result = String(aValue).localeCompare(String(bValue), 'ru', {
        numeric: true,
        sensitivity: 'base',
      });

      return sortDir === 'asc' ? result : -result;
    });

    return next;
  }, [filteredItems, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedItems.length / pageSize));

  const paginatedItems = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedItems.slice(start, start + pageSize);
  }, [sortedItems, currentPage, pageSize]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, policyFilter, sortBy, sortDir, pageSize]);

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const resetEditForm = ({ keepMessages = false } = {}) => {
    setEditingId(null);
    setSelectedItem(null);
    setEditForm(initialEditForm);

    if (!keepMessages) {
      clearMessages();
    }
  };

  const resetCreateForm = ({ keepMessages = false } = {}) => {
    setCreateForm(initialCreateForm);
    setShowCreateForm(false);

    if (!keepMessages) {
      clearMessages();
    }
  };

  const handleToggleCreateForm = () => {
    setShowCreateForm((prev) => {
      const next = !prev;

      if (!next) {
        setCreateForm(initialCreateForm);
      }

      return next;
    });

    resetEditForm({ keepMessages: true });
    clearMessages();
  };

  const handleSearchSubmit = async (e) => {
    e.preventDefault();
    setCurrentPage(1);
    await loadItems(search);
  };

  const handleSort = (field) => {
    setSortBy((prevField) => {
      if (prevField === field) {
        setSortDir((prevDir) => (prevDir === 'asc' ? 'desc' : 'asc'));
        return prevField;
      }

      setSortDir(field === 'id' ? 'desc' : 'asc');
      return field;
    });
  };

  const renderSortHeader = (field, label) => {
    const active = sortBy === field;
    const arrow = active ? (sortDir === 'asc' ? '↑' : '↓') : '↕';

    return (
      <button
        type="button"
        className={`admin-sort-button ${
          active ? 'admin-sort-button--active' : ''
        }`}
        onClick={() => handleSort(field)}
      >
        <span>{label}</span>
        <strong>{arrow}</strong>
      </button>
    );
  };

  const handleCreateChange = (e) => {
    const { name, value, type, checked } = e.target;

    setCreateForm((prev) => ({
      ...prev,
      [name]:
        type === 'checkbox'
          ? checked
          : name === 'class_code'
          ? normalizeClassCode(value)
          : ['baggage_allowance_kg', 'cabin_baggage_kg'].includes(name)
          ? value === ''
            ? ''
            : Number(value)
          : value,
    }));
  };

  const handleEditChange = (e) => {
    const { name, value, type, checked } = e.target;

    setEditForm((prev) => ({
      ...prev,
      [name]:
        type === 'checkbox'
          ? checked
          : name === 'class_code'
          ? normalizeClassCode(value)
          : ['baggage_allowance_kg', 'cabin_baggage_kg'].includes(name)
          ? value === ''
            ? ''
            : Number(value)
          : value,
    }));
  };

  const applyTemplateToCreateForm = (template) => {
    setCreateForm({
      class_name: template.class_name,
      class_code: template.class_code,
      baggage_allowance_kg: template.baggage_allowance_kg,
      cabin_baggage_kg: template.cabin_baggage_kg,
      refundable: template.refundable,
      exchangeable: template.exchangeable,
      description: template.description,
    });
  };

  const applyTemplateToEditForm = (template) => {
    setEditForm((prev) => ({
      ...prev,
      class_name: template.class_name,
      class_code: template.class_code,
      baggage_allowance_kg: template.baggage_allowance_kg,
      cabin_baggage_kg: template.cabin_baggage_kg,
      refundable: template.refundable,
      exchangeable: template.exchangeable,
      description: template.description,
    }));
  };

  const handleEdit = (item) => {
    setEditingId(item.id);
    setSelectedItem(item);

    setEditForm({
      class_name: item.class_name ?? '',
      class_code: item.class_code ?? '',
      baggage_allowance_kg: item.baggage_allowance_kg ?? 0,
      cabin_baggage_kg: item.cabin_baggage_kg ?? 0,
      refundable: Boolean(item.refundable),
      exchangeable: Boolean(item.exchangeable),
      description: item.description ?? '',
    });

    setShowCreateForm(false);
    clearMessages();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const validateForm = (form, mode = 'create') => {
    if (!normalizeText(form.class_name)) {
      return 'Укажите название класса обслуживания';
    }

    if (!normalizeText(form.class_code)) {
      return 'Укажите код класса обслуживания';
    }

    if (String(form.class_code).length > 8) {
      return 'Код класса не должен быть длиннее 8 символов';
    }

    if (Number(form.baggage_allowance_kg) < 0) {
      return 'Норма багажа не может быть отрицательной';
    }

    if (Number(form.cabin_baggage_kg) < 0) {
      return 'Норма ручной клади не может быть отрицательной';
    }

    if (Number(form.baggage_allowance_kg) > 100) {
      return 'Норма багажа выглядит слишком большой. Проверьте значение';
    }

    if (Number(form.cabin_baggage_kg) > 30) {
      return 'Норма ручной клади выглядит слишком большой. Проверьте значение';
    }

    if (mode === 'edit' && !editingId) {
      return 'Сначала выберите класс обслуживания из таблицы для редактирования';
    }

    return '';
  };

  const buildPayload = (form) => ({
    class_name: normalizeText(form.class_name),
    class_code: normalizeClassCode(form.class_code),
    baggage_allowance_kg: Number(form.baggage_allowance_kg || 0),
    cabin_baggage_kg: Number(form.cabin_baggage_kg || 0),
    refundable: Boolean(form.refundable),
    exchangeable: Boolean(form.exchangeable),
    description: normalizeText(form.description) || null,
  });

  const handleCreateSubmit = async (e) => {
    e.preventDefault();

    try {
      setCreating(true);
      clearMessages();

      const validationError = validateForm(createForm, 'create');

      if (validationError) {
        setError(validationError);
        return;
      }

      await createServiceClass(buildPayload(createForm));

      setSuccess('Класс обслуживания успешно создан');
      resetCreateForm({ keepMessages: true });
      await loadItems(search);
    } catch (err) {
      setError(err.message || 'Не удалось создать класс обслуживания');
    } finally {
      setCreating(false);
    }
  };

  const handleUpdateSubmit = async (e) => {
    e.preventDefault();

    try {
      setSaving(true);
      clearMessages();

      const validationError = validateForm(editForm, 'edit');

      if (validationError) {
        setError(validationError);
        return;
      }

      const updated = await updateServiceClass(editingId, buildPayload(editForm));

      setItems((prev) =>
        prev.map((item) =>
          Number(item.id) === Number(editingId) ? updated : item
        )
      );

      setSelectedItem(updated);
      setSuccess('Класс обслуживания успешно обновлён');
      await loadItems(search);
    } catch (err) {
      setError(err.message || 'Не удалось сохранить изменения');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    const target = items.find((item) => Number(item.id) === Number(id));
    const confirmText = target?.class_name
      ? `Удалить класс обслуживания "${target.class_name}"?`
      : 'Удалить класс обслуживания?';

    if (!window.confirm(confirmText)) return;

    try {
      setDeletingId(id);
      clearMessages();

      await deleteServiceClass(id);

      setItems((prev) =>
        prev.filter((item) => Number(item.id) !== Number(id))
      );

      if (Number(editingId) === Number(id)) {
        resetEditForm({ keepMessages: true });
      }

      setSuccess('Класс обслуживания успешно удалён');
    } catch (err) {
      setError(err.message || 'Не удалось удалить класс обслуживания');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <div>
          <span className="admin-page-badge">Service Classes</span>
          <h1>Управление классами обслуживания</h1>
          <p>
            Справочник тарифных классов: багаж, ручная кладь, возврат,
            обмен и описание условий обслуживания.
          </p>
        </div>

        <button
          type="button"
          className="admin-button-secondary"
          onClick={() => loadItems(search)}
          disabled={loading}
        >
          {loading ? 'Обновление...' : 'Обновить данные'}
        </button>
      </div>

      <section className="admin-stats-grid">
        <article className="stat-card">
          <div>
            <span>Всего классов</span>
            <strong>{stats.total}</strong>
          </div>
        </article>

        <article className="stat-card">
          <div>
            <span>Возвратные</span>
            <strong>{stats.refundable}</strong>
          </div>
        </article>

        <article className="stat-card">
          <div>
            <span>Обмен разрешён</span>
            <strong>{stats.exchangeable}</strong>
          </div>
        </article>

        <article className="stat-card">
          <div>
            <span>Средний багаж</span>
            <strong>{stats.avgBaggage} кг</strong>
          </div>
        </article>
      </section>

      <form className="admin-toolbar" onSubmit={handleSearchSubmit}>
        <div className="admin-toolbar-left">
          <input
            type="text"
            placeholder="Поиск по названию, коду, багажу, описанию"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="admin-toolbar-actions">
          <select
            className="routes-toolbar__select"
            value={policyFilter}
            onChange={(e) => setPolicyFilter(e.target.value)}
          >
            <option value="all">Все условия</option>
            <option value="refundable">Возвратные</option>
            <option value="non_refundable">Невозвратные</option>
            <option value="exchangeable">С обменом</option>
            <option value="non_exchangeable">Без обмена</option>
          </select>

          <select
            className="routes-toolbar__select"
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
          >
            <option value={10}>10 строк</option>
            <option value={20}>20 строк</option>
            <option value={50}>50 строк</option>
          </select>

          <button type="submit" className="admin-button">
            Найти
          </button>

          <button
            type="button"
            className="admin-button"
            onClick={handleToggleCreateForm}
          >
            {showCreateForm ? 'Скрыть форму' : 'Создать класс'}
          </button>

          <button
            type="button"
            className="admin-button-secondary"
            onClick={() => {
              setSearch('');
              setPolicyFilter('all');
              setCurrentPage(1);
              loadItems('');
            }}
          >
            Сбросить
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
          <div className="admin-section-header">
            <div>
              <h2>Создание класса обслуживания</h2>
              <p>
                Выберите готовый шаблон или заполните параметры вручную.
              </p>
            </div>
          </div>

          <div className="service-template-list">
            {SERVICE_CLASS_TEMPLATES.map((template) => (
              <button
                key={template.key}
                type="button"
                className="service-template-card"
                onClick={() => applyTemplateToCreateForm(template)}
              >
                <strong>{template.label}</strong>
                <span>
                  {template.baggage_allowance_kg} кг багаж ·{' '}
                  {template.cabin_baggage_kg} кг ручная кладь
                </span>
              </button>
            ))}
          </div>

          <form onSubmit={handleCreateSubmit}>
            <div className="admin-form-grid">
              <div className="admin-field">
                <label>Название</label>
                <input
                  name="class_name"
                  value={createForm.class_name}
                  onChange={handleCreateChange}
                  placeholder="Например: Economy"
                  required
                  readOnly
                />
              </div>

              <div className="admin-field">
                <label>Код</label>
                <input
                  name="class_code"
                  value={createForm.class_code}
                  onChange={handleCreateChange}
                  placeholder="Y, W, C, F"
                  required
                  readOnly
                />
              </div>

              <div className="admin-field">
                <label>Багаж, кг</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  name="baggage_allowance_kg"
                  value={createForm.baggage_allowance_kg}
                  onChange={handleCreateChange}
                  readOnly
                />
              </div>

              <div className="admin-field">
                <label>Ручная кладь, кг</label>
                <input
                  type="number"
                  min="0"
                  max="30"
                  name="cabin_baggage_kg"
                  value={createForm.cabin_baggage_kg}
                  onChange={handleCreateChange}
                  readOnly
                />
              </div>

              <div className="admin-field">
                <label>Условия тарифа</label>

                <div className="service-policy-grid">
                  <label className="service-policy-toggle">
                    <input
                      type="checkbox"
                      name="refundable"
                      checked={!!createForm.refundable}
                      onChange={handleCreateChange}
                    />
                    <span>
                      <strong>Возврат</strong>
                      <small>Пассажир может оформить возврат по правилам тарифа</small>
                    </span>
                  </label>

                  <label className="service-policy-toggle">
                    <input
                      type="checkbox"
                      name="exchangeable"
                      checked={!!createForm.exchangeable}
                      onChange={handleCreateChange}
                    />
                    <span>
                      <strong>Обмен</strong>
                      <small>Разрешено изменение билета по правилам тарифа</small>
                    </span>
                  </label>
                </div>
              </div>

              <div className="admin-field">
                <label>Описание</label>
                <textarea
                  name="description"
                  value={createForm.description}
                  onChange={handleCreateChange}
                  rows="5"
                  placeholder="Кратко опишите условия обслуживания..."
                />
              </div>
            </div>

            <div className="admin-form-actions">
              <button
                type="submit"
                className="admin-button"
                disabled={creating}
              >
                {creating ? 'Создание...' : 'Создать класс'}
              </button>

              <button
                type="button"
                className="admin-button-secondary"
                onClick={() => resetCreateForm()}
              >
                Отмена
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="admin-form-card">
        <div className="admin-section-header">
          <div>
            <h2>
              {editingId
                ? `Редактирование класса #${editingId}`
                : 'Рабочая карточка класса обслуживания'}
            </h2>
            <p>
              {editingId
                ? 'Измените параметры выбранного класса и сохраните изменения.'
                : 'Выберите класс обслуживания в таблице ниже, чтобы открыть форму редактирования.'}
            </p>
          </div>

          {selectedItem && (
            <div className="payment-summary-chip">
              <span>Код класса</span>
              <strong>{selectedItem.class_code || '—'}</strong>
            </div>
          )}
        </div>

        {selectedItem && (
          <div className="admin-form-grid" style={{ marginBottom: '20px' }}>
            <div className="admin-field">
              <label>ID</label>
              <input value={selectedItem.id ?? ''} disabled />
            </div>

            <div className="admin-field">
              <label>Текущее название</label>
              <input value={selectedItem.class_name || '—'} disabled />
            </div>

            <div className="admin-field">
              <label>Норма багажа</label>
              <input
                value={`${selectedItem.baggage_allowance_kg ?? 0} кг / ${
                  selectedItem.cabin_baggage_kg ?? 0
                } кг ручная кладь`}
                disabled
              />
            </div>

            <div className="admin-field">
              <label>Правила</label>
              <input value={getPolicySummary(selectedItem)} disabled />
            </div>
          </div>
        )}

        <form onSubmit={handleUpdateSubmit}>
          <div className="admin-form-grid">
            <div className="admin-field">
              <label>Название</label>
              <input
                name="class_name"
                value={editForm.class_name}
                onChange={handleEditChange}
                disabled={!editingId}
              />
            </div>

            <div className="admin-field">
              <label>Код</label>
              <input
                name="class_code"
                value={editForm.class_code}
                onChange={handleEditChange}
                disabled={!editingId}
              />
            </div>

            <div className="admin-field">
              <label>Багаж, кг</label>
              <input
                type="number"
                min="0"
                max="100"
                name="baggage_allowance_kg"
                value={editForm.baggage_allowance_kg}
                onChange={handleEditChange}
                disabled={!editingId}
              />
            </div>

            <div className="admin-field">
              <label>Ручная кладь, кг</label>
              <input
                type="number"
                min="0"
                max="30"
                name="cabin_baggage_kg"
                value={editForm.cabin_baggage_kg}
                onChange={handleEditChange}
                disabled={!editingId}
              />
            </div>

            <div className="admin-field">
              <label>Быстрый шаблон</label>
              <select
                disabled={!editingId}
                value=""
                onChange={(e) => {
                  const template = SERVICE_CLASS_TEMPLATES.find(
                    (item) => item.key === e.target.value
                  );

                  if (template) {
                    applyTemplateToEditForm(template);
                  }
                }}
              >
                <option value="">Применить шаблон</option>
                {SERVICE_CLASS_TEMPLATES.map((template) => (
                  <option key={template.key} value={template.key}>
                    {template.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="admin-field">
              <label>Условия тарифа</label>

              <div className="service-policy-grid">
                <label className="service-policy-toggle">
                  <input
                    type="checkbox"
                    name="refundable"
                    checked={!!editForm.refundable}
                    onChange={handleEditChange}
                    disabled={!editingId}
                  />
                  <span>
                    <strong>Возврат</strong>
                    <small>Возврат разрешён</small>
                  </span>
                </label>

                <label className="service-policy-toggle">
                  <input
                    type="checkbox"
                    name="exchangeable"
                    checked={!!editForm.exchangeable}
                    onChange={handleEditChange}
                    disabled={!editingId}
                  />
                  <span>
                    <strong>Обмен</strong>
                    <small>Обмен разрешён</small>
                  </span>
                </label>
              </div>
            </div>

            <div className="admin-field" style={{ gridColumn: 'span 2' }}>
              <label>Описание</label>
              <textarea
                name="description"
                value={editForm.description}
                onChange={handleEditChange}
                disabled={!editingId}
                rows="5"
              />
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
              onClick={() => resetEditForm()}
            >
              {editingId ? 'Сбросить редактирование' : 'Очистить выбор'}
            </button>
          </div>
        </form>
      </section>

      <section className="admin-table-card">
        <div className="admin-section-header">
          <div>
            <h2>Список классов обслуживания</h2>
            <p>
              Показано {paginatedItems.length} из {sortedItems.length}. Всего в
              системе: {items.length}.
            </p>
          </div>

          <div className="payment-sort-summary">
            Сортировка: <strong>{sortBy}</strong>{' '}
            {sortDir === 'asc' ? '↑' : '↓'}
          </div>
        </div>

        {loading ? (
          <div className="empty-state">Загрузка данных...</div>
        ) : sortedItems.length === 0 ? (
          <div className="empty-state">Нет данных для отображения</div>
        ) : (
          <>
            <div className="admin-table-wrapper">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{renderSortHeader('id', 'ID')}</th>
                    <th>{renderSortHeader('class_name', 'Название')}</th>
                    <th>{renderSortHeader('class_code', 'Код')}</th>
                    <th>{renderSortHeader('baggage_allowance_kg', 'Багаж')}</th>
                    <th>{renderSortHeader('cabin_baggage_kg', 'Ручная кладь')}</th>
                    <th>{renderSortHeader('refundable', 'Возврат')}</th>
                    <th>{renderSortHeader('exchangeable', 'Обмен')}</th>
                    <th>Действия</th>
                  </tr>
                </thead>

                <tbody>
                  {paginatedItems.map((item) => {
                    const isSelected = Number(editingId) === Number(item.id);

                    return (
                      <tr
                        key={item.id}
                        className={isSelected ? 'admin-table-row--selected' : ''}
                      >
                        <td>{item.id}</td>

                        <td>
                          <strong>{item.class_name || '—'}</strong>
                          {item.description && (
                            <div className="service-table-description">
                              {item.description}
                            </div>
                          )}
                        </td>

                        <td>
                          <span className="service-code-badge">
                            {item.class_code || '—'}
                          </span>
                        </td>

                        <td>{Number(item.baggage_allowance_kg || 0)} кг</td>
                        <td>{Number(item.cabin_baggage_kg || 0)} кг</td>

                        <td>
                          <span className={getBooleanBadgeClass(item.refundable)}>
                            {getBooleanLabel(item.refundable)}
                          </span>
                        </td>

                        <td>
                          <span className={getBooleanBadgeClass(item.exchangeable)}>
                            {getBooleanLabel(item.exchangeable)}
                          </span>
                        </td>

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
                              disabled={deletingId === item.id}
                              title="Удалить"
                            >
                              {deletingId === item.id ? '…' : '🗑️'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="admin-pagination">
              <div className="admin-pagination__info">
                Страница {currentPage} из {totalPages}
              </div>

              <div className="admin-pagination__controls">
                <button
                  type="button"
                  className="admin-pagination__btn"
                  disabled={currentPage <= 1}
                  onClick={() =>
                    setCurrentPage((prev) => Math.max(1, prev - 1))
                  }
                >
                  Назад
                </button>

                <button
                  type="button"
                  className="admin-pagination__btn"
                  disabled={currentPage >= totalPages}
                  onClick={() =>
                    setCurrentPage((prev) => Math.min(totalPages, prev + 1))
                  }
                >
                  Вперёд
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
};

export default ServiceClassesManagement;