import type {
  TicketResponse,
  TicketVerifyInput,
  TicketVerifyResponse,
} from '@eventsync/shared';
import { api } from '../../lib/api';

export function getTicket(ticketId: string): Promise<TicketResponse> {
  return api.get<TicketResponse>(`/tickets/${ticketId}`);
}

export function verifyTicket(input: TicketVerifyInput): Promise<TicketVerifyResponse> {
  return api.post<TicketVerifyResponse>('/tickets/verify', input);
}
