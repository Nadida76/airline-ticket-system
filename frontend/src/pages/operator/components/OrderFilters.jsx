import './OrderFilters.css';

const STATUS_OPTIONS = [
  { value: '', label: 'Все статусы' },
  { value: 'created', label: 'Создан' },
  { value: 'reserved', label: 'Ожидает оплаты' },
  { value: 'paid', label: 'Оплачен' },
  { value: 'ticketed', label: 'Билет оформлен' },
  { value: 'cancelled', label: 'Отменён' },
  { value: 'refunded', label: 'Возвращён' },
];

const QUEUE_OPTIONS = [
  { value: 'all', label: 'Все' },
  { value: 'today', label: 'Сегодня' },
  { value: 'urgent', label: 'Срочные' },
  { value: 'problem', label: 'Проблемные' },
];

const SORT_OPTIONS = [
  { value: 'created_desc', label: 'Сначала новые' },
  { value: 'created_asc', label: 'Сначала старые' },
  { value: 'deadline_asc', label: 'Ближайший дедлайн' },
  { value: 'departure_asc', label: 'Ближайший вылет' },
  { value: 'amount_desc', label: 'Сумма по убыванию' },
];

const OrderFilters = ({
  filters,
  onChange,
  onRefresh,
  onOpenCheckIn,
  loading = false,
}) => {
  const updateField = (field, value) => {
    onChange({
      ...filters,
      page: 1,
      [field]: value,
    });
  };

  return (
    <section className="order-filters-card">
      <div className="order-filters-card__head">
        <div>
          <span className="order-filters-card__badge">Queue Controls</span>
          <h3>Фильтры и управление очередью</h3>
          <p>Поиск, сортировка и быстрые действия для операторской обработки заказов.</p>
        </div>
      </div>

      <div className="order-filters-grid">
        <div className="order-filters-field order-filters-field--search">
          <label htmlFor="orders-search">Поиск</label>
          <input
            id="orders-search"
            type="text"
            value={filters.search}
            onChange={(e) => updateField('search', e.target.value)}
            placeholder="Поиск по заказу, пользователю, рейсу..."
          />
        </div>

        <div className="order-filters-field">
          <label htmlFor="orders-status">Статус</label>
          <select
            id="orders-status"
            value={filters.status}
            onChange={(e) => updateField('status', e.target.value)}
          >
            {STATUS_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        <div className="order-filters-field">
          <label htmlFor="orders-queue">Очередь</label>
          <select
            id="orders-queue"
            value={filters.queue}
            onChange={(e) => updateField('queue', e.target.value)}
          >
            {QUEUE_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        <div className="order-filters-field">
          <label htmlFor="orders-sort">Сортировка</label>
          <select
            id="orders-sort"
            value={filters.sortBy}
            onChange={(e) => updateField('sortBy', e.target.value)}
          >
            {SORT_OPTIONS.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </div>

        <label className="order-filters-checkbox">
          <input
            type="checkbox"
            checked={filters.assignedToMe}
            onChange={(e) => updateField('assignedToMe', e.target.checked)}
          />
          <span>Назначен мне</span>
        </label>
      </div>

      <div className="order-filters-actions">
        <button
          type="button"
          className="order-filters-btn order-filters-btn--primary"
          onClick={onRefresh}
          disabled={loading}
        >
          {loading ? 'Обновление...' : 'Обновить'}
        </button>

        <button
          type="button"
          className="order-filters-btn order-filters-btn--secondary"
          onClick={onOpenCheckIn}
        >
          Быстрая регистрация
        </button>
      </div>
    </section>
  );
};

export default OrderFilters;