import { useEffect, useMemo, useState } from 'react';
import {
  assignSeatToTicket,
  bulkMarkUsedTickets,
  bulkVoidTickets,
  deleteTicket,
  exportTicketsCsv,
  exportTicketsPdf,
  fetchTickets,
  getTicketHistory,
  markTicketUsed,
  refundTicket,
  updateTicket,
  voidTicket,
} from '../../api/client';
import './Management.css';

const initialSafeEditForm = {
  booking_reference: '',
  baggage_count: 0,
};

const initialSeatForm = {
  seat_number: '',
  comment: '',
};

const initialVoidForm = {
  reason: '',
  comment: '',
};

const initialRefundForm = {
  reason: '',
  comment: '',
};

const initialUsedForm = {
  comment: '',
};

const TICKET_STATUS_META = {
  issued: {
    label: 'Оформлен',
    className: 'flight-status-badge flight-status-badge--scheduled',
  },
  used: {
    label: 'Использован',
    className: 'flight-status-badge flight-status-badge--arrived',
  },
  void: {
    label: 'Аннулирован',
    className: 'flight-status-badge flight-status-badge--cancelled',
  },
  refunded: {
    label: 'Возвращён',
    className: 'flight-status-badge flight-status-badge--delayed',
  },
};

const HISTORY_ACTION_LABELS = {
  assign_seat: 'Назначение места',
  void: 'Аннулирование',
  refund: 'Возврат',
  mark_used: 'Отметка как использованный',
  update_booking_reference: 'Обновление booking reference',
  update_baggage_count: 'Обновление багажа',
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

const normalizeSeatNumber = (value) =>
  String(value || '').trim().toUpperCase().replace(/\s+/g, '');

const normalizeBookingReference = (value) =>
  String(value || '').trim().toUpperCase().replace(/\s+/g, '');

const buildPassengerLabel = (ticket) =>
  ticket.passenger_name || `Пассажир #${ticket.passenger_id}`;

const buildOrderLabel = (ticket) =>
  ticket.order_number || `#${ticket.order_id}`;

const buildFlightLabel = (ticket) => {
  const flightNumber = ticket.flight_number || `#${ticket.flight_id}`;
  const route =
    ticket.departure_city && ticket.arrival_city
      ? `${ticket.departure_city} → ${ticket.arrival_city}`
      : null;

  return route ? `${flightNumber} • ${route}` : flightNumber;
};

const buildAirportLabel = (ticket) => {
  const dep = ticket.departure_airport_code || ticket.departure_city || '—';
  const arr = ticket.arrival_airport_code || ticket.arrival_city || '—';
  return `${dep} → ${arr}`;
};

const getStatusMeta = (status) =>
  TICKET_STATUS_META[String(status || '').toLowerCase()] || {
    label: status || '—',
    className: 'flight-status-badge',
  };

const getHistoryActionLabel = (actionType) =>
  HISTORY_ACTION_LABELS[actionType] || actionType || 'Событие';

const validateSafeEditForm = (formData) => {
  const baggageCount = Number(formData.baggage_count);

  if (!Number.isFinite(baggageCount) || baggageCount < 0) {
    return 'Количество багажа не может быть отрицательным';
  }

  if (String(formData.booking_reference || '').length > 40) {
    return 'Booking reference слишком длинный';
  }

  return '';
};

const validateSeatForm = (formData) => {
  const seat = normalizeSeatNumber(formData.seat_number);
  if (!seat) return 'Укажите место';
  if (seat.length > 10) return 'Номер места слишком длинный';
  return '';
};

const downloadBlob = (blob, fileName) => {
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
};

const TicketsManagement = () => {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [pages, setPages] = useState(1);

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('issued_at');
  const [sortDir, setSortDir] = useState('desc');

  const [selectedTicketId, setSelectedTicketId] = useState(null);
  const [selectedTicketIds, setSelectedTicketIds] = useState([]);

  const [safeEditForm, setSafeEditForm] = useState(initialSafeEditForm);
  const [seatForm, setSeatForm] = useState(initialSeatForm);
  const [voidForm, setVoidForm] = useState(initialVoidForm);
  const [refundForm, setRefundForm] = useState(initialRefundForm);
  const [usedForm, setUsedForm] = useState(initialUsedForm);

  const [bulkVoidReason, setBulkVoidReason] = useState('');
  const [bulkComment, setBulkComment] = useState('');

  const [historyItems, setHistoryItems] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [bulkResults, setBulkResults] = useState(null);

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [safeSaving, setSafeSaving] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const clearMessages = () => {
    setError('');
    setSuccess('');
  };

  const loadTickets = async (overrides = {}) => {
    try {
      setLoading(true);
      setError('');

      const targetPage = overrides.page ?? page;
      const targetPageSize = overrides.pageSize ?? pageSize;
      const targetSearch = overrides.search ?? search;
      const targetStatus = overrides.statusFilter ?? statusFilter;
      const targetSortBy = overrides.sortBy ?? sortBy;
      const targetSortDir = overrides.sortDir ?? sortDir;

      const data = await fetchTickets({
        search: targetSearch || undefined,
        status: targetStatus !== 'all' ? targetStatus : undefined,
        page: targetPage,
        page_size: targetPageSize,
        sort_by: targetSortBy,
        sort_dir: targetSortDir,
      });

      const nextItems = Array.isArray(data?.items) ? data.items : [];

      setItems(nextItems);
      setTotal(Number(data?.total || 0));
      setPage(Number(data?.page || targetPage));
      setPageSize(Number(data?.page_size || targetPageSize));
      setPages(Number(data?.pages || 1));

      if (nextItems.length > 0) {
        const exists = nextItems.some((item) => Number(item.id) === Number(selectedTicketId));
        if (!exists) {
          setSelectedTicketId(nextItems[0].id);
        }
      } else {
        setSelectedTicketId(null);
      }
    } catch (err) {
      setError(err.message || 'Не удалось загрузить билеты');
      setItems([]);
      setTotal(0);
      setPages(1);
      setSelectedTicketId(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTickets({ page: 1 });
  }, []);

  const preparedItems = useMemo(() => {
    return items.map((item) => {
      const statusMeta = getStatusMeta(item.ticket_status);

      return {
        ...item,
        statusLabel: statusMeta.label,
        statusClassName: statusMeta.className,
        passengerLabel: buildPassengerLabel(item),
        orderLabel: buildOrderLabel(item),
        flightLabel: buildFlightLabel(item),
        airportLabel: buildAirportLabel(item),
        classLabel: item.class_name || '—',
        airlineLabel: item.airline_name || '—',
      };
    });
  }, [items]);

  const selectedTicket = useMemo(() => {
    return preparedItems.find((item) => Number(item.id) === Number(selectedTicketId)) || null;
  }, [preparedItems, selectedTicketId]);

  const visibleTicketIds = useMemo(
    () => preparedItems.map((item) => item.id),
    [preparedItems]
  );

  const allVisibleSelected =
    visibleTicketIds.length > 0 &&
    visibleTicketIds.every((id) => selectedTicketIds.includes(id));

  const selectedCount = selectedTicketIds.length;

  const syncFormsFromTicket = (ticket) => {
    setSafeEditForm({
      booking_reference: ticket?.booking_reference ?? '',
      baggage_count: ticket?.baggage_count ?? 0,
    });

    setSeatForm({
      seat_number: ticket?.seat_number ?? '',
      comment: '',
    });

    setVoidForm(initialVoidForm);
    setRefundForm(initialRefundForm);
    setUsedForm(initialUsedForm);
  };

  useEffect(() => {
    if (selectedTicket) {
      syncFormsFromTicket(selectedTicket);
    } else {
      setSafeEditForm(initialSafeEditForm);
      setSeatForm(initialSeatForm);
      setVoidForm(initialVoidForm);
      setRefundForm(initialRefundForm);
      setUsedForm(initialUsedForm);
      setHistoryItems([]);
    }
  }, [selectedTicketId, selectedTicket]);

  const loadHistory = async (ticketId) => {
    if (!ticketId) {
      setHistoryItems([]);
      return;
    }

    try {
      setHistoryLoading(true);
      const data = await getTicketHistory(ticketId, { page: 1, page_size: 20 });
      setHistoryItems(Array.isArray(data?.items) ? data.items : []);
    } catch (err) {
      setHistoryItems([]);
      setError(err.message || 'Не удалось загрузить историю билета');
    } finally {
      setHistoryLoading(false);
    }
  };

  useEffect(() => {
    if (selectedTicketId) {
      loadHistory(selectedTicketId);
    } else {
      setHistoryItems([]);
    }
  }, [selectedTicketId]);

  const refreshAfterAction = async (message) => {
    await loadTickets();
    if (selectedTicketId) {
      await loadHistory(selectedTicketId);
    }
    setSuccess(message);
  };

  const toggleTicketSelection = (ticketId) => {
    setSelectedTicketIds((prev) =>
      prev.includes(ticketId)
        ? prev.filter((id) => id !== ticketId)
        : [...prev, ticketId]
    );
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedTicketIds((prev) =>
        prev.filter((id) => !visibleTicketIds.includes(id))
      );
    } else {
      setSelectedTicketIds((prev) => [...new Set([...prev, ...visibleTicketIds])]);
    }
  };

  const clearBulkSelection = () => {
    setSelectedTicketIds([]);
  };

  const handleToolbarSearchSubmit = async (e) => {
    e.preventDefault();
    setSearch(searchInput.trim());
    await loadTickets({
      page: 1,
      search: searchInput.trim(),
      statusFilter,
      sortBy,
      sortDir,
      pageSize,
    });
  };

  const handleSafeFieldChange = (e) => {
    const { name, value } = e.target;
    setSafeEditForm((prev) => ({
      ...prev,
      [name]:
        name === 'baggage_count'
          ? value === ''
            ? ''
            : Number(value)
          : value,
    }));
  };

  const handleSeatFieldChange = (e) => {
    const { name, value } = e.target;
    setSeatForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleVoidFieldChange = (e) => {
    const { name, value } = e.target;
    setVoidForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleRefundFieldChange = (e) => {
    const { name, value } = e.target;
    setRefundForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleUsedFieldChange = (e) => {
    const { name, value } = e.target;
    setUsedForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSaveSafeFields = async (e) => {
    e.preventDefault();

    if (!selectedTicketId) {
      setError('Сначала выберите билет');
      return;
    }

    const validationError = validateSafeEditForm(safeEditForm);
    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      setSafeSaving(true);
      clearMessages();

      await updateTicket(selectedTicketId, {
        booking_reference:
          normalizeBookingReference(safeEditForm.booking_reference) || null,
        baggage_count:
          safeEditForm.baggage_count === '' ? 0 : Number(safeEditForm.baggage_count),
      });

      await refreshAfterAction('Безопасные поля билета обновлены');
    } catch (err) {
      setError(err.message || 'Не удалось сохранить изменения');
    } finally {
      setSafeSaving(false);
    }
  };

  const handleAssignSeat = async () => {
    if (!selectedTicketId) {
      setError('Сначала выберите билет');
      return;
    }

    const validationError = validateSeatForm(seatForm);
    if (validationError) {
      setError(validationError);
      return;
    }

    try {
      setActionLoading(true);
      clearMessages();

      await assignSeatToTicket(selectedTicketId, {
        seat_number: normalizeSeatNumber(seatForm.seat_number),
        comment: seatForm.comment || null,
      });

      await refreshAfterAction('Место назначено');
    } catch (err) {
      setError(err.message || 'Не удалось назначить место');
    } finally {
      setActionLoading(false);
    }
  };

  const handleVoidTicket = async () => {
    if (!selectedTicketId) {
      setError('Сначала выберите билет');
      return;
    }

    if (!String(voidForm.reason || '').trim()) {
      setError('Укажите причину аннулирования');
      return;
    }

    const ok = window.confirm('Аннулировать билет?');
    if (!ok) return;

    try {
      setActionLoading(true);
      clearMessages();

      await voidTicket(selectedTicketId, {
        reason: voidForm.reason.trim(),
        comment: voidForm.comment.trim() || null,
      });

      await refreshAfterAction('Билет аннулирован');
    } catch (err) {
      setError(err.message || 'Не удалось аннулировать билет');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRefundTicket = async () => {
    if (!selectedTicketId) {
      setError('Сначала выберите билет');
      return;
    }

    if (!String(refundForm.reason || '').trim()) {
      setError('Укажите причину возврата');
      return;
    }

    const ok = window.confirm('Оформить возврат билета?');
    if (!ok) return;

    try {
      setActionLoading(true);
      clearMessages();

      await refundTicket(selectedTicketId, {
        reason: refundForm.reason.trim(),
        comment: refundForm.comment.trim() || null,
      });

      await refreshAfterAction('Возврат билета оформлен');
    } catch (err) {
      setError(err.message || 'Не удалось оформить возврат');
    } finally {
      setActionLoading(false);
    }
  };

  const handleMarkUsed = async () => {
    if (!selectedTicketId) {
      setError('Сначала выберите билет');
      return;
    }

    const ok = window.confirm('Отметить билет как использованный?');
    if (!ok) return;

    try {
      setActionLoading(true);
      clearMessages();

      await markTicketUsed(selectedTicketId, {
        comment: usedForm.comment.trim() || null,
      });

      await refreshAfterAction('Билет отмечен как использованный');
    } catch (err) {
      setError(err.message || 'Не удалось отметить билет как использованный');
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteTicket = async () => {
    if (!selectedTicket) {
      setError('Сначала выберите билет');
      return;
    }

    const ok = window.confirm('Удалить билет из системы?');
    if (!ok) return;

    try {
      setActionLoading(true);
      clearMessages();

      await deleteTicket(selectedTicket.id);
      await loadTickets();
      setSuccess('Билет удалён');
    } catch (err) {
      setError(err.message || 'Не удалось удалить билет');
    } finally {
      setActionLoading(false);
    }
  };

  const handleBulkMarkUsed = async () => {
    if (!selectedTicketIds.length) return;

    const ok = window.confirm('Отметить выбранные билеты как used?');
    if (!ok) return;

    try {
      setActionLoading(true);
      clearMessages();
      setBulkResults(null);

      const result = await bulkMarkUsedTickets({
        ticket_ids: selectedTicketIds,
        comment: bulkComment.trim() || null,
      });

      setBulkResults(result);
      await loadTickets();
      setSuccess(
        `Готово: ${result.success_count} успешно, ${result.failed_count} с ошибкой`
      );
      clearBulkSelection();
    } catch (err) {
      setError(err.message || 'Не удалось выполнить bulk mark used');
    } finally {
      setActionLoading(false);
    }
  };

  const handleBulkVoid = async () => {
    if (!selectedTicketIds.length) return;

    if (!String(bulkVoidReason || '').trim()) {
      setError('Укажите причину bulk void');
      return;
    }

    const ok = window.confirm('Аннулировать выбранные билеты?');
    if (!ok) return;

    try {
      setActionLoading(true);
      clearMessages();
      setBulkResults(null);

      const result = await bulkVoidTickets({
        ticket_ids: selectedTicketIds,
        reason: bulkVoidReason.trim(),
        comment: bulkComment.trim() || null,
      });

      setBulkResults(result);
      await loadTickets();
      setSuccess(
        `Готово: ${result.success_count} успешно, ${result.failed_count} с ошибкой`
      );
      clearBulkSelection();
    } catch (err) {
      setError(err.message || 'Не удалось выполнить bulk void');
    } finally {
      setActionLoading(false);
    }
  };

  const handleExportCsv = async () => {
    if (!selectedTicketIds.length) return;

    try {
      setActionLoading(true);
      clearMessages();

      const blob = await exportTicketsCsv({ ticket_ids: selectedTicketIds });
      downloadBlob(blob, 'tickets_export.csv');
      setSuccess('CSV экспорт подготовлен');
    } catch (err) {
      setError(err.message || 'Не удалось экспортировать CSV');
    } finally {
      setActionLoading(false);
    }
  };

  const handleExportPdf = async () => {
    if (!selectedTicketIds.length) return;

    try {
      setActionLoading(true);
      clearMessages();

      const blob = await exportTicketsPdf({ ticket_ids: selectedTicketIds });
      downloadBlob(blob, 'tickets_export.pdf');
      setSuccess('PDF экспорт подготовлен');
    } catch (err) {
      setError(err.message || 'Не удалось экспортировать PDF');
    } finally {
      setActionLoading(false);
    }
  };

  const canAssignSeat =
    selectedTicket && String(selectedTicket.ticket_status || '').toLowerCase() === 'issued';

  const canVoid =
    selectedTicket &&
    !['used', 'void', 'refunded'].includes(
      String(selectedTicket.ticket_status || '').toLowerCase()
    );

  const canRefund =
    selectedTicket &&
    !['used', 'void', 'refunded'].includes(
      String(selectedTicket.ticket_status || '').toLowerCase()
    );

  const canMarkUsed =
    selectedTicket &&
    String(selectedTicket.ticket_status || '').toLowerCase() === 'issued';

  return (
    <div className="admin-page">
      <div className="admin-page-header">
        <div>
          <span className="admin-page-badge">Ticket Control</span>
          <h1>Управление билетами</h1>
          <p>
            Рабочая версия с bulk-операциями, экспортом, отдельными бизнес-действиями
            и историей изменений по билету.
          </p>
        </div>
      </div>

      <section
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
          gap: '16px',
        }}
      >
        <article className="stat-card">
          <div>
            <span>Всего билетов</span>
            <strong>{total}</strong>
          </div>
        </article>

        <article className="stat-card">
          <div>
            <span>Текущая страница</span>
            <strong>{page}</strong>
          </div>
        </article>

        <article className="stat-card">
          <div>
            <span>Размер страницы</span>
            <strong>{pageSize}</strong>
          </div>
        </article>

        <article className="stat-card">
          <div>
            <span>Выбрано</span>
            <strong>{selectedCount}</strong>
          </div>
        </article>
      </section>

      <form className="admin-toolbar" onSubmit={handleToolbarSearchSubmit}>
        <div className="admin-toolbar-left">
          <input
            type="text"
            placeholder="Поиск по билету, заказу, пассажиру, рейсу, маршруту"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>

        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <select
            className="routes-toolbar__select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="all">Все статусы</option>
            <option value="issued">Оформлен</option>
            <option value="used">Использован</option>
            <option value="void">Аннулирован</option>
            <option value="refunded">Возвращён</option>
          </select>

          <select
            className="routes-toolbar__select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
          >
            <option value="issued_at">По дате оформления</option>
            <option value="departure_datetime">По вылету</option>
            <option value="ticket_status">По статусу</option>
            <option value="ticket_number">По номеру билета</option>
            <option value="passenger_name">По пассажиру</option>
            <option value="order_number">По заказу</option>
          </select>

          <select
            className="routes-toolbar__select"
            value={sortDir}
            onChange={(e) => setSortDir(e.target.value)}
          >
            <option value="desc">Сначала последние</option>
            <option value="asc">Сначала ранние</option>
          </select>

          <select
            className="routes-toolbar__select"
            value={pageSize}
            onChange={(e) => setPageSize(Number(e.target.value))}
          >
            <option value={10}>10</option>
            <option value={20}>20</option>
            <option value={50}>50</option>
          </select>

          <button type="submit" className="admin-button">
            Найти
          </button>

          <button
            type="button"
            className="admin-button-secondary"
            onClick={() =>
              loadTickets({
                page: 1,
                pageSize,
                search: searchInput.trim(),
                statusFilter,
                sortBy,
                sortDir,
              })
            }
          >
            Обновить
          </button>
        </div>
      </form>

      {(error || success) && (
        <div>
          {error && (
            <div className="admin-notice admin-notice--error">
              <div className="admin-notice__accent" />
              <div className="admin-notice__icon">!</div>
              <div className="admin-notice__content">
                <div className="admin-notice__title">Ошибка</div>
                <div className="admin-notice__text">{error}</div>
              </div>
              <button
                type="button"
                className="admin-notice__close"
                onClick={() => setError('')}
              >
                ×
              </button>
            </div>
          )}

          {success && (
            <div className="admin-notice admin-notice--success">
              <div className="admin-notice__accent" />
              <div className="admin-notice__icon">✓</div>
              <div className="admin-notice__content">
                <div className="admin-notice__title">Готово</div>
                <div className="admin-notice__text">{success}</div>
              </div>
              <button
                type="button"
                className="admin-notice__close"
                onClick={() => setSuccess('')}
              >
                ×
              </button>
            </div>
          )}
        </div>
      )}

      <section className="admin-form-card">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: '16px',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            marginBottom: '14px',
          }}
        >
          <div>
            <h2 style={{ marginBottom: '6px' }}>Bulk actions</h2>
            <p style={{ margin: 0, color: '#64748b' }}>
              Массово разрешены только безопасные действия: bulk mark used, bulk void и экспорт.
              Массовое назначение мест не поддерживается.
            </p>
          </div>

          <div style={{ color: '#64748b', fontWeight: 700 }}>
            Выбрано: {selectedCount}
          </div>
        </div>

        <div className="admin-form-grid">
          <div className="admin-field">
            <label>Причина bulk void</label>
            <input
              value={bulkVoidReason}
              onChange={(e) => setBulkVoidReason(e.target.value)}
              placeholder="Например: Batch cancellation"
              disabled={actionLoading}
            />
          </div>

          <div className="admin-field">
            <label>Общий комментарий</label>
            <input
              value={bulkComment}
              onChange={(e) => setBulkComment(e.target.value)}
              placeholder="Комментарий для bulk-операции"
              disabled={actionLoading}
            />
          </div>
        </div>

        <div className="admin-form-actions">
          <button
            type="button"
            className="admin-button"
            onClick={handleBulkMarkUsed}
            disabled={!selectedCount || actionLoading}
          >
            Bulk mark used
          </button>

          <button
            type="button"
            className="admin-button-secondary"
            onClick={handleBulkVoid}
            disabled={!selectedCount || actionLoading}
          >
            Bulk void
          </button>

          <button
            type="button"
            className="admin-button-secondary"
            onClick={handleExportCsv}
            disabled={!selectedCount || actionLoading}
          >
            Export CSV
          </button>

          <button
            type="button"
            className="admin-button-secondary"
            onClick={handleExportPdf}
            disabled={!selectedCount || actionLoading}
          >
            Export PDF
          </button>

          <button
            type="button"
            className="admin-button-secondary"
            onClick={clearBulkSelection}
            disabled={!selectedCount || actionLoading}
          >
            Сбросить выбор
          </button>
        </div>
      </section>

      {bulkResults && (
        <section className="admin-form-card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: '12px',
              alignItems: 'center',
              marginBottom: '14px',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <h2 style={{ marginBottom: '6px' }}>Результаты bulk-операции</h2>
              <p style={{ margin: 0, color: '#64748b' }}>
                Успешно: {bulkResults.success_count}, ошибок: {bulkResults.failed_count}
              </p>
            </div>

            <button
              type="button"
              className="admin-button-secondary"
              onClick={() => setBulkResults(null)}
            >
              Закрыть
            </button>
          </div>

          <div className="admin-table-wrapper">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Ticket ID</th>
                  <th>Ticket Number</th>
                  <th>Было</th>
                  <th>Стало</th>
                  <th>Результат</th>
                  <th>Сообщение</th>
                </tr>
              </thead>
              <tbody>
                {bulkResults.results.map((row) => (
                  <tr key={`${row.ticket_id}-${row.ticket_number || 'none'}`}>
                    <td>{row.ticket_id}</td>
                    <td>{row.ticket_number || '—'}</td>
                    <td>{row.status_before || '—'}</td>
                    <td>{row.status_after || '—'}</td>
                    <td>
                      <span
                        className={
                          row.success
                            ? 'flight-status-badge flight-status-badge--arrived'
                            : 'flight-status-badge flight-status-badge--cancelled'
                        }
                      >
                        {row.success ? 'OK' : 'ERROR'}
                      </span>
                    </td>
                    <td>{row.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(480px, 1.12fr) minmax(360px, 0.88fr)',
          gap: '22px',
        }}
      >
        <section className="admin-table-card">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: '12px',
              alignItems: 'center',
              marginBottom: '16px',
              flexWrap: 'wrap',
            }}
          >
            <div>
              <h2 style={{ marginBottom: '6px' }}>Список билетов</h2>
              <p style={{ margin: 0, color: '#64748b' }}>
                Выберите билет, чтобы открыть рабочую карточку справа.
              </p>
            </div>

            <label style={{ display: 'flex', alignItems: 'center', gap: '10px', color: '#334155', fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={allVisibleSelected}
                onChange={toggleSelectAllVisible}
              />
              <span>Выбрать все на странице</span>
            </label>
          </div>

          {loading ? (
            <div className="empty-state">Загрузка данных...</div>
          ) : preparedItems.length === 0 ? (
            <div className="empty-state">Нет данных для отображения</div>
          ) : (
            <>
              <div className="admin-table-wrapper">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th />
                      <th>Билет</th>
                      <th>Пассажир</th>
                      <th>Рейс</th>
                      <th>Место</th>
                      <th>Статус</th>
                      <th>Оформлен</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preparedItems.map((item) => (
                      <tr
                        key={item.id}
                        style={{
                          background:
                            Number(selectedTicketId) === Number(item.id)
                              ? '#f8fbff'
                              : undefined,
                        }}
                      >
                        <td onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedTicketIds.includes(item.id)}
                            onChange={() => toggleTicketSelection(item.id)}
                          />
                        </td>

                        <td
                          onClick={() => setSelectedTicketId(item.id)}
                          style={{ cursor: 'pointer' }}
                        >
                          <div style={{ display: 'grid', gap: '4px' }}>
                            <strong>{item.ticket_number}</strong>
                            <span style={{ color: '#64748b', fontSize: '12px' }}>
                              {item.booking_reference || 'Без booking ref'}
                            </span>
                          </div>
                        </td>

                        <td
                          onClick={() => setSelectedTicketId(item.id)}
                          style={{ cursor: 'pointer' }}
                        >
                          <div style={{ display: 'grid', gap: '4px' }}>
                            <strong>{item.passengerLabel}</strong>
                            <span style={{ color: '#64748b', fontSize: '12px' }}>
                              Заказ: {item.orderLabel}
                            </span>
                          </div>
                        </td>

                        <td
                          onClick={() => setSelectedTicketId(item.id)}
                          style={{ cursor: 'pointer' }}
                        >
                          <div style={{ display: 'grid', gap: '4px' }}>
                            <strong>{item.flightLabel}</strong>
                            <span style={{ color: '#64748b', fontSize: '12px' }}>
                              {item.airportLabel}
                            </span>
                          </div>
                        </td>

                        <td onClick={() => setSelectedTicketId(item.id)} style={{ cursor: 'pointer' }}>
                          {item.seat_number || '—'}
                        </td>

                        <td onClick={() => setSelectedTicketId(item.id)} style={{ cursor: 'pointer' }}>
                          <span className={item.statusClassName}>{item.statusLabel}</span>
                        </td>

                        <td onClick={() => setSelectedTicketId(item.id)} style={{ cursor: 'pointer' }}>
                          {formatDateTime(item.issued_at)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="admin-pagination">
                <div className="admin-pagination__info">
                  Страница {page} из {pages}
                </div>

                <div className="admin-pagination__controls">
                  <button
                    type="button"
                    className="admin-pagination__btn"
                    disabled={page <= 1}
                    onClick={() =>
                      loadTickets({
                        page: page - 1,
                        pageSize,
                        search,
                        statusFilter,
                        sortBy,
                        sortDir,
                      })
                    }
                  >
                    Назад
                  </button>

                  <button
                    type="button"
                    className="admin-pagination__btn"
                    disabled={page >= pages}
                    onClick={() =>
                      loadTickets({
                        page: page + 1,
                        pageSize,
                        search,
                        statusFilter,
                        sortBy,
                        sortDir,
                      })
                    }
                  >
                    Вперёд
                  </button>
                </div>
              </div>
            </>
          )}
        </section>

        <section className="admin-form-card">
          <h2 style={{ marginBottom: '6px' }}>
            {selectedTicket
              ? `Рабочая карточка билета #${selectedTicket.id}`
              : 'Рабочая карточка билета'}
          </h2>
          <p style={{ marginTop: 0, color: '#64748b' }}>
            {selectedTicket
              ? 'Здесь выполняются индивидуальные бизнес-действия по выбранному билету.'
              : 'Выберите билет слева.'}
          </p>

          {!selectedTicket ? (
            <div className="empty-state">Билет не выбран</div>
          ) : (
            <>
              <div className="admin-form-grid" style={{ marginBottom: '20px' }}>
                <div className="admin-field">
                  <label>Номер билета</label>
                  <input value={selectedTicket.ticket_number || ''} disabled />
                </div>

                <div className="admin-field">
                  <label>Статус</label>
                  <div style={{ paddingTop: '10px' }}>
                    <span className={selectedTicket.statusClassName}>
                      {selectedTicket.statusLabel}
                    </span>
                  </div>
                </div>

                <div className="admin-field">
                  <label>Пассажир</label>
                  <input value={selectedTicket.passengerLabel} disabled />
                </div>

                <div className="admin-field">
                  <label>Заказ</label>
                  <input value={selectedTicket.orderLabel} disabled />
                </div>

                <div className="admin-field">
                  <label>Рейс</label>
                  <input value={selectedTicket.flightLabel} disabled />
                </div>

                <div className="admin-field">
                  <label>Маршрут</label>
                  <input value={selectedTicket.airportLabel} disabled />
                </div>

                <div className="admin-field">
                  <label>Класс</label>
                  <input value={selectedTicket.classLabel} disabled />
                </div>

                <div className="admin-field">
                  <label>Оформлен</label>
                  <input value={formatDateTime(selectedTicket.issued_at)} disabled />
                </div>
              </div>

              <form onSubmit={handleSaveSafeFields}>
                <div className="admin-form-grid">
                  <div className="admin-field">
                    <label>Booking reference</label>
                    <input
                      name="booking_reference"
                      value={safeEditForm.booking_reference}
                      onChange={handleSafeFieldChange}
                      placeholder="Например: ABC123"
                    />
                  </div>

                  <div className="admin-field">
                    <label>Количество багажа</label>
                    <input
                      type="number"
                      min="0"
                      name="baggage_count"
                      value={safeEditForm.baggage_count}
                      onChange={handleSafeFieldChange}
                    />
                  </div>
                </div>

                <div className="admin-form-actions">
                  <button
                    type="submit"
                    className="admin-button"
                    disabled={safeSaving}
                  >
                    {safeSaving ? 'Сохранение...' : 'Сохранить безопасные поля'}
                  </button>
                </div>
              </form>

              <div style={{ marginTop: '22px', display: 'grid', gap: '18px' }}>
                <div>
                  <h3 style={{ margin: '0 0 10px', color: '#0f172a' }}>
                    Назначение места
                  </h3>

                  <div className="admin-form-grid">
                    <div className="admin-field">
                      <label>Место</label>
                      <input
                        name="seat_number"
                        value={seatForm.seat_number}
                        onChange={handleSeatFieldChange}
                        placeholder="Например: 12A"
                        disabled={!canAssignSeat || actionLoading}
                      />
                    </div>

                    <div className="admin-field">
                      <label>Комментарий</label>
                      <input
                        name="comment"
                        value={seatForm.comment}
                        onChange={handleSeatFieldChange}
                        placeholder="Служебный комментарий"
                        disabled={!canAssignSeat || actionLoading}
                      />
                    </div>
                  </div>

                  <div className="admin-form-actions">
                    <button
                      type="button"
                      className="admin-button-secondary"
                      onClick={handleAssignSeat}
                      disabled={!canAssignSeat || actionLoading}
                    >
                      Assign seat
                    </button>
                  </div>
                </div>

                <div>
                  <h3 style={{ margin: '0 0 10px', color: '#0f172a' }}>
                    Индивидуальные действия
                  </h3>

                  <div className="admin-form-grid">
                    <div className="admin-field">
                      <label>Причина аннулирования</label>
                      <input
                        name="reason"
                        value={voidForm.reason}
                        onChange={handleVoidFieldChange}
                        placeholder="Например: Duplicate issuance"
                        disabled={!canVoid || actionLoading}
                      />
                    </div>

                    <div className="admin-field">
                      <label>Комментарий к аннулированию</label>
                      <input
                        name="comment"
                        value={voidForm.comment}
                        onChange={handleVoidFieldChange}
                        placeholder="Комментарий"
                        disabled={!canVoid || actionLoading}
                      />
                    </div>

                    <div className="admin-field">
                      <label>Причина возврата</label>
                      <input
                        name="reason"
                        value={refundForm.reason}
                        onChange={handleRefundFieldChange}
                        placeholder="Например: Passenger requested refund"
                        disabled={!canRefund || actionLoading}
                      />
                    </div>

                    <div className="admin-field">
                      <label>Комментарий к возврату</label>
                      <input
                        name="comment"
                        value={refundForm.comment}
                        onChange={handleRefundFieldChange}
                        placeholder="Комментарий"
                        disabled={!canRefund || actionLoading}
                      />
                    </div>

                    <div className="admin-field" style={{ gridColumn: 'span 2' }}>
                      <label>Комментарий к отметке used</label>
                      <input
                        name="comment"
                        value={usedForm.comment}
                        onChange={handleUsedFieldChange}
                        placeholder="Например: Passenger boarded"
                        disabled={!canMarkUsed || actionLoading}
                      />
                    </div>
                  </div>

                  <div className="admin-form-actions">
                    <button
                      type="button"
                      className="admin-button-secondary"
                      onClick={handleVoidTicket}
                      disabled={!canVoid || actionLoading}
                    >
                      Void
                    </button>

                    <button
                      type="button"
                      className="admin-button-secondary"
                      onClick={handleRefundTicket}
                      disabled={!canRefund || actionLoading}
                    >
                      Refund
                    </button>

                    <button
                      type="button"
                      className="admin-button-secondary"
                      onClick={handleMarkUsed}
                      disabled={!canMarkUsed || actionLoading}
                    >
                      Mark used
                    </button>

                    <button
                      type="button"
                      className="admin-button-secondary"
                      onClick={handleDeleteTicket}
                      disabled={actionLoading}
                    >
                      Delete
                    </button>
                  </div>
                </div>

                <div>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: '12px',
                      alignItems: 'center',
                      marginBottom: '10px',
                      flexWrap: 'wrap',
                    }}
                  >
                    <h3 style={{ margin: 0, color: '#0f172a' }}>История билета</h3>

                    <button
                      type="button"
                      className="admin-button-secondary"
                      onClick={() => loadHistory(selectedTicket.id)}
                      disabled={historyLoading}
                    >
                      {historyLoading ? 'Загрузка...' : 'Обновить историю'}
                    </button>
                  </div>

                  {historyLoading ? (
                    <div className="empty-state">Загрузка истории...</div>
                  ) : historyItems.length === 0 ? (
                    <div className="empty-state">История по билету пока пуста</div>
                  ) : (
                    <div style={{ display: 'grid', gap: '10px' }}>
                      {historyItems.map((item) => (
                        <div
                          key={item.id}
                          style={{
                            padding: '14px 16px',
                            borderRadius: '16px',
                            border: '1px solid #e2e8f0',
                            background: '#f8fafc',
                          }}
                        >
                          <div
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              gap: '12px',
                              alignItems: 'flex-start',
                              flexWrap: 'wrap',
                              marginBottom: '8px',
                            }}
                          >
                            <strong style={{ color: '#0f172a' }}>
                              {getHistoryActionLabel(item.action_type)}
                            </strong>
                            <span style={{ color: '#64748b', fontSize: '13px' }}>
                              {formatDateTime(item.performed_at)}
                            </span>
                          </div>

                          <div style={{ display: 'grid', gap: '4px', color: '#475569' }}>
                            {item.old_value !== null && item.old_value !== undefined && (
                              <div>
                                <strong>Было:</strong> {item.old_value || '—'}
                              </div>
                            )}

                            {item.new_value !== null && item.new_value !== undefined && (
                              <div>
                                <strong>Стало:</strong> {item.new_value || '—'}
                              </div>
                            )}

                            {item.reason && (
                              <div>
                                <strong>Причина:</strong> {item.reason}
                              </div>
                            )}

                            {item.comment && (
                              <div>
                                <strong>Комментарий:</strong> {item.comment}
                              </div>
                            )}

                            <div>
                              <strong>Кем выполнено:</strong>{' '}
                              {item.performed_by_username || item.performed_by_user_id || 'Система'}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};

export default TicketsManagement;