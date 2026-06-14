import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';

import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';
import RoleBasedGuard from './components/RoleBasedGuard';

import HomePage from './pages/HomePage';
import MyBookingsPage from './pages/MyBookingsPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import AccountPage from './pages/AccountPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import BookingPage from './pages/BookingPage';
import NotFoundPage from './pages/NotFoundPage';
import PaymentPage from './pages/PaymentPage';
import TicketPage from './pages/TicketPage';
import TicketsPdfPage from './pages/TicketsPdfPage';
import OrderDetailPage from './pages/OrderDetailPage';
import NotificationsPage from './pages/NotificationsPage';

import PassengerDashboard from './pages/passenger/PassengerDashboard';

import OperatorDashboard from './pages/operator/OperatorDashboard';
import OperatorOrders from './pages/operator/OperatorOrders';
import OperatorNotificationsPage from './pages/operator/OperatorNotificationsPage';
import FlightsBoardPage from './pages/operator/FlightsBoardPage';

import AdminDashboard from './pages/admin/AdminDashboard';
import UsersManagement from './pages/admin/UsersManagement';
import FlightsManagement from './pages/admin/FlightsManagement';
import OrdersManagement from './pages/admin/OrdersManagement';
import PaymentsManagement from './pages/admin/PaymentsManagement';
import TicketsManagement from './pages/admin/TicketsManagement';
import RoutesManagement from './pages/admin/RoutesManagement';
import FaresManagement from './pages/admin/FaresManagement';
import AirlinesManagement from './pages/admin/AirlinesManagement';
import AirportsManagement from './pages/admin/AirportsManagement';
import ServiceClassesManagement from './pages/admin/ServiceClassesManagement';
import NotificationsManagement from './pages/admin/NotificationsManagement';
import AdminNotificationsPage from './pages/admin/AdminNotificationsPage';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="forgot-password" element={<ForgotPasswordPage />} />
          <Route path="reset-password" element={<ResetPasswordPage />} />
          <Route path="account" element={<ProtectedRoute><AccountPage /></ProtectedRoute>} />
          
          <Route path="booking/:flightId" element={<ProtectedRoute allowedRoles={['passenger']}><BookingPage /></ProtectedRoute>} />
          <Route path="my-bookings" element={<ProtectedRoute allowedRoles={['passenger']}><MyBookingsPage /></ProtectedRoute>} />
          <Route path="/orders/:orderId/detail" element={<OrderDetailPage />} />
          <Route path="payment/:orderId" element={<ProtectedRoute allowedRoles={['passenger']}><PaymentPage /></ProtectedRoute>} />
          <Route path="tickets/:orderId" element={<ProtectedRoute allowedRoles={['passenger']}><TicketPage /></ProtectedRoute>} />
          
          <Route path="tickets/:payableOrderId/pdf" element={<ProtectedRoute allowedRoles={['passenger']}><TicketsPdfPage /></ProtectedRoute>} />

          <Route
            path="passenger"
            element={
              <ProtectedRoute>
                <RoleBasedGuard allowedRoles={['passenger']}>
                  <PassengerDashboard />
                </RoleBasedGuard>
              </ProtectedRoute>
            }
          />

          <Route
            path="notifications"
            element={
              <ProtectedRoute>
                <NotificationsPage />
              </ProtectedRoute>
            }
          />

          <Route
            path="operator"
            element={
              <ProtectedRoute>
                <RoleBasedGuard allowedRoles={['operator', 'admin']}>
                  <OperatorDashboard />
                </RoleBasedGuard>
              </ProtectedRoute>
            }
          />

          <Route
            path="operator/orders"
            element={
              <ProtectedRoute>
                <RoleBasedGuard allowedRoles={['operator', 'admin']}>
                  <OperatorOrders />
                </RoleBasedGuard>
              </ProtectedRoute>
            }
          />

          <Route
            path="operator/notifications"
            element={
              <ProtectedRoute>
                <RoleBasedGuard allowedRoles={['operator']}>
                  <OperatorNotificationsPage />
                </RoleBasedGuard>
              </ProtectedRoute>
            }
          />

          <Route
            path="operator/flights-board"
            element={
              <ProtectedRoute>
                <RoleBasedGuard allowedRoles={['operator', 'admin']}>
                  <FlightsBoardPage />
                </RoleBasedGuard>
              </ProtectedRoute>
            }
          />

          <Route
            path="admin"
            element={
              <ProtectedRoute>
                <RoleBasedGuard allowedRoles={['admin']}>
                  <AdminDashboard />
                </RoleBasedGuard>
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/notifications"
            element={
              <ProtectedRoute allowedRoles={['admin']}>
                <AdminNotificationsPage />
              </ProtectedRoute>
            }
          />

          {[
            ['users', UsersManagement],
            ['flights', FlightsManagement],
            ['orders', OrdersManagement],
            ['payments', PaymentsManagement],
            ['tickets', TicketsManagement],
            ['routes', RoutesManagement],
            ['fares', FaresManagement],
            ['airlines', AirlinesManagement],
            ['airports', AirportsManagement],
            ['service-classes', ServiceClassesManagement],
            ['notifications', NotificationsManagement],
          ].map(([path, Component]) => (
            <Route
              key={path}
              path={`admin/${path}`}
              element={
                <ProtectedRoute>
                  <RoleBasedGuard allowedRoles={['admin']}>
                    <Component />
                  </RoleBasedGuard>
                </ProtectedRoute>
              }
            />
          ))}

          <Route path="*" element={<NotFoundPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;
