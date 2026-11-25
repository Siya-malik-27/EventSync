import type { BookingStatus, PaymentStatus } from '@eventsync/shared';

export const bookingStatusLabels: Record<BookingStatus, string> = {
  PENDING_PAYMENT: 'Awaiting payment',
  CONFIRMED: 'Confirmed',
  EXPIRED: 'Expired',
  CANCELLED: 'Cancelled',
  PAYMENT_REVIEW: 'Payment review',
};

export const paymentStatusLabels: Record<PaymentStatus, string> = {
  CREATED: 'Order created',
  AUTHORIZED: 'Authorized',
  CAPTURED: 'Captured',
  FAILED: 'Failed',
  REFUND_REQUIRED: 'Refund required',
  REFUNDED: 'Refunded',
};

export function formatCountdown(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = Math.max(0, totalSeconds % 60);

  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function secondsRemaining(iso: string, serverOffsetMs = 0): number {
  return Math.max(0, Math.ceil((new Date(iso).getTime() - (Date.now() + serverOffsetMs)) / 1000));
}
