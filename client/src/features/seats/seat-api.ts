import type {
  EventSeatMap,
  EventSeatMapResponse,
  SeatHold,
  SeatHoldReleaseResponse,
  SeatHoldResponse,
} from '@eventsync/shared';
import { api } from '../../lib/api';

export function getEventSeatMap(eventId: string): Promise<EventSeatMap> {
  return api
    .get<EventSeatMapResponse>(`/events/${eventId}/seats`)
    .then((response) => response.seatMap);
}

export function createSeatHold(eventId: string, seatIds: string[]): Promise<SeatHold> {
  return api
    .post<SeatHoldResponse>(`/events/${eventId}/holds`, { seatIds })
    .then((response) => response.hold);
}

export function getSeatHold(holdId: string): Promise<SeatHold> {
  return api.get<SeatHoldResponse>(`/holds/${holdId}`).then((response) => response.hold);
}

export function releaseSeatHold(holdId: string): Promise<SeatHoldReleaseResponse | void> {
  return api.delete<SeatHoldReleaseResponse | void>(`/holds/${holdId}`);
}
