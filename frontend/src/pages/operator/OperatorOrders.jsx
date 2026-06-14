import { useEffect, useMemo, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import {
  addOperatorOrderComment,
  assignOrderToMe,
  bulkDeleteOrders,
  bulkUpdateOrderStatus,
  checkInPassenger,
  deleteOperatorOrder,
  getOperatorOrderComments,
  getOperatorOrderDetail,
  getOperatorOrderHistory,
  getOperatorOrders,
  getOperatorNotificationsFallback,
  getTodayFlights,
  refundOperatorOrder,
  reissueOperatorOrder,
  searchPassenger,
  sendOrderToManualReview,
  unassignOperatorFromOrder,
  updateOrderStatus,
} from '../../api/operator';
import Notifications from './components/Notifications';
import OrderFilters from './components/OrderFilters';
import QuickCheckIn from './components/QuickCheckIn';
import './OperatorOrders.css';

const STATUS_LABELS = {
  created: 'Создан',
  reserved: 'Ожидает оплаты',
  paid: 'Оплачен',
  ticketed: 'Билет оформлен',
  cancelled: 'Отменён',
  refunded: 'Возвращён',
};

const STATUS_CLASS = {
  created: 'status-pill status-created',
  reserved: 'status-pill status-reserved',
  paid: 'status-pill status-paid',
  ticketed: 'status-pill status-ticketed',
  cancelled: 'status-pill status-cancelled',
  refunded: 'status-pill status-refunded',
};

const QUEUE_OPTIONS = [
  { key: 'all', label: 'Все' },
  { key: 'today', label: 'Сегодня' },
  { key: 'urgent', label: 'Срочные' },
  { key: 'problem', label: 'Проблемные' },
];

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

const formatMoney = (value, currency = 'XOF') => {
  if (value === null || value === undefined || value === '') return '—';
  return `${Number(value).toLocaleString('ru-RU')} ${currency}`;
};

const isSameDay = (value) => {
  if (!value) return false;

  const first = new Date(value);
  const second = new Date();

  return (
    first.getFullYear() === second.getFullYear() &&
    first.getMonth() === second.getMonth() &&
    first.getDate() === second.getDate()
  );
};

const normalizeOrdersResponse = (response) => {
  if (Array.isArray(response)) {
    return {
      items: response,
      page: 1,
      pageSize: response.length || 20,
      total: response.length,
      pages: 1,
    };
  }

  const items = Array.isArray(response?.items) ? response.items : [];

  return {
    items,
    page: Number(response?.page || 1),
    pageSize: Number(response?.page_size || response?.pageSize || 20),
    total: Number(response?.total || items.length),
    pages: Number(response?.pages || 1),
  };
};

const mapSortValue = (value) => {
  switch (value) {
    case 'created_asc':
      return { sortBy: 'created_at', sortDir: 'asc' };
    case 'deadline_asc':
      return { sortBy: 'payment_deadline', sortDir: 'asc' };
    case 'departure_asc':
      return { sortBy: 'departure_datetime', sortDir: 'asc' };
    case 'amount_desc':
      return { sortBy: 'amount', sortDir: 'desc' };
    default:
      return { sortBy: 'created_at', sortDir: 'desc' };
  }
};

const getPriority = (order) => {
  const now = Date.now();
  const status = String(order?.order_status || '').toLowerCase();
  const paymentDeadline = order?.payment_deadline
    ? new Date(order.payment_deadline).getTime()
    : null;
  const departureDatetime =
    order?.departure_datetime || order?.flight?.departure_datetime || null;
  const departureTs = departureDatetime
    ? new Date(departureDatetime).getTime()
    : null;

  if (status === 'paid') return 'high';

  if (
    paymentDeadline &&
    paymentDeadline < now &&
    ['created', 'reserved'].includes(status)
  ) {
    return 'urgent';
  }

  if (departureTs && departureTs > now && departureTs - now <= 1000 * 60 * 60 * 12) {
    return 'urgent';
  }

  if (isSameDay(departureDatetime)) return 'high';
  if (status === 'reserved') return 'medium';

  return 'normal';
};

const getPriorityLabel = (priority) => {
  switch (priority) {
    case 'urgent':
      return 'Срочный';
    case 'high':
      return 'Высокий';
    case 'medium':
      return 'Средний';
    default:
      return 'Нормальный';
  }
};

const getPriorityClass = (priority) => {
  switch (priority) {
    case 'urgent':
      return 'priority-pill priority-pill--urgent';
    case 'high':
      return 'priority-pill priority-pill--high';
    case 'medium':
      return 'priority-pill priority-pill--medium';
    default:
      return 'priority-pill priority-pill--normal';
  }
};

const buildFallbackTimeline = (order) => {
  const items = [];
  const createdAt = order?.order_date_created_at || order?.created_at || null;
  const status = String(order?.order_status || '').toLowerCase();
  const paymentDeadline = order?.payment_deadline || null;

  if (createdAt) {
    items.push({
      key: 'created',
      title: 'Заказ создан',
      date: createdAt,
      description: 'Заказ был зарегистрирован в системе.',
    });
  }

  if (['reserved', 'paid', 'ticketed', 'cancelled', 'refunded'].includes(status)) {
    items.push({
      key: 'reserved',
      title: 'Ожидание оплаты',
      date: paymentDeadline || createdAt,
      description: 'Заказ переведён в стадию ожидания оплаты.',
    });
  }

  if (['paid', 'ticketed', 'refunded'].includes(status)) {
    items.push({
      key: 'paid',
      title: 'Оплата подтверждена',
      date: paymentDeadline || createdAt,
      description: 'Система или оператор зафиксировали успешную оплату.',
    });
  }

  if (['ticketed', 'refunded'].includes(status)) {
    items.push({
      key: 'ticketed',
      title: 'Билет выпущен',
      date: order?.departureDatetime || order?.departure_datetime || createdAt,
      description: 'Заказ переведён в состояние выпущенного билета.',
    });
  }

  if (status === 'cancelled') {
    items.push({
      key: 'cancelled',
      title: 'Заказ отменён',
      date: paymentDeadline || createdAt,
      description:
        order?.cancel_reason_text ||
        'Отмена заказа зафиксирована оператором или системой.',
    });
  }

  if (status === 'refunded') {
    items.push({
      key: 'refunded',
      title: 'Оформлен возврат',
      date: paymentDeadline || createdAt,
      description: 'Возврат средств отмечен в рабочем процессе.',
    });
  }

  return items;
};

const buildFallbackComments = (order, userLabel = 'Вы') => {
  const comments = [];
  const status = String(order?.order_status || '').toLowerCase();

  comments.push({
    id: `base-${order.id}`,
    author: 'Система',
    created_at: order?.order_date_created_at || order?.created_at,
    text: `Заказ #${order.order_number || order.id} создан и поставлен в очередь обработки.`,
  });

  if (status === 'reserved') {
    comments.push({
      id: `reserved-${order.id}`,
      author: userLabel,
      created_at: order?.payment_deadline,
      text: 'Заказ ожидает оплату. Оператору рекомендуется контролировать дедлайн.',
    });
  }

  if (status === 'paid') {
    comments.push({
      id: `paid-${order.id}`,
      author: userLabel,
      created_at: order?.payment_deadline,
      text: 'Оплата подтверждена. Заказ готов к выпуску билета.',
    });
  }

  if (status === 'ticketed') {
    comments.push({
      id: `ticketed-${order.id}`,
      author: userLabel,
      created_at: order?.departure_datetime,
      text: 'Билет выпущен. Можно переходить к регистрации в день вылета.',
    });
  }

  if (status === 'cancelled') {
    comments.push({
      id: `cancelled-${order.id}`,
      author: userLabel,
      created_at: order?.payment_deadline,
      text:
        order?.cancel_reason_text ||
        'Заказ отменён. Требуется проверить причину отмены и связанные операции.',
    });
  }

  return comments;
};

const mapHistoryItems = (rows = []) => {
  return rows.map((item) => {
    const newStatus =
      STATUS_LABELS[item?.new_status] || item?.new_status || 'Статус изменён';
    const oldStatus = item?.old_status
      ? STATUS_LABELS[item.old_status] || item.old_status
      : null;

    return {
      key: item.id,
      title: oldStatus ? `${oldStatus} → ${newStatus}` : newStatus,
      date: item.created_at,
      description:
        [
          item?.changed_by_username ? `Изменил: ${item.changed_by_username}` : null,
          item?.change_reason || null,
        ]
          .filter(Boolean)
          .join(' • ') || 'Изменение статуса зафиксировано в системе.',
    };
  });
};

const mapCommentItems = (rows = []) => {
  return rows.map((item) => ({
    id: item.id,
    author:
      item?.operator_username ||
      (item?.operator_id ? `Оператор #${item.operator_id}` : 'Оператор'),
    created_at: item.created_at,
    text: item.comment_text || '—',
  }));
};

const getAssignedOperatorLabel = (order, currentUser) => {
  if (
    currentUser?.id &&
    order?.assigned_operator_id &&
    Number(order.assigned_operator_id) === Number(currentUser.id)
  ) {
    return 'Вы';
  }

  if (order?.assigned_operator_name) return order.assigned_operator_name;
  if (order?.assigned_operator_username) return order.assigned_operator_username;
  if (order?.assigned_operator_id) return `Оператор #${order.assigned_operator_id}`;

  return 'Не назначен';
};

const prepareOrder = (order, currentUser) => {
  const departureDatetime =
    order?.departure_datetime || order?.flight?.departure_datetime || null;
  const paymentDeadline = order?.payment_deadline || null;
  const status = String(order?.order_status || '').toLowerCase();
  const priority = getPriority(order);

  const now = Date.now();
  const deadlineTs = paymentDeadline ? new Date(paymentDeadline).getTime() : null;

  const isToday = isSameDay(departureDatetime);
  const isOverduePayment = Boolean(
    deadlineTs && deadlineTs < now && ['created', 'reserved'].includes(status)
  );
  const manualReviewRequired = Boolean(order?.manual_review_required);
  const isUrgent = priority === 'urgent' || priority === 'high';

  const flags = [];
  if (isToday) flags.push('Вылет сегодня');
  if (manualReviewRequired) flags.push('Manual review');
  if (isOverduePayment) flags.push('Просрочка оплаты');

  return {
    ...order,
    departureDatetime,
    paymentDeadline,
    priority,
    isToday,
    isUrgent,
    isOverduePayment,
    manualReviewRequired,
    flags,
    assignedOperatorLabel: getAssignedOperatorLabel(order, currentUser),
    departureCity: order?.flight?.departure_city || order?.departure_city || '—',
    arrivalCity: order?.flight?.arrival_city || order?.arrival_city || '—',
    flightNumber: order?.flight?.flight_number || order?.flight_number || '—',
    passengersCount: Array.isArray(order?.passengers)
      ? order.passengers.length
      : Number(order?.passengers_count || 0),
    amountLabel: formatMoney(order?.total_amount, order?.currency_code || 'XOF'),
    statusLabel: STATUS_LABELS[status] || order?.order_status || '—',
    statusClass: STATUS_CLASS[status] || 'status-pill',
    priorityLabel: getPriorityLabel(priority),
    priorityClass: getPriorityClass(priority),
    isAssignedToMe:
      Boolean(currentUser?.id) &&
      Boolean(order?.assigned_operator_id) &&
      Number(order.assigned_operator_id) === Number(currentUser.id),
    canReserve: status === 'created',
    canTicket: status === 'paid',
    canCancel: ['created', 'reserved'].includes(status),
    canRefund: ['paid', 'ticketed'].includes(status),
    canManualReview: !['cancelled', 'refunded'].includes(status),
    canReissue: status === 'ticketed',
    canDelete: ['cancelled', 'refunded'].includes(status),
    canCheckIn: status === 'ticketed' && isToday,
  };
};

const OperatorOrders = () => {
  const { user } = useAuth();

  const [ordersPage, setOrdersPage] = useState({
    items: [],
    page: 1,
    pageSize: 20,
    total: 0,
    pages: 1,
  });
  const [queueSource, setQueueSource] = useState([]);
  const [todayFlights, setTodayFlights] = useState([]);
  const [notifications, setNotifications] = useState({
    recent_orders: [],
    recent_notifications: [],
  });

  const [selectedOrderId, setSelectedOrderId] = useState(null);
  const [selectedOrders, setSelectedOrders] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [timelineItems, setTimelineItems] = useState([]);
  const [commentItems, setCommentItems] = useState([]);
  const [newComment, setNewComment] = useState('');
  const [showCheckIn, setShowCheckIn] = useState(false);

  const [filters, setFilters] = useState({
    search: '',
    status: '',
    assignedToMe: false,
    queue: 'all',
    sortBy: 'created_desc',
    page: 1,
    pageSize: 20,
  });

  const [loading, setLoading] = useState(true);
  const [sideLoading, setSideLoading] = useState(false);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [commentLoading, setCommentLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const currentOperatorName = useMemo(() => user?.username || 'Вы', [user]);

  const [actionPanel, setActionPanel] = useState({
    mode: '',
    reason: '',
    comment: '',
    amount: '',
  });
  const [actionPanelError, setActionPanelError] = useState('');

  const buildApiFilters = (sourceFilters, forQueueSnapshot = false) => {
    const { sortBy, sortDir } = mapSortValue(sourceFilters.sortBy);

    return {
      search: sourceFilters.search || undefined,
      status: sourceFilters.status || undefined,
      assignedToMe: sourceFilters.assignedToMe || undefined,
      queue: forQueueSnapshot ? 'all' : sourceFilters.queue || 'all',
      sortBy,
      sortDir,
      page: forQueueSnapshot ? 1 : sourceFilters.page,
      pageSize: forQueueSnapshot ? 200 : sourceFilters.pageSize,
    };
  };

  const loadOrders = async (sourceFilters = filters) => {
    try {
      setLoading(true);
      setError('');
      const response = await getOperatorOrders(buildApiFilters(sourceFilters));
      setOrdersPage(normalizeOrdersResponse(response));
    } catch (err) {
      setError(err.message || 'Не удалось загрузить заказы');
      setOrdersPage({
        items: [],
        page: 1,
        pageSize: 20,
        total: 0,
        pages: 1,
      });
    } finally {
      setLoading(false);
    }
  };

  const loadQueueSource = async (sourceFilters = filters) => {
    try {
      const response = await getOperatorOrders(buildApiFilters(sourceFilters, true));
      const normalized = normalizeOrdersResponse(response);
      setQueueSource(Array.isArray(normalized.items) ? normalized.items : []);
    } catch {
      setQueueSource([]);
    }
  };

  const loadTodayFlights = async () => {
    try {
      setSideLoading(true);
      const data = await getTodayFlights();
      setTodayFlights(Array.isArray(data) ? data : []);
    } catch {
      setTodayFlights([]);
    } finally {
      setSideLoading(false);
    }
  };

  const loadSideData = async () => {
    try {
      const data = await getOperatorNotificationsFallback();
      setNotifications({
        recent_orders: Array.isArray(data?.recent_orders) ? data.recent_orders : [],
        recent_notifications: Array.isArray(data?.recent_notifications)
          ? data.recent_notifications
          : [],
      });
    } catch {
      setNotifications({
        recent_orders: [],
        recent_notifications: [],
      });
    }
  };

  const preparedOrders = useMemo(() => {
    return (ordersPage.items || []).map((item) => prepareOrder(item, user));
  }, [ordersPage.items, user]);

  const preparedQueueSource = useMemo(() => {
    return (queueSource || []).map((item) => prepareOrder(item, user));
  }, [queueSource, user]);

  const selectedOrderItems = useMemo(() => {
    return preparedOrders.filter((order) => selectedOrders.includes(order.id));
  }, [preparedOrders, selectedOrders]);

  const bulkState = useMemo(() => {
    return {
      canReserve:
        selectedOrderItems.length > 0 &&
        selectedOrderItems.every((item) => item.canReserve),
      canTicket:
        selectedOrderItems.length > 0 &&
        selectedOrderItems.every((item) => item.canTicket),
      canCancel:
        selectedOrderItems.length > 0 &&
        selectedOrderItems.every((item) => item.canCancel),
      canDelete:
        selectedOrderItems.length > 0 &&
        selectedOrderItems.every((item) => item.canDelete),
    };
  }, [selectedOrderItems]);

  const queueCounts = useMemo(() => {
    return {
      all: preparedQueueSource.length,
      today: preparedQueueSource.filter((item) => item.isToday).length,
      urgent: preparedQueueSource.filter((item) => item.isUrgent).length,
      problem: preparedQueueSource.filter(
        (item) => item.isOverduePayment || item.manualReviewRequired
      ).length,
    };
  }, [preparedQueueSource]);

  const loadWorkspace = async (orderId) => {
    if (!orderId) {
      setSelectedOrder(null);
      setTimelineItems([]);
      setCommentItems([]);
      return;
    }

    const fallbackFromList =
      preparedOrders.find((item) => Number(item.id) === Number(orderId)) ||
      preparedQueueSource.find((item) => Number(item.id) === Number(orderId)) ||
      null;

    try {
      setWorkspaceLoading(true);
      setSelectedOrder(null);
      setTimelineItems([]);
      setCommentItems([]);

      const [detailResult, historyResult, commentsResult] = await Promise.allSettled([
        getOperatorOrderDetail(orderId),
        getOperatorOrderHistory(orderId),
        getOperatorOrderComments(orderId),
      ]);

      const detailPrepared =
        detailResult.status === 'fulfilled'
          ? prepareOrder(detailResult.value, user)
          : fallbackFromList;

      const historyPrepared =
        historyResult.status === 'fulfilled'
          ? mapHistoryItems(
              Array.isArray(historyResult.value) ? historyResult.value : []
            )
          : detailPrepared
          ? buildFallbackTimeline(detailPrepared)
          : [];

      const commentsPrepared =
        commentsResult.status === 'fulfilled'
          ? mapCommentItems(
              Array.isArray(commentsResult.value) ? commentsResult.value : []
            )
          : detailPrepared
          ? buildFallbackComments(detailPrepared, currentOperatorName)
          : [];

      setSelectedOrder(detailPrepared);
      setTimelineItems(historyPrepared);
      setCommentItems(commentsPrepared);
    } catch {
      setSelectedOrder(fallbackFromList);
      setTimelineItems(
        fallbackFromList ? buildFallbackTimeline(fallbackFromList) : []
      );
      setCommentItems(
        fallbackFromList
          ? buildFallbackComments(fallbackFromList, currentOperatorName)
          : []
      );
    } finally {
      setWorkspaceLoading(false);
    }
  };

  const refreshAll = async (withFlights = true) => {
    await Promise.all([
      loadOrders(filters),
      loadQueueSource(filters),
      withFlights ? loadTodayFlights() : Promise.resolve(),
      loadSideData(),
    ]);
  };

  useEffect(() => {
    refreshAll(true);
  }, []);

  useEffect(() => {
    loadOrders(filters);
    loadQueueSource(filters);
  }, [
    filters.search,
    filters.status,
    filters.assignedToMe,
    filters.queue,
    filters.sortBy,
    filters.page,
    filters.pageSize,
  ]);

  useEffect(() => {
    if (!preparedOrders.length) {
      setSelectedOrderId(null);
      return;
    }

    const exists = preparedOrders.some(
      (item) => Number(item.id) === Number(selectedOrderId)
    );

    if (!exists) {
      setSelectedOrderId(preparedOrders[0].id);
    }
  }, [preparedOrders, selectedOrderId]);

  useEffect(() => {
    setSelectedOrders((prev) =>
      prev.filter((id) =>
        preparedOrders.some((order) => Number(order.id) === Number(id))
      )
    );
  }, [preparedOrders]);

  useEffect(() => {
    if (selectedOrderId) {
      loadWorkspace(selectedOrderId);
    } else {
      setSelectedOrder(null);
      setTimelineItems([]);
      setCommentItems([]);
    }
  }, [selectedOrderId, preparedOrders, preparedQueueSource, currentOperatorName, user]);

  const toggleOrder = (id) => {
    setSelectedOrders((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleAll = () => {
    if (selectedOrders.length === preparedOrders.length && preparedOrders.length > 0) {
      setSelectedOrders([]);
    } else {
      setSelectedOrders(preparedOrders.map((item) => item.id));
    }
  };

  const applyStatus = async (orderId, newStatus, reason = null, comment = null) => {
    try {
      setActionLoading(true);
      setError('');
      setSuccess('');

      const confirmText =
        newStatus === 'cancelled'
          ? 'Подтвердить отмену заказа?'
          : newStatus === 'ticketed'
          ? 'Подтвердить выпуск билета по заказу?'
          : newStatus === 'reserved'
          ? 'Перевести заказ в ожидание оплаты?'
          : 'Изменить статус заказа?';

      if (!window.confirm(confirmText)) return;

      await updateOrderStatus(orderId, newStatus, reason || comment || null);
      await refreshAll(false);
      setSuccess('Статус заказа обновлён');
    } catch (err) {
      setError(err.message || 'Не удалось обновить статус заказа');
    } finally {
      setActionLoading(false);
    }
  };

  const applyBulkStatus = async (newStatus) => {
    if (!selectedOrders.length) return;

    try {
      setActionLoading(true);
      setError('');
      setSuccess('');

      const confirmText =
        newStatus === 'cancelled'
          ? 'Подтвердить отмену выбранных заказов?'
          : newStatus === 'ticketed'
          ? 'Подтвердить выпуск билетов по выбранным заказам?'
          : 'Подтвердить массовое изменение статуса?';

      if (!window.confirm(confirmText)) return;

      await bulkUpdateOrderStatus(selectedOrders, newStatus);
      setSelectedOrders([]);
      await refreshAll(false);
      setSuccess('Выбранные заказы обновлены');
    } catch (err) {
      setError(err.message || 'Не удалось обновить выбранные заказы');
    } finally {
      setActionLoading(false);
    }
  };

  const removeOrders = async (ids) => {
    if (!ids.length) return;

    try {
      setActionLoading(true);
      setError('');
      setSuccess('');

      const ok = window.confirm(
        ids.length === 1
          ? 'Удалить запись заказа из базы?'
          : 'Удалить выбранные записи заказов из базы?'
      );

      if (!ok) return;

      if (ids.length === 1) {
        await deleteOperatorOrder(ids[0]);
      } else {
        await bulkDeleteOrders(ids);
      }

      setSelectedOrders([]);
      await refreshAll(false);
      setSuccess('Записи удалены');
    } catch (err) {
      setError(err.message || 'Не удалось удалить записи');
    } finally {
      setActionLoading(false);
    }
  };

  const handleQuickCheckIn = async (passenger, flightId, seatNumber) => {
    try {
      setError('');
      setSuccess('');
      await checkInPassenger(passenger.id, Number(flightId), seatNumber);
      setSuccess(
        `Пассажир ${passenger.last_name} ${passenger.first_name} зарегистрирован`
      );
      setShowCheckIn(false);
      await refreshAll(true);
    } catch (err) {
      setError(err.message || 'Не удалось выполнить регистрацию пассажира');
    }
  };

  const handleSearchPassenger = async (query) => searchPassenger(query);

  const handleAssignToMe = async () => {
    if (!selectedOrder) return;

    try {
      setActionLoading(true);
      setError('');
      setSuccess('');
      await assignOrderToMe(selectedOrder.id);
      await refreshAll(false);
      setSuccess('Заказ назначен вам');
    } catch (err) {
      setError(err.message || 'Не удалось назначить заказ');
    } finally {
      setActionLoading(false);
    }
  };

  const handleUnassign = async () => {
    if (!selectedOrder) return;

    try {
      setActionLoading(true);
      setError('');
      setSuccess('');
      await unassignOperatorFromOrder(selectedOrder.id);
      await refreshAll(false);
      setSuccess('Назначение снято');
    } catch (err) {
      setError(err.message || 'Не удалось снять назначение');
    } finally {
      setActionLoading(false);
    }
  };

  const handleAddComment = async () => {
    if (!selectedOrder || !newComment.trim()) return;

    try {
      setCommentLoading(true);
      setError('');
      setSuccess('');
      await addOperatorOrderComment(selectedOrder.id, newComment.trim());
      setNewComment('');
      await loadWorkspace(selectedOrder.id);
      setSuccess('Комментарий добавлен');
    } catch (err) {
      setError(err.message || 'Не удалось добавить комментарий');
    } finally {
      setCommentLoading(false);
    }
  };

  const handleManualReview = async () => {
    if (!selectedOrder) return;

    const reason = window.prompt('Укажите причину ручной проверки');
    if (!reason) return;

    const comment = window.prompt('Комментарий оператора (необязательно)') || '';

    try {
      setActionLoading(true);
      setError('');
      setSuccess('');
      await sendOrderToManualReview(selectedOrder.id, reason, comment);
      await refreshAll(false);
      setSuccess('Заказ отправлен в manual review');
    } catch (err) {
      setError(err.message || 'Не удалось отправить заказ в ручную проверку');
    } finally {
      setActionLoading(false);
    }
  };

  const handleRefund = async () => {
    if (!selectedOrder) return;

    const reason = window.prompt('Укажите причину возврата');
    if (!reason) return;

    const amountRaw =
      window.prompt('Сумма возврата (оставьте пусто для полной суммы)') || '';
    const comment = window.prompt('Комментарий оператора (необязательно)') || '';

    let amount = null;
    if (amountRaw.trim()) {
      const parsed = Number(amountRaw);
      if (Number.isNaN(parsed) || parsed <= 0) {
        setError('Некорректная сумма возврата');
        return;
      }
      amount = parsed;
    }

    try {
      setActionLoading(true);
      setError('');
      setSuccess('');
      await refundOperatorOrder(selectedOrder.id, reason, amount, comment);
      await refreshAll(false);
      setSuccess('Возврат оформлен');
    } catch (err) {
      setError(err.message || 'Не удалось оформить возврат');
    } finally {
      setActionLoading(false);
    }
  };

  const handleReissue = async () => {
    if (!selectedOrder) return;

    const reason = window.prompt('Укажите причину перевыпуска');
    if (!reason) return;

    const comment = window.prompt('Комментарий оператора (необязательно)') || '';

    try {
      setActionLoading(true);
      setError('');
      setSuccess('');
      await reissueOperatorOrder(selectedOrder.id, reason, comment);
      await refreshAll(false);
      setSuccess('Запрос на reissue зарегистрирован');
    } catch (err) {
      setError(err.message || 'Не удалось зарегистрировать reissue');
    } finally {
      setActionLoading(false);
    }
  };

  const openActionPanel = (mode) => {
    setActionPanel({
      mode,
      reason: '',
      comment: '',
      amount: '',
    });
    setActionPanelError('');
  };

const closeActionPanel = () => {
  setActionPanel({
    mode: '',
    reason: '',
    comment: '',
    amount: '',
  });
  setActionPanelError('');
};

const updateActionField = (field, value) => {
  setActionPanel((prev) => ({
    ...prev,
    [field]: value,
  }));
  if (actionPanelError) {
    setActionPanelError('');
  }
};

  const submitExtendedAction = async () => {
    if (!selectedOrder || !actionPanel.mode) return;

    const reason = actionPanel.reason.trim();
    const comment = actionPanel.comment.trim();

    if (!reason) {
      setActionPanelError('Укажите причину операции.');
      return;
    }

    try {
      setActionLoading(true);
      setActionPanelError('');
      setError('');
      setSuccess('');

      if (actionPanel.mode === 'manual_review') {
        await sendOrderToManualReview(selectedOrder.id, reason, comment);
        setSuccess('Заказ отправлен в manual review');
      }

      if (actionPanel.mode === 'refund') {
        let amount = null;

        if (String(actionPanel.amount).trim()) {
          const parsed = Number(actionPanel.amount);
          if (Number.isNaN(parsed) || parsed <= 0) {
            setActionPanelError('Некорректная сумма возврата.');
            setActionLoading(false);
            return;
          }
          amount = parsed;
        }

        await refundOperatorOrder(selectedOrder.id, reason, amount, comment);
        setSuccess('Возврат оформлен');
      }

      if (actionPanel.mode === 'reissue') {
        await reissueOperatorOrder(selectedOrder.id, reason, comment);
        setSuccess('Запрос на reissue зарегистрирован');
      }

      if (actionPanel.mode === 'cancel') {
        await applyStatus(selectedOrder.id, 'cancelled', reason, comment);
        closeActionPanel();
        return;
      }

      await refreshAll(false);
      await loadWorkspace(selectedOrder.id);
      closeActionPanel();
    } catch (err) {
      setActionPanelError(err.message || 'Не удалось выполнить операцию.');
    } finally {
      setActionLoading(false);
    }
  };

  return (
    <div className="operator-orders-page">
      <section className="operator-orders-topbar operator-orders-topbar--workspace">
        <div className="operator-orders-topbar__text">
          <span className="workspace-badge">Operator Workspace</span>
          <h1>Заказы пассажиров</h1>
          <p>
            Очередь заказов для обработки, контроля оплаты, выпуска билетов,
            ручной проверки и последующих действий оператора.
          </p>
        </div>
      </section>

      <OrderFilters
        filters={filters}
        onChange={setFilters}
        onRefresh={() => refreshAll(true)}
        onOpenCheckIn={() => setShowCheckIn(true)}
        loading={loading || sideLoading}
      />

      {(error || success) && (
        <div className="operator-messages">
          {error && <div className="message message--error">{error}</div>}
          {success && <div className="message message--success">{success}</div>}
        </div>
      )}

      <section className="operator-orders-side-section">
        <Notifications
          notifications={notifications}
          onRefresh={loadSideData}
        />
      </section>

      <div className="operator-orders-workspace">
        <section className="operator-queue-panel">
          <div className="queue-panel__header">
            <div>
              <h2>Очередь заказов</h2>
              <p>Выберите заказ слева, чтобы открыть рабочую панель справа.</p>
            </div>
          </div>

          <div className="queue-chips">
            {QUEUE_OPTIONS.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`queue-chip ${
                  filters.queue === item.key ? 'queue-chip--active' : ''
                }`}
                onClick={() =>
                  setFilters((prev) => ({
                    ...prev,
                    page: 1,
                    queue: item.key,
                  }))
                }
              >
                <span>{item.label}</span>
                <strong>{queueCounts[item.key] || 0}</strong>
              </button>
            ))}
          </div>

          <div className="bulk-actions-bar">
            <label className="check-all">
              <input
                type="checkbox"
                checked={
                  selectedOrders.length === preparedOrders.length &&
                  preparedOrders.length > 0
                }
                onChange={toggleAll}
              />
              <span>Выбрать все</span>
            </label>

            <div className="bulk-buttons">
              <button
                type="button"
                onClick={() => applyBulkStatus('reserved')}
                disabled={!bulkState.canReserve || actionLoading}
              >
                В оплату
              </button>

              <button
                type="button"
                onClick={() => applyBulkStatus('ticketed')}
                disabled={!bulkState.canTicket || actionLoading}
              >
                Ticket
              </button>

              <button
                type="button"
                onClick={() => applyBulkStatus('cancelled')}
                disabled={!bulkState.canCancel || actionLoading}
              >
                Cancel
              </button>

              <button
                type="button"
                className="danger"
                onClick={() => removeOrders(selectedOrders)}
                disabled={!bulkState.canDelete || actionLoading}
              >
                Delete
              </button>
            </div>
          </div>

          {loading ? (
            <div className="orders-empty">Загрузка заказов...</div>
          ) : preparedOrders.length === 0 ? (
            <div className="orders-empty">Заказы не найдены</div>
          ) : (
            <>
              <div className="queue-list">
                {preparedOrders.map((order) => (
                  <article
                    key={order.id}
                    className={`queue-item ${
                      selectedOrderId === order.id ? 'queue-item--active' : ''
                    }`}
                    onClick={() => setSelectedOrderId(order.id)}
                  >
                    <div className="queue-item__top">
                      <label
                        className="queue-item__checkbox"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          checked={selectedOrders.includes(order.id)}
                          onChange={() => toggleOrder(order.id)}
                        />
                      </label>

                      <div className="queue-item__title-block">
                        <strong>#{order.order_number || order.id}</strong>
                        <div className="muted-text">{order.username || '—'}</div>
                      </div>

                      <div className={order.statusClass}>{order.statusLabel}</div>
                    </div>

                    <div className="queue-item__route">
                      <strong>
                        {order.departureCity} → {order.arrivalCity}
                      </strong>
                      <span>Рейс {order.flightNumber}</span>
                    </div>

                    <div className="queue-item__meta">
                      <div className="queue-item__meta-box">
                        <span>Пассажиры</span>
                        <strong>{order.passengersCount}</strong>
                      </div>

                      <div className="queue-item__meta-box">
                        <span>Дедлайн оплаты</span>
                        <strong>{formatDateTime(order.paymentDeadline)}</strong>
                      </div>

                      <div className="queue-item__meta-box">
                        <span>Приоритет</span>
                        <div className={order.priorityClass}>{order.priorityLabel}</div>
                      </div>

                      <div className="queue-item__meta-box">
                        <span>Назначенный оператор</span>
                        <strong>{order.assignedOperatorLabel}</strong>
                      </div>
                    </div>

                    {order.flags.length > 0 && (
                      <div className="queue-item__flags">
                        {order.flags.map((flag) => (
                          <div
                            key={`${order.id}-${flag}`}
                            className={`order-flag ${
                              flag === 'Просрочка оплаты'
                                ? 'order-flag--danger'
                                : flag === 'Manual review'
                                ? 'order-flag--accent'
                                : 'order-flag--info'
                            }`}
                          >
                            {flag}
                          </div>
                        ))}
                      </div>
                    )}
                  </article>
                ))}
              </div>

              <div className="queue-footer">
                <div className="pagination-info">
                  Страница {ordersPage.page} из {ordersPage.pages} • Всего: {ordersPage.total}
                </div>

                <div className="queue-pagination">
                  <button
                    type="button"
                    className="pagination-btn"
                    onClick={() =>
                      setFilters((prev) => ({
                        ...prev,
                        page: Math.max(1, prev.page - 1),
                      }))
                    }
                    disabled={ordersPage.page <= 1}
                  >
                    Назад
                  </button>

                  <select
                    className="page-size-select"
                    value={filters.pageSize}
                    onChange={(e) =>
                      setFilters((prev) => ({
                        ...prev,
                        page: 1,
                        pageSize: Number(e.target.value),
                      }))
                    }
                  >
                    <option value={10}>10</option>
                    <option value={20}>20</option>
                    <option value={50}>50</option>
                  </select>

                  <button
                    type="button"
                    className="pagination-btn"
                    onClick={() =>
                      setFilters((prev) => ({
                        ...prev,
                        page: Math.min(ordersPage.pages || 1, prev.page + 1),
                      }))
                    }
                    disabled={ordersPage.page >= ordersPage.pages}
                  >
                    Вперёд
                  </button>
                </div>
              </div>
            </>
          )}
        </section>

        <aside className="operator-detail-panel">
          {!selectedOrderId ? (
            <div className="orders-empty orders-empty--tall">
              Выберите заказ в очереди слева
            </div>
          ) : workspaceLoading || !selectedOrder ? (
            <div className="orders-empty orders-empty--tall">
              Загрузка деталей заказа...
            </div>
          ) : (
            <>
              <section className="operator-orders-card">
                <div className="card-section-head">
                  <div>
                    <h2>Основная информация</h2>
                    <p>Рабочая карточка выбранного заказа.</p>
                  </div>
                </div>

                <div className="detail-summary">
                  <div className="detail-summary__top">
                    <div>
                      <div className="detail-summary__number">
                        Заказ #{selectedOrder.order_number || selectedOrder.id}
                      </div>
                      <div className="detail-summary__route">
                        {selectedOrder.departureCity} → {selectedOrder.arrivalCity}
                      </div>
                    </div>

                    <div className="detail-summary__pills">
                      <div className={selectedOrder.statusClass}>
                        {selectedOrder.statusLabel}
                      </div>
                      <div className={selectedOrder.priorityClass}>
                        {selectedOrder.priorityLabel}
                      </div>
                    </div>
                  </div>

                  <div className="detail-grid">
                    <div className="detail-box">
                      <span>Рейс</span>
                      <strong>{selectedOrder.flightNumber}</strong>
                    </div>
                    <div className="detail-box">
                      <span>Пассажиры</span>
                      <strong>{selectedOrder.passengersCount}</strong>
                    </div>
                    <div className="detail-box">
                      <span>Сумма</span>
                      <strong>{selectedOrder.amountLabel}</strong>
                    </div>
                    <div className="detail-box">
                      <span>Создан</span>
                      <strong>{formatDateTime(selectedOrder.order_date_created_at)}</strong>
                    </div>
                    <div className="detail-box">
                      <span>Оплатить до</span>
                      <strong>{formatDateTime(selectedOrder.paymentDeadline)}</strong>
                    </div>
                    <div className="detail-box">
                      <span>Вылет</span>
                      <strong>{formatDateTime(selectedOrder.departureDatetime)}</strong>
                    </div>
                    <div className="detail-box">
                      <span>Назначенный оператор</span>
                      <strong>{selectedOrder.assignedOperatorLabel}</strong>
                    </div>
                    <div className="detail-box">
                      <span>Флаги</span>
                      <strong>
                        {selectedOrder.flags.length
                          ? selectedOrder.flags.join(', ')
                          : 'Нет'}
                      </strong>
                    </div>
                  </div>
                </div>
              </section>

              <section className="operator-orders-card">
                <div className="card-section-head">
                  <div>
                    <h2>Timeline статусов</h2>
                    <p>История изменений по выбранному заказу.</p>
                  </div>
                </div>

                {workspaceLoading ? (
                  <div className="orders-empty">Загрузка timeline...</div>
                ) : timelineItems.length === 0 ? (
                  <div className="orders-empty">
                    История пока недоступна. Показана только текущая рабочая карточка заказа.
                  </div>
                ) : (
                  <div className="timeline-list">
                    {timelineItems.map((item, index) => (
                      <div key={item.key || index} className="timeline-item">
                        <div className="timeline-item__dot" />
                        <div className="timeline-item__content">
                          <strong>{item.title}</strong>
                          <div className="timeline-item__date">
                            {formatDateTime(item.date)}
                          </div>
                          <p>{item.description || 'Событие зафиксировано в системе.'}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="operator-orders-card">
                <div className="card-section-head">
                  <div>
                    <h2>Комментарии</h2>
                    <p>Операционные заметки и история коммуникации по заказу.</p>
                  </div>
                </div>

                {commentItems.length === 0 ? (
                  <div className="orders-empty">Комментариев пока нет</div>
                ) : (
                  <div className="comment-list">
                    {commentItems.map((comment) => (
                      <div key={comment.id} className="comment-item">
                        <div className="comment-item__top">
                          <strong>{comment.author}</strong>
                          <span>{formatDateTime(comment.created_at)}</span>
                        </div>
                        <p>{comment.text}</p>
                      </div>
                    ))}
                  </div>
                )}

                <div className="comment-form">
                  <textarea
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    placeholder="Добавить рабочий комментарий по заказу..."
                    rows={4}
                  />
                  <div className="comment-form__row">
                    <button
                      type="button"
                      className="operator-main-btn"
                      onClick={handleAddComment}
                      disabled={!newComment.trim() || commentLoading}
                    >
                      {commentLoading ? 'Сохранение...' : 'Добавить комментарий'}
                    </button>
                  </div>
                </div>
              </section>

              <section className="operator-orders-card">
                <div className="card-section-head">
                  <div>
                    <h2>Действия оператора</h2>
                    <p>Рабочие операции по выбранному заказу без всплывающих prompt-окон.</p>
                  </div>
                </div>

                <div className="actions-panel">
                  <div className="actions-panel__group">
                    <h3>Основные</h3>
                    <div className="order-card__actions">
                      {selectedOrder.canReserve && (
                        <button
                          type="button"
                          onClick={() => applyStatus(selectedOrder.id, 'reserved')}
                          disabled={actionLoading}
                        >
                          В ожидание оплаты
                        </button>
                      )}

                      {selectedOrder.canTicket && (
                        <button
                          type="button"
                          onClick={() => applyStatus(selectedOrder.id, 'ticketed')}
                          disabled={actionLoading}
                        >
                          Выпустить билет
                        </button>
                      )}

                      {selectedOrder.canCancel && (
                        <button
                          type="button"
                          onClick={() => openActionPanel('cancel')}
                          disabled={actionLoading}
                        >
                          Отменить с причиной
                        </button>
                      )}

                      {selectedOrder.canCheckIn && (
                        <button
                          type="button"
                          onClick={() => setShowCheckIn(true)}
                          disabled={actionLoading}
                        >
                          Открыть check-in
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="actions-panel__group">
                    <h3>Назначение</h3>
                    <div className="order-card__actions">
                      {!selectedOrder.isAssignedToMe ? (
                        <button
                          type="button"
                          onClick={handleAssignToMe}
                          disabled={actionLoading}
                        >
                          Назначить мне
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={handleUnassign}
                          disabled={actionLoading}
                        >
                          Снять назначение
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="actions-panel__group">
                    <h3>Расширенные</h3>
                    <div className="order-card__actions">
                      <button
                        type="button"
                        onClick={() => openActionPanel('manual_review')}
                        disabled={!selectedOrder.canManualReview || actionLoading}
                      >
                        Manual review
                      </button>

                      <button
                        type="button"
                        onClick={() => openActionPanel('refund')}
                        disabled={!selectedOrder.canRefund || actionLoading}
                      >
                        Refund
                      </button>

                      <button
                        type="button"
                        onClick={() => openActionPanel('reissue')}
                        disabled={!selectedOrder.canReissue || actionLoading}
                      >
                        Reissue
                      </button>
                    </div>
                  </div>

                  {actionPanel.mode && (
                    <div className="actions-panel__group">
                      <h3>
                        {actionPanel.mode === 'manual_review' && 'Ручная проверка'}
                        {actionPanel.mode === 'refund' && 'Возврат'}
                        {actionPanel.mode === 'reissue' && 'Перевыпуск'}
                        {actionPanel.mode === 'cancel' && 'Отмена заказа'}
                      </h3>

                      <div className="action-form-card">
                        <div className="action-form-grid">
                          <div className="action-form-field">
                            <label>Причина</label>
                            <input
                              type="text"
                              value={actionPanel.reason}
                              onChange={(e) => updateActionField('reason', e.target.value)}
                              placeholder="Укажите причину операции"
                            />
                          </div>

                          {actionPanel.mode === 'refund' && (
                            <div className="action-form-field">
                              <label>Сумма возврата</label>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={actionPanel.amount}
                                onChange={(e) => updateActionField('amount', e.target.value)}
                                placeholder="Оставьте пусто для полной суммы"
                              />
                            </div>
                          )}

                          <div className="action-form-field action-form-field--full">
                            <label>Комментарий</label>
                            <textarea
                              rows={4}
                              value={actionPanel.comment}
                              onChange={(e) => updateActionField('comment', e.target.value)}
                              placeholder="Комментарий оператора"
                            />
                          </div>
                        </div>

                        {actionPanelError && (
                          <div className="message message--error">{actionPanelError}</div>
                        )}

                        <div className="action-form-actions">
                          <button
                            type="button"
                            className="danger"
                            onClick={closeActionPanel}
                            disabled={actionLoading}
                          >
                            Отмена
                          </button>

                          <button
                            type="button"
                            onClick={submitExtendedAction}
                            disabled={actionLoading}
                          >
                            {actionLoading ? 'Сохранение...' : 'Подтвердить действие'}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {selectedOrder.canDelete && (
                    <div className="actions-panel__group">
                      <h3>Сервисные</h3>
                      <div className="order-card__actions">
                        <button
                          type="button"
                          className="danger"
                          onClick={() => removeOrders([selectedOrder.id])}
                          disabled={actionLoading}
                        >
                          Удалить из БД
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </section>

              <section className="operator-orders-card">
                <div className="card-section-head">
                  <div>
                    <h2>Рейсы на сегодня</h2>
                    <p>Вспомогательный список для check-in и текущей работы оператора.</p>
                  </div>
                </div>

                {sideLoading ? (
                  <div className="orders-empty">Загрузка рейсов...</div>
                ) : todayFlights.length === 0 ? (
                  <div className="orders-empty">На сегодня рейсов не найдено</div>
                ) : (
                  <div className="today-flights-list">
                    {todayFlights.slice(0, 6).map((flight) => (
                      <div
                        key={
                          flight.id ||
                          `${flight.flight_number}-${flight.departure_datetime}`
                        }
                        className="today-flight-card"
                      >
                        <strong>
                          {flight.departure_city || '—'} → {flight.arrival_city || '—'}
                        </strong>
                        <div className="today-flight-card__meta">
                          <span>Рейс: {flight.flight_number || '—'}</span>
                          <span>{formatDateTime(flight.departure_datetime)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          )}
        </aside>
      </div>

      {showCheckIn && (
        <QuickCheckIn
          onCheckIn={handleQuickCheckIn}
          onSearchPassenger={handleSearchPassenger}
          todayFlights={todayFlights}
          onClose={() => setShowCheckIn(false)}
        />
      )}
    </div>
  );
};

export default OperatorOrders;