import type {
  AdminBookingActionResponse,
  AdminBookingDetailResponse,
  AdminBookingListResponse,
  AdminEventListResponse,
  AdminEventResponse,
  AdminModerateEventInput,
  AdminOverview,
  AdminPaymentReviewDetailResponse,
  AdminPaymentReviewListResponse,
  AdminRefundInitiationResponse,
  AdminRefundVerificationResponse,
  AdminReviewRecheckResponse,
  AdminUpdateRoleInput,
  AdminUserListResponse,
  AdminUserResponse,
} from '@eventsync/shared';
import { api } from '../../lib/api';

function queryString(query: Record<string, string | number | undefined>): string {
  const params = new URLSearchParams();

  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') {
      params.set(key, String(value));
    }
  }

  const value = params.toString();
  return value ? `?${value}` : '';
}

export type AdminUserQuery = {
  q?: string;
  role?: 'CUSTOMER' | 'ORGANIZER' | 'ADMIN';
  limit?: number;
  offset?: number;
};

export function getAdminOverview(): Promise<AdminOverview> {
  return api.get<AdminOverview>('/admin/overview');
}

export function listAdminUsers(query: AdminUserQuery = {}): Promise<AdminUserListResponse> {
  return api.get<AdminUserListResponse>(`/admin/users${queryString(query)}`);
}

export function changeUserRole(
  userId: string,
  input: AdminUpdateRoleInput,
): Promise<AdminUserResponse> {
  return api.patch<AdminUserResponse>(`/admin/users/${userId}/role`, input);
}

export type AdminEventQuery = {
  q?: string;
  status?: 'DRAFT' | 'PUBLISHED' | 'UNPUBLISHED' | 'ARCHIVED';
  limit?: number;
  offset?: number;
};

export function listAdminEvents(query: AdminEventQuery = {}): Promise<AdminEventListResponse> {
  return api.get<AdminEventListResponse>(`/admin/events${queryString(query)}`);
}

export function moderateEvent(
  eventId: string,
  input: AdminModerateEventInput,
): Promise<AdminEventResponse> {
  return api.post<AdminEventResponse>(`/admin/events/${eventId}/moderate`, input);
}

export type AdminBookingQuery = {
  q?: string;
  status?: 'PENDING_PAYMENT' | 'CONFIRMED' | 'EXPIRED' | 'CANCELLED' | 'PAYMENT_REVIEW';
  paymentStatus?:
    | 'CREATED'
    | 'AUTHORIZED'
    | 'CAPTURED'
    | 'FAILED'
    | 'REFUND_REQUIRED'
    | 'REFUNDED';
  limit?: number;
  offset?: number;
};

export function listAdminBookings(
  query: AdminBookingQuery = {},
): Promise<AdminBookingListResponse> {
  return api.get<AdminBookingListResponse>(`/admin/bookings${queryString(query)}`);
}

export function getAdminBooking(bookingId: string): Promise<AdminBookingDetailResponse> {
  return api.get<AdminBookingDetailResponse>(`/admin/bookings/${bookingId}`);
}

export function cancelAdminBooking(
  bookingId: string,
  reason: string,
): Promise<AdminBookingActionResponse> {
  return api.post<AdminBookingActionResponse>(`/admin/bookings/${bookingId}/cancel`, {
    reason,
  });
}

export type AdminReviewQuery = {
  state?: 'OPEN' | 'RESOLVED' | 'ALL';
  limit?: number;
  offset?: number;
};

export function listPaymentReviews(
  query: AdminReviewQuery = {},
): Promise<AdminPaymentReviewListResponse> {
  return api.get<AdminPaymentReviewListResponse>(
    `/admin/payment-reviews${queryString(query)}`,
  );
}

export function getPaymentReview(
  paymentId: string,
): Promise<AdminPaymentReviewDetailResponse> {
  return api.get<AdminPaymentReviewDetailResponse>(`/admin/payment-reviews/${paymentId}`);
}

export function recheckPaymentReview(paymentId: string): Promise<AdminReviewRecheckResponse> {
  return api.post<AdminReviewRecheckResponse>(
    `/admin/payment-reviews/${paymentId}/recheck`,
  );
}

export function initiateReviewRefund(
  paymentId: string,
): Promise<AdminRefundInitiationResponse> {
  return api.post<AdminRefundInitiationResponse>(
    `/admin/payment-reviews/${paymentId}/refund`,
  );
}

export function verifyReviewRefund(
  paymentId: string,
): Promise<AdminRefundVerificationResponse> {
  return api.post<AdminRefundVerificationResponse>(
    `/admin/payment-reviews/${paymentId}/refund/verify`,
  );
}
