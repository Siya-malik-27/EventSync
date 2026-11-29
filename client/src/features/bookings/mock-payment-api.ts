import type { MockPaymentResult } from '@eventsync/shared';
import { api } from '../../lib/api';

/**
 * Development-only gateway shortcut. This module is loaded dynamically from a
 * DEV-gated branch so production bundles never include the mock endpoint.
 */
export function completeMockPayment(
  bookingId: string,
  outcome: 'success' | 'failure',
): Promise<MockPaymentResult> {
  return api.post<MockPaymentResult>('/payments/mock/complete', { bookingId, outcome });
}
