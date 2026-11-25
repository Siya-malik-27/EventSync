import type {
  CreateEventInput,
  EventCategory,
  EventDetail,
  EventListResponse,
  EventResponse,
  OrganizerEventDetail,
  OrganizerEventListResponse,
  OrganizerEventResponse,
  SeatSectionInput,
  UpdateEventInput,
} from '@eventsync/shared';
import { api } from '../../lib/api';

export type PublicEventQuery = {
  q?: string;
  category?: EventCategory;
  city?: string;
  from?: string;
  to?: string;
  limit?: number;
  cursor?: string;
};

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

export function listPublicEvents(query: PublicEventQuery = {}): Promise<EventListResponse> {
  return api.get<EventListResponse>(`/events${queryString(query)}`);
}

export function getPublicEvent(id: string): Promise<EventDetail> {
  return api.get<EventResponse>(`/events/${id}`).then((response) => response.event);
}

export function listOrganizerEvents(): Promise<OrganizerEventListResponse> {
  return api.get<OrganizerEventListResponse>('/organizer/events');
}

export function getOrganizerEvent(id: string): Promise<OrganizerEventDetail> {
  return api
    .get<OrganizerEventResponse>(`/organizer/events/${id}`)
    .then((response) => response.event);
}

export function createOrganizerEvent(input: CreateEventInput): Promise<OrganizerEventDetail> {
  return api
    .post<OrganizerEventResponse>('/organizer/events', input)
    .then((response) => response.event);
}

export function updateOrganizerEvent(
  id: string,
  input: UpdateEventInput,
): Promise<OrganizerEventDetail> {
  return api
    .patch<OrganizerEventResponse>(`/organizer/events/${id}`, input)
    .then((response) => response.event);
}

export function createSeatSection(
  eventId: string,
  input: SeatSectionInput,
): Promise<OrganizerEventDetail> {
  return api
    .post<OrganizerEventResponse>(`/organizer/events/${eventId}/sections`, input)
    .then((response) => response.event);
}

export function updateSeatSection(
  eventId: string,
  sectionId: string,
  input: SeatSectionInput,
): Promise<OrganizerEventDetail> {
  return api
    .patch<OrganizerEventResponse>(`/organizer/events/${eventId}/sections/${sectionId}`, input)
    .then((response) => response.event);
}

export function deleteSeatSection(
  eventId: string,
  sectionId: string,
): Promise<OrganizerEventDetail> {
  return api
    .delete<OrganizerEventResponse>(`/organizer/events/${eventId}/sections/${sectionId}`)
    .then((response) => response.event);
}

export function publishOrganizerEvent(eventId: string): Promise<OrganizerEventDetail> {
  return api
    .post<OrganizerEventResponse>(`/organizer/events/${eventId}/publish`)
    .then((response) => response.event);
}

export function unpublishOrganizerEvent(eventId: string): Promise<OrganizerEventDetail> {
  return api
    .post<OrganizerEventResponse>(`/organizer/events/${eventId}/unpublish`)
    .then((response) => response.event);
}

export function archiveOrganizerEvent(eventId: string): Promise<OrganizerEventDetail> {
  return api
    .post<OrganizerEventResponse>(`/organizer/events/${eventId}/archive`)
    .then((response) => response.event);
}
