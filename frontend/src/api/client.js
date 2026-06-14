import axios from 'axios';

const API_BASE_URL =
  import.meta.env.VITE_API_URL?.replace(/\/+$/, '') || 'http://127.0.0.1:8000';

const STORAGE_TOKEN_KEY = 'token';
const STORAGE_REFRESH_KEY = 'refresh_token';
const STORAGE_USER_KEY = 'user';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000,
});

const authFreePaths = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/forgot-password',
  '/auth/reset-password',
];

const getAccessToken = () => localStorage.getItem(STORAGE_TOKEN_KEY);
const getRefreshToken = () => localStorage.getItem(STORAGE_REFRESH_KEY);

const getErrorMessage = (error, fallback = 'Ошибка запроса') => {
  if (axios.isAxiosError(error)) {
    const detail = error.response?.data?.detail;

    if (typeof detail === 'string' && detail.trim()) {
      return detail;
    }

    if (Array.isArray(detail) && detail.length > 0) {
      return detail
        .map((item) => {
          if (typeof item === 'string') return item;
          if (item?.msg) return item.msg;
          return JSON.stringify(item);
        })
        .join('; ');
    }

    if (typeof error.response?.data?.message === 'string') {
      return error.response.data.message;
    }

    if (typeof error.message === 'string' && error.message.trim()) {
      return error.message;
    }
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
};

const buildQueryParams = (params = {}) => {
  const result = {};

  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') return;
    result[key] = value;
  });

  return result;
};

const persistSession = (session = {}) => {
  const accessToken =
    session.access_token ||
    session.token ||
    session.accessToken;

  const refreshToken =
    session.refresh_token ||
    session.refreshToken;

  if (accessToken) {
    localStorage.setItem(STORAGE_TOKEN_KEY, accessToken);
  }

  if (refreshToken) {
    localStorage.setItem(STORAGE_REFRESH_KEY, refreshToken);
  }

  if (session.user) {
    localStorage.setItem(STORAGE_USER_KEY, JSON.stringify(session.user));
  }
};

const clearSession = () => {
  localStorage.removeItem(STORAGE_TOKEN_KEY);
  localStorage.removeItem(STORAGE_REFRESH_KEY);
  localStorage.removeItem(STORAGE_USER_KEY);

  localStorage.removeItem('access_token');
  localStorage.removeItem('refreshToken');
};

const emitLogoutEvent = () => {
  clearSession();

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event('auth:logout'));
  }
};

const isAuthFreeRequest = (url = '') =>
  authFreePaths.some((path) => String(url).includes(path));

const buildValidationMessage = (detail) => {
  if (Array.isArray(detail) && detail.length > 0) {
    const firstError = detail[0];
    const field = Array.isArray(firstError.loc)
      ? firstError.loc.join('.')
      : 'body';

    const message = firstError.msg || 'Ошибка валидации';
    return `${field}: ${message}`;
  }

  if (typeof detail === 'string') {
    return detail;
  }

  return null;
};

apiClient.interceptors.request.use((config) => {
  const token = getAccessToken();

  if (token) {
    config.headers = config.headers || {};
    config.headers.Authorization = `Bearer ${token}`;
  }

  return config;
});

const refreshAccessToken = async () => {
  const refreshToken = getRefreshToken();

  if (!refreshToken) {
    throw new Error('Refresh token not found');
  }

  const response = await axios.post(
    `${API_BASE_URL}/auth/refresh`,
    { refresh_token: refreshToken },
    {
      headers: { 'Content-Type': 'application/json' },
      timeout: 10000,
    }
  );

  persistSession(response.data);
  return response.data;
};

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    if (error.code === 'ECONNABORTED') {
      return Promise.reject(
        new Error('Сервер не отвечает. Проверьте подключение.')
      );
    }

    if (error.response) {
      const detail = error.response.data?.detail;
      const requestUrl = String(error.config?.url || '');
      const originalRequest = error.config || {};
      const isAuthRequest = isAuthFreeRequest(requestUrl);

      if (
        error.response.status === 401 &&
        !isAuthRequest &&
        !originalRequest._retry
      ) {
        originalRequest._retry = true;

        try {
          const refreshed = await refreshAccessToken();
          originalRequest.headers = originalRequest.headers || {};
          originalRequest.headers.Authorization = `Bearer ${refreshed.access_token}`;
          return apiClient(originalRequest);
        } catch {
          emitLogoutEvent();
          return Promise.reject(
            new Error('Сессия истекла. Войдите снова.')
          );
        }
      }

      if (error.response.status === 401) {
        if (
          typeof detail === 'string' &&
          detail.toLowerCase().includes('invalid token payload')
        ) {
          emitLogoutEvent();
          return Promise.reject(
            new Error('Сессия устарела. Выполните вход заново.')
          );
        }

        return Promise.reject(
          new Error(
            typeof detail === 'string'
              ? detail
              : 'Требуется повторный вход.'
          )
        );
      }

      if (error.response.status === 403) {
        return Promise.reject(
          new Error('Недостаточно прав для выполнения операции.')
        );
      }

      const validationMessage = buildValidationMessage(detail);

      if (validationMessage) {
        return Promise.reject(new Error(validationMessage));
      }

      return Promise.reject(
        new Error(getErrorMessage(error, 'Ошибка сервера'))
      );
    }

    if (error.request) {
      return Promise.reject(
        new Error('Нет ответа от сервера. Убедитесь, что бэкенд запущен.')
      );
    }

    return Promise.reject(error);
  }
);

/* --------------------------------
   AUTH
-------------------------------- */

export const registerUser = async (payload) => {
  const response = await apiClient.post('/auth/register', payload);
  persistSession(response.data);
  return response.data;
};

export const loginUser = async (credentials) => {
  const response = await apiClient.post('/auth/login', credentials);
  persistSession(response.data);
  return response.data;
};

export const refreshSession = async () => refreshAccessToken();

export const logoutUser = async () => {
  try {
    const response = await apiClient.post('/auth/logout');
    emitLogoutEvent();
    return response.data;
  } catch (error) {
    emitLogoutEvent();
    throw error;
  }
};

export const logoutAllSessions = async () => {
  try {
    const response = await apiClient.post('/auth/logout-all');
    emitLogoutEvent();
    return response.data;
  } catch (error) {
    emitLogoutEvent();
    throw error;
  }
};

export const forgotPassword = async (payload) => {
  const response = await apiClient.post('/auth/forgot-password', payload);
  return response.data;
};

export const resetPassword = async (payload) => {
  const response = await apiClient.post('/auth/reset-password', payload);
  return response.data;
};

export const getCurrentUser = async () => {
  const response = await apiClient.get('/auth/me');
  return response.data;
};

export const updateCurrentUser = async (payload) => {
  const response = await apiClient.put('/auth/me', payload);

  persistSession({
    access_token: getAccessToken(),
    refresh_token: getRefreshToken(),
    user: response.data,
  });

  return response.data;
};

export const changeMyPassword = async (payload) => {
  const response = await apiClient.post('/auth/change-password', payload);
  return response.data;
};

/* --------------------------------
   FLIGHTS
-------------------------------- */

export const fetchFlights = async (filters = {}) => {
  const params = {};

  if (filters.departure_city) params.departure_city = filters.departure_city;
  if (filters.arrival_city) params.arrival_city = filters.arrival_city;
  if (filters.departure_date) params.departure_date = filters.departure_date;
  if (filters.passengers) params.passengers = filters.passengers;

  const response = await apiClient.get('/flights/search', { params });
  return response.data;
};

export const getFlightById = async (flightId) => {
  const response = await apiClient.get(`/flights/${flightId}`);
  return response.data;
};

export const checkFlightAvailability = async (flightId, quantity = 1) => {
  const response = await apiClient.get(`/flights/${flightId}/availability`, {
    params: { quantity },
  });

  return response.data;
};

export const fetchAdminFlights = async (search = '') => {
  const response = await apiClient.get('/flights', {
    params: search ? { search } : {},
  });

  return response.data;
};

export const createFlight = async (flightData) => {
  const response = await apiClient.post('/flights/', flightData);
  return response.data;
};

export const updateFlight = async (flightId, flightData) => {
  const response = await apiClient.put(`/flights/${flightId}`, flightData);
  return response.data;
};

export const deleteFlight = async (flightId) => {
  const response = await apiClient.delete(`/flights/${flightId}`);
  return response.data;
};

/* --------------------------------
   ORDERS
-------------------------------- */

export const createOrder = async (orderData) => {
  const response = await apiClient.post('/orders/', orderData);
  return response.data;
};

export const getOrderById = async (orderId) => {
  const response = await apiClient.get(`/orders/${orderId}`);
  return response.data;
};

export const getOrderDetail = async (orderId) => {
  const response = await apiClient.get(`/orders/${orderId}/detail`);
  return response.data;
};

export const fetchOrders = async (search = '') => {
  const response = await apiClient.get('/orders', {
    params: search ? { search } : {},
  });

  return response.data;
};

export const updateOrder = async (orderId, orderData) => {
  const response = await apiClient.put(`/orders/${orderId}`, orderData);
  return response.data;
};

export const deleteOrder = async (orderId) => {
  const response = await apiClient.delete(`/orders/${orderId}`);
  return response.data;
};

export const fetchOrderHistory = async (orderId, params = {}) => {
  try {
    const response = await apiClient.get(`/orders/${orderId}/history`, {
      params: buildQueryParams(params),
    });

    return response.data;
  } catch (error) {
    throw new Error(
      getErrorMessage(error, 'Не удалось загрузить историю заказа')
    );
  }
};

/* --------------------------------
   PAYMENTS
-------------------------------- */

export const createPayment = async (paymentData) => {
  const response = await apiClient.post('/payments/', paymentData);
  return response.data;
};

export const confirmPayment = async (paymentId) => {
  const response = await apiClient.put(`/payments/${paymentId}`, {
    payment_status: 'paid',
    payment_date_at: new Date().toISOString(),
  });

  return response.data;
};

export const fetchPayments = async (search = '') => {
  const response = await apiClient.get('/payments', {
    params: search ? { search } : {},
  });

  return response.data;
};

export const updatePayment = async (paymentId, paymentData) => {
  const response = await apiClient.put(`/payments/${paymentId}`, paymentData);
  return response.data;
};

export const deletePayment = async (paymentId) => {
  const response = await apiClient.delete(`/payments/${paymentId}`);
  return response.data;
};

/* --------------------------------
   TICKETS
-------------------------------- */

export const fetchTickets = async (params = {}) => {
  const response = await apiClient.get('/tickets', {
    params: buildQueryParams(params),
  });

  return response.data;
};

export const getTicketById = async (ticketId) => {
  const response = await apiClient.get(`/tickets/${ticketId}`);
  return response.data;
};

export const getTicketByNumber = async (ticketNumber) => {
  const response = await apiClient.get(`/tickets/number/${ticketNumber}`);
  return response.data;
};

export const getTicketsByOrder = async (orderId) => {
  const response = await apiClient.get(`/tickets/order/${orderId}`);
  return response.data;
};

export const updateTicket = async (ticketId, ticketData) => {
  const response = await apiClient.put(`/tickets/${ticketId}`, ticketData);
  return response.data;
};

export const deleteTicket = async (ticketId) => {
  const response = await apiClient.delete(`/tickets/${ticketId}`);
  return response.data;
};

export const assignSeatToTicket = async (ticketId, payload) => {
  const response = await apiClient.post(
    `/tickets/${ticketId}/assign-seat`,
    payload
  );

  return response.data;
};

export const voidTicket = async (ticketId, payload) => {
  const response = await apiClient.post(`/tickets/${ticketId}/void`, payload);
  return response.data;
};

export const refundTicket = async (ticketId, payload) => {
  const response = await apiClient.post(`/tickets/${ticketId}/refund`, payload);
  return response.data;
};

export const markTicketUsed = async (ticketId, payload) => {
  const response = await apiClient.post(
    `/tickets/${ticketId}/mark-used`,
    payload
  );

  return response.data;
};

export const getTicketHistory = async (ticketId, params = {}) => {
  const response = await apiClient.get(`/tickets/${ticketId}/history`, {
    params: buildQueryParams(params),
  });

  return response.data;
};

export const bulkMarkUsedTickets = async (payload) => {
  const response = await apiClient.post('/tickets/bulk-mark-used', payload);
  return response.data;
};

export const bulkVoidTickets = async (payload) => {
  const response = await apiClient.post('/tickets/bulk-void', payload);
  return response.data;
};

export const exportTicketsCsv = async (payload) => {
  const response = await apiClient.post('/tickets/export/csv', payload, {
    responseType: 'blob',
  });

  return response.data;
};

export const exportTicketsPdf = async (payload) => {
  const response = await apiClient.post('/tickets/export/pdf', payload, {
    responseType: 'blob',
  });

  return response.data;
};

/* --------------------------------
   USERS
-------------------------------- */

export const fetchUsers = async (search = '') => {
  const response = await apiClient.get('/users', {
    params: search ? { search } : {},
  });

  return response.data;
};

export const createUser = async (userData) => {
  const response = await apiClient.post('/users', userData);
  return response.data;
};

export const getUserById = async (userId) => {
  const response = await apiClient.get(`/users/${userId}`);
  return response.data;
};

export const updateUser = async (userId, userData) => {
  const response = await apiClient.put(`/users/${userId}`, userData);
  return response.data;
};

export const deleteUser = async (userId) => {
  const response = await apiClient.delete(`/users/${userId}`);
  return response.data;
};

/* --------------------------------
   ADMIN
-------------------------------- */

export const fetchAdminDashboardStats = async () => {
  const response = await apiClient.get('/admin/dashboard/stats');
  return response.data;
};

/* --------------------------------
   ROUTES
-------------------------------- */

export const fetchRoutes = async (search = '') => {
  try {
    const response = await apiClient.get('/routes', {
      params: buildQueryParams({ search }),
    });

    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Не удалось загрузить маршруты'));
  }
};

export const fetchRouteById = async (routeId) => {
  try {
    const response = await apiClient.get(`/routes/${routeId}`);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Не удалось загрузить маршрут'));
  }
};

export const createRoute = async (payload) => {
  try {
    const response = await apiClient.post('/routes', payload);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Не удалось создать маршрут'));
  }
};

export const updateRoute = async (routeId, payload) => {
  try {
    const response = await apiClient.put(`/routes/${routeId}`, payload);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Не удалось обновить маршрут'));
  }
};

export const deleteRoute = async (routeId) => {
  try {
    const response = await apiClient.delete(`/routes/${routeId}`);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Не удалось удалить маршрут'));
  }
};

/* --------------------------------
   AIRLINES
-------------------------------- */

export const fetchAirlines = async (search = '') => {
  const response = await apiClient.get('/airlines', {
    params: search ? { search } : {},
  });

  return response.data;
};

export const createAirline = async (data) => {
  const response = await apiClient.post('/airlines/', data);
  return response.data;
};

export const updateAirline = async (airlineId, data) => {
  const response = await apiClient.put(`/airlines/${airlineId}`, data);
  return response.data;
};

export const deleteAirline = async (airlineId) => {
  const response = await apiClient.delete(`/airlines/${airlineId}`);
  return response.data;
};

/* --------------------------------
   AIRPORTS
-------------------------------- */

export const searchAirports = async (search = '') => {
  try {
    const response = await apiClient.get('/airports/search', {
      params: buildQueryParams({
        search,
        limit: 8,
      }),
    });

    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Не удалось найти аэропорты'));
  }
};

export const fetchAirports = async (search = '') => {
  try {
    const response = await apiClient.get('/airports', {
      params: buildQueryParams({ search }),
    });

    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Не удалось загрузить аэропорты'));
  }
};

export const fetchAirportById = async (airportId) => {
  try {
    const response = await apiClient.get(`/airports/${airportId}`);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Не удалось загрузить аэропорт'));
  }
};

export const createAirport = async (payload) => {
  try {
    const response = await apiClient.post('/airports', payload);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Не удалось создать аэропорт'));
  }
};

export const updateAirport = async (airportId, payload) => {
  try {
    const response = await apiClient.put(`/airports/${airportId}`, payload);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Не удалось обновить аэропорт'));
  }
};

export const deleteAirport = async (airportId) => {
  try {
    const response = await apiClient.delete(`/airports/${airportId}`);
    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, 'Не удалось удалить аэропорт'));
  }
};

/* --------------------------------
   SERVICE CLASSES
-------------------------------- */

export const fetchServiceClasses = async (search = '') => {
  const response = await apiClient.get('/service-classes/', {
    params: search ? { search } : {},
  });

  return response.data;
};

export const createServiceClass = async (data) => {
  const response = await apiClient.post('/service-classes/', data);
  return response.data;
};

export const updateServiceClass = async (classId, data) => {
  const response = await apiClient.put(`/service-classes/${classId}`, data);
  return response.data;
};

export const deleteServiceClass = async (classId) => {
  const response = await apiClient.delete(`/service-classes/${classId}`);
  return response.data;
};

/* --------------------------------
   FARES
-------------------------------- */

export const fetchFares = async () => {
  const response = await apiClient.get('/fares/');
  return response.data;
};

export const createFare = async (data) => {
  const response = await apiClient.post('/fares/', data);
  return response.data;
};

export const updateFare = async (fareId, data) => {
  const response = await apiClient.patch(`/fares/${fareId}`, data);
  return response.data;
};

export const deleteFare = async (fareId) => {
  const response = await apiClient.delete(`/fares/${fareId}`);
  return response.data;
};

/* --------------------------------
   NOTIFICATIONS: USER / OPERATOR / ADMIN
-------------------------------- */

const normalizeNotificationParams = (params = {}) => {
  if (typeof params === 'string') {
    return buildQueryParams({ search: params });
  }

  return buildQueryParams(params);
};

/* USER: только уведомления текущего пользователя */
export const fetchMyNotifications = async (params = {}) => {
  try {
    const response = await apiClient.get('/notifications/my', {
      params: normalizeNotificationParams(params),
    });

    return response.data;
  } catch (error) {
    throw new Error(
      getErrorMessage(error, 'Не удалось загрузить ваши уведомления')
    );
  }
};

export const markMyNotificationAsRead = async (notificationId) => {
  try {
    const response = await apiClient.patch(
      `/notifications/my/${notificationId}/read`
    );

    return response.data;
  } catch (error) {
    throw new Error(
      getErrorMessage(error, 'Не удалось отметить уведомление как прочитанное')
    );
  }
};

export const deleteMyNotification = async (notificationId) => {
  try {
    const response = await apiClient.delete(
      `/notifications/my/${notificationId}`
    );

    return response.data;
  } catch (error) {
    throw new Error(
      getErrorMessage(error, 'Не удалось удалить уведомление')
    );
  }
};

/*
  Совместимость для пользовательской страницы NotificationsPage.jsx.
  Она может импортировать старые имена.
*/
export const fetchNotifications = fetchMyNotifications;
export const markNotificationAsRead = markMyNotificationAsRead;
export const deleteNotification = deleteMyNotification;

/* OPERATOR: операционная лента */
export const fetchOperatorNotifications = async (params = {}) => {
  try {
    const response = await apiClient.get('/notifications/operator/feed', {
      params: normalizeNotificationParams(params),
    });

    return response.data;
  } catch (error) {
    throw new Error(
      getErrorMessage(error, 'Не удалось загрузить уведомления оператора')
    );
  }
};

/* ADMIN: все уведомления */
export const fetchAdminNotifications = async (params = {}) => {
  try {
    const response = await apiClient.get('/notifications/admin', {
      params: normalizeNotificationParams(params),
    });

    return response.data;
  } catch (error) {
    throw new Error(
      getErrorMessage(error, 'Не удалось загрузить уведомления администратора')
    );
  }
};

export const createAdminNotification = async (payload) => {
  try {
    const response = await apiClient.post('/notifications/admin', payload);
    return response.data;
  } catch (error) {
    throw new Error(
      getErrorMessage(error, 'Не удалось создать уведомление')
    );
  }
};

export const updateAdminNotification = async (notificationId, payload) => {
  try {
    const response = await apiClient.put(
      `/notifications/admin/${notificationId}`,
      payload
    );

    return response.data;
  } catch (error) {
    throw new Error(
      getErrorMessage(error, 'Не удалось обновить уведомление')
    );
  }
};

export const deleteAdminNotification = async (notificationId) => {
  try {
    const response = await apiClient.delete(
      `/notifications/admin/${notificationId}`
    );

    return response.data;
  } catch (error) {
    throw new Error(
      getErrorMessage(error, 'Не удалось удалить уведомление')
    );
  }
};

/*
  Совместимость со старыми admin-компонентами.
  Но лучше в админке импортировать createAdminNotification и т.д.
*/
export const createNotification = createAdminNotification;
export const updateNotification = updateAdminNotification;

/* --------------------------------
   AIRCRAFTS
-------------------------------- */

export const fetchAircrafts = async (search = '') => {
  const response = await apiClient.get('/aircrafts', {
    params: {
      active_only: true,
      search: search || undefined,
    },
  });

  return response.data;
};

/* --------------------------------
   OPERATOR CHECK-IN
-------------------------------- */

export const getPassengerCheckInFlights = async (
  passengerId,
  options = {}
) => {
  const {
    window_before_hours = 12,
    window_after_hours = 48,
  } = options;

  try {
    const response = await apiClient.get(
      `/operator/passengers/${passengerId}/check-in-flights`,
      {
        params: {
          window_before_hours,
          window_after_hours,
        },
      }
    );

    return response.data;
  } catch (error) {
    throw new Error(
      getErrorMessage(error, 'Не удалось загрузить рейсы для регистрации')
    );
  }
};

export const getFlightOccupiedSeats = async (flightId) => {
  try {
    const response = await apiClient.get(
      `/operator/flights/${flightId}/occupied-seats`
    );

    return response.data;
  } catch (error) {
    throw new Error(
      getErrorMessage(error, 'Не удалось загрузить занятые места')
    );
  }
};

export const checkInPassenger = async (passengerId, flightId, seatNumber) => {
  try {
    const response = await apiClient.post('/operator/check-in', {
      passenger_id: Number(passengerId),
      flight_id: Number(flightId),
      seat_number: String(seatNumber).trim().toUpperCase(),
    });

    return response.data;
  } catch (error) {
    throw new Error(
      getErrorMessage(error, 'Не удалось выполнить регистрацию пассажира')
    );
  }
};

export default apiClient;