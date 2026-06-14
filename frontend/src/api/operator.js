import apiClient from './client';

/* =========================
   ORDERS LIST / FILTERS
========================= */

export const getOperatorOrders = async (filters = {}) => {
  const params = {};

  if (filters.status) params.status = filters.status;
  if (filters.search) params.search = filters.search;
  if (filters.dateFrom) params.date_from = filters.dateFrom;
  if (filters.dateTo) params.date_to = filters.dateTo;
  if (filters.minAmount) params.min_amount = filters.minAmount;
  if (filters.maxAmount) params.max_amount = filters.maxAmount;

  if (filters.assignedToMe !== undefined && filters.assignedToMe !== null) {
    params.assigned_to_me = filters.assignedToMe;
  }

  if (filters.assignedOperatorId) {
    params.assigned_operator_id = filters.assignedOperatorId;
  }

  if (filters.queue) {
    params.queue = filters.queue;
  }

  if (filters.priority) {
    params.priority = filters.priority;
  }

  if (filters.problemOnly !== undefined && filters.problemOnly !== null) {
    params.problem_only = filters.problemOnly;
  }

  if (filters.todayOnly !== undefined && filters.todayOnly !== null) {
    params.today_only = filters.todayOnly;
  }

  if (filters.sortBy) {
    params.sort_by = filters.sortBy;
  }

  if (filters.sortDir) {
    params.sort_dir = filters.sortDir;
  }

  if (filters.page) {
    params.page = filters.page;
  }

  if (filters.pageSize) {
    params.page_size = filters.pageSize;
  }

  if (filters.skip) {
    params.skip = filters.skip;
  }

  if (filters.limit) {
    params.limit = filters.limit;
  }

  const response = await apiClient.get('/operator/orders', { params });
  return response.data;
};

export const getOperatorOrderDetail = async (orderId) => {
  const response = await apiClient.get(`/operator/orders/${orderId}`);
  return response.data;
};

export const getOrderStats = async () => {
  const response = await apiClient.get('/operator/orders/stats');
  return response.data;
};

/* =========================
   ORDER STATUS / LIFECYCLE
========================= */

export const updateOrderStatus = async (orderId, newStatus, reason = null) => {
  const payload = {
    new_status: newStatus,
  };

  if (reason) {
    payload.reason = reason;
  }

  const response = await apiClient.patch(
    `/operator/orders/${orderId}/status`,
    payload
  );
  return response.data;
};

export const bulkUpdateOrderStatus = async (orderIds, newStatus, reason = null) => {
  const payload = {
    order_ids: orderIds,
    new_status: newStatus,
  };

  if (reason) {
    payload.reason = reason;
  }

  const response = await apiClient.patch(
    '/operator/orders/bulk-status',
    payload
  );
  return response.data;
};

export const deleteOperatorOrder = async (orderId) => {
  const response = await apiClient.delete(`/operator/orders/${orderId}`);
  return response.data;
};

export const bulkDeleteOrders = async (orderIds) => {
  const response = await apiClient.delete('/operator/orders/bulk-delete', {
    data: { order_ids: orderIds },
  });
  return response.data;
};

/* =========================
   ORDER ASSIGNMENT
========================= */

export const assignOperatorToOrder = async (orderId, operatorId) => {
  const response = await apiClient.patch(
    `/operator/orders/${orderId}/assign`,
    {
      operator_id: operatorId,
    }
  );
  return response.data;
};

export const assignOrderToMe = async (orderId) => {
  const response = await apiClient.patch(
    `/operator/orders/${orderId}/assign`,
    {
      assign_to_me: true,
    }
  );
  return response.data;
};

export const unassignOperatorFromOrder = async (orderId) => {
  const response = await apiClient.patch(
    `/operator/orders/${orderId}/assign`,
    {
      operator_id: null,
      unassign: true,
    }
  );
  return response.data;
};

/* =========================
   ORDER HISTORY / COMMENTS
========================= */

export const getOperatorOrderHistory = async (orderId) => {
  const response = await apiClient.get(`/operator/orders/${orderId}/history`);
  return response.data;
};

export const getOperatorOrderComments = async (orderId) => {
  const response = await apiClient.get(`/operator/orders/${orderId}/comments`);
  return response.data;
};

export const addOperatorOrderComment = async (orderId, commentText) => {
  const response = await apiClient.post(
    `/operator/orders/${orderId}/comments`,
    {
      comment_text: commentText,
    }
  );
  return response.data;
};

/* =========================
   SPECIAL OPERATOR ACTIONS
========================= */

export const sendOrderToManualReview = async (
  orderId,
  reason,
  comment = ''
) => {
  const response = await apiClient.post(
    `/operator/orders/${orderId}/manual-review`,
    {
      reason,
      comment,
    }
  );
  return response.data;
};

export const refundOperatorOrder = async (
  orderId,
  reason,
  amount = null,
  comment = ''
) => {
  const payload = {
    reason,
    comment,
  };

  if (amount !== null && amount !== undefined && amount !== '') {
    payload.amount = Number(amount);
  }

  const response = await apiClient.post(
    `/operator/orders/${orderId}/refund`,
    payload
  );
  return response.data;
};

export const reissueOperatorOrder = async (
  orderId,
  reason,
  comment = ''
) => {
  const response = await apiClient.post(
    `/operator/orders/${orderId}/reissue`,
    {
      reason,
      comment,
    }
  );
  return response.data;
};

/* =========================
   PASSENGER / CHECK-IN
========================= */

export const searchPassenger = async (query) => {
  const response = await apiClient.get('/operator/search-passenger', {
    params: { query },
  });
  return response.data;
};

export const checkInPassenger = async (passengerId, flightId, seatNumber) => {
  const response = await apiClient.post('/operator/check-in', {
    passenger_id: Number(passengerId),
    flight_id: Number(flightId),
    seat_number: String(seatNumber).trim().toUpperCase(),
  });
  return response.data;
};

export const getTodayFlights = async () => {
  const response = await apiClient.get('/operator/flights/today');
  return response.data;
};

export const getPassengerCheckInFlights = async (
  passengerId,
  windowBeforeHours = 12,
  windowAfterHours = 48
) => {
  const response = await apiClient.get(
    `/operator/passengers/${passengerId}/check-in-flights`,
    {
      params: {
        window_before_hours: windowBeforeHours,
        window_after_hours: windowAfterHours,
      },
    }
  );
  return response.data;
};

export const getFlightOccupiedSeats = async (flightId) => {
  const response = await apiClient.get(`/operator/flights/${flightId}/occupied-seats`);
  return response.data;
};

/* =========================
   NOTIFICATIONS
========================= */

export const getOperatorNotifications = async () => {
  const response = await apiClient.get('/operator/notifications');
  return response.data;
};

export const getOperatorNotificationsFallback = async () => {
  const [ordersData, notificationsResponse] = await Promise.all([
    getOperatorOrders({ limit: 5 }),
    apiClient.get('/notifications'),
  ]);

  const notificationsData = notificationsResponse.data;

  return {
    recent_orders: Array.isArray(ordersData?.items)
      ? ordersData.items.slice(0, 5)
      : Array.isArray(ordersData)
      ? ordersData.slice(0, 5)
      : [],
    recent_notifications: Array.isArray(notificationsData?.items)
      ? notificationsData.items.slice(0, 10)
      : Array.isArray(notificationsData)
      ? notificationsData.slice(0, 10)
      : [],
  };
};