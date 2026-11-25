import type {
  BookingCheckoutResponse,
  BookingDetailResponse,
  BookingListResponse,
  CreateBookingInput,
  MockPaymentResult,
  PaymentVerifyInput,
  PaymentVerifyResponse,
} from '@eventsync/shared';
import { api } from '../../lib/api';

export function createBookingCheckout(
  input: CreateBookingInput,
): Promise<BookingCheckoutResponse> {
  return api.post<BookingCheckoutResponse>('/bookings', input);
}

export function getBooking(bookingId: string): Promise<BookingDetailResponse> {
  return api.get<BookingDetailResponse>(`/bookings/${bookingId}`);
}

export function listMyBookings(): Promise<BookingListResponse> {
  return api.get<BookingListResponse>('/bookings/me');
}

export function completeMockPayment(
  bookingId: string,
  outcome: 'success' | 'failure',
): Promise<MockPaymentResult> {
  return api.post<MockPaymentResult>('/payments/mock/complete', { bookingId, outcome });
}

export function verifyPayment(input: PaymentVerifyInput): Promise<PaymentVerifyResponse> {
  return api.post<PaymentVerifyResponse>('/payments/verify', input);
}
