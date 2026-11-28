import { lazy } from 'react';
import { Route, Routes } from 'react-router-dom';
import { AppShell } from './AppShell';
import { ProtectedRoute } from './ProtectedRoute';
import { RouteTitle } from './RouteTitle';

const AccountPage = lazy(() =>
  import('../pages/AccountPage').then((module) => ({ default: module.AccountPage })),
);
const AdminBookingDetailPage = lazy(() =>
  import('../pages/AdminBookingDetailPage').then((module) => ({
    default: module.AdminBookingDetailPage,
  })),
);
const AdminBookingsPage = lazy(() =>
  import('../pages/AdminBookingsPage').then((module) => ({ default: module.AdminBookingsPage })),
);
const AdminEventsPage = lazy(() =>
  import('../pages/AdminEventsPage').then((module) => ({ default: module.AdminEventsPage })),
);
const AdminOverviewPage = lazy(() =>
  import('../pages/AdminOverviewPage').then((module) => ({ default: module.AdminOverviewPage })),
);
const AdminPaymentReviewDetailPage = lazy(() =>
  import('../pages/AdminPaymentReviewDetailPage').then((module) => ({
    default: module.AdminPaymentReviewDetailPage,
  })),
);
const AdminPaymentReviewsPage = lazy(() =>
  import('../pages/AdminPaymentReviewsPage').then((module) => ({
    default: module.AdminPaymentReviewsPage,
  })),
);
const AdminUsersPage = lazy(() =>
  import('../pages/AdminUsersPage').then((module) => ({ default: module.AdminUsersPage })),
);
const BookingDetailPage = lazy(() =>
  import('../pages/BookingDetailPage').then((module) => ({ default: module.BookingDetailPage })),
);
const BookingsPage = lazy(() =>
  import('../pages/BookingsPage').then((module) => ({ default: module.BookingsPage })),
);
const CheckoutPage = lazy(() =>
  import('../pages/CheckoutPage').then((module) => ({ default: module.CheckoutPage })),
);
const EventDetailPage = lazy(() =>
  import('../pages/EventDetailPage').then((module) => ({ default: module.EventDetailPage })),
);
const EventsPage = lazy(() =>
  import('../pages/EventsPage').then((module) => ({ default: module.EventsPage })),
);
const HomePage = lazy(() =>
  import('../pages/HomePage').then((module) => ({ default: module.HomePage })),
);
const LoginPage = lazy(() =>
  import('../pages/LoginPage').then((module) => ({ default: module.LoginPage })),
);
const NotFoundPage = lazy(() =>
  import('../pages/NotFoundPage').then((module) => ({ default: module.NotFoundPage })),
);
const OrganizerDashboardPage = lazy(() =>
  import('../pages/OrganizerDashboardPage').then((module) => ({
    default: module.OrganizerDashboardPage,
  })),
);
const OrganizerEventAnalyticsPage = lazy(() =>
  import('../pages/OrganizerEventAnalyticsPage').then((module) => ({
    default: module.OrganizerEventAnalyticsPage,
  })),
);
const OrganizerEventCreatePage = lazy(() =>
  import('../pages/OrganizerEventCreatePage').then((module) => ({
    default: module.OrganizerEventCreatePage,
  })),
);
const OrganizerEventManagePage = lazy(() =>
  import('../pages/OrganizerEventManagePage').then((module) => ({
    default: module.OrganizerEventManagePage,
  })),
);
const OrganizerEventsPage = lazy(() =>
  import('../pages/OrganizerEventsPage').then((module) => ({
    default: module.OrganizerEventsPage,
  })),
);
const RegisterPage = lazy(() =>
  import('../pages/RegisterPage').then((module) => ({ default: module.RegisterPage })),
);
const SeatSelectionPage = lazy(() =>
  import('../pages/SeatSelectionPage').then((module) => ({
    default: module.SeatSelectionPage,
  })),
);
const TicketPage = lazy(() =>
  import('../pages/TicketPage').then((module) => ({ default: module.TicketPage })),
);
const TicketVerifyPage = lazy(() =>
  import('../pages/TicketVerifyPage').then((module) => ({ default: module.TicketVerifyPage })),
);

export function App() {
  return (
    <>
      <RouteTitle />
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route path="events" element={<EventsPage />} />
          <Route path="events/:id/seats" element={<SeatSelectionPage />} />
          <Route path="events/:id" element={<EventDetailPage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route element={<ProtectedRoute />}>
            <Route path="account" element={<AccountPage />} />
            <Route path="bookings" element={<BookingsPage />} />
            <Route path="bookings/:id" element={<BookingDetailPage />} />
            <Route path="checkout/:bookingId" element={<CheckoutPage />} />
            <Route path="tickets/:ticketId" element={<TicketPage />} />
          </Route>
          <Route element={<ProtectedRoute roles={['ORGANIZER']} />}>
            <Route path="organizer" element={<OrganizerDashboardPage />} />
            <Route path="organizer/events" element={<OrganizerEventsPage />} />
            <Route path="organizer/events/new" element={<OrganizerEventCreatePage />} />
            <Route path="organizer/events/:id" element={<OrganizerEventManagePage />} />
            <Route
              path="organizer/events/:id/analytics"
              element={<OrganizerEventAnalyticsPage />}
            />
          </Route>
          <Route element={<ProtectedRoute roles={['ADMIN']} />}>
            <Route path="admin" element={<AdminOverviewPage />} />
            <Route path="admin/users" element={<AdminUsersPage />} />
            <Route path="admin/events" element={<AdminEventsPage />} />
            <Route path="admin/bookings" element={<AdminBookingsPage />} />
            <Route path="admin/bookings/:id" element={<AdminBookingDetailPage />} />
            <Route path="admin/payment-reviews" element={<AdminPaymentReviewsPage />} />
            <Route
              path="admin/payment-reviews/:paymentId"
              element={<AdminPaymentReviewDetailPage />}
            />
          </Route>
          <Route element={<ProtectedRoute roles={['ORGANIZER', 'ADMIN']} />}>
            <Route path="organizer/tickets" element={<TicketVerifyPage />} />
          </Route>
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </>
  );
}
