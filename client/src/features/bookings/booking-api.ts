import type {
  BookingCheckoutResponse,
  BookingDetailResponse,
  BookingListResponse,
  CreateBookingInput,
  PaymentVerifyInput,
  PaymentVerifyResponse,
} from '@eventsync/shared';
import { api } from '../../lib/api';

export function createBookingCheckout(input: CreateBookingInput): Promise<BookingCheckoutResponse> {
  return api.post<BookingCheckoutResponse>('/bookings', input);
}

export function getBooking(bookingId: string): Promise<BookingDetailResponse> {
  return api.get<BookingDetailResponse>(`/bookings/${bookingId}`);
}

export function listMyBookings(): Promise<BookingListResponse> {
  return api.get<BookingListResponse>('/bookings/me');
}

export function verifyPayment(input: PaymentVerifyInput): Promise<PaymentVerifyResponse> {
  return api.post<PaymentVerifyResponse>('/payments/verify', input);
}
