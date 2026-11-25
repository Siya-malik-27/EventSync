import type {
  OrganizerDashboard,
  OrganizerDashboardResponse,
  OrganizerEventAnalytics,
  OrganizerEventAnalyticsResponse,
} from '@eventsync/shared';
import { api } from '../../lib/api';

export function getOrganizerDashboard(): Promise<OrganizerDashboard> {
  return api
    .get<OrganizerDashboardResponse>('/organizer/dashboard')
    .then((response) => response.dashboard);
}

export function getOrganizerEventAnalytics(
  eventId: string,
): Promise<OrganizerEventAnalytics> {
  return api
    .get<OrganizerEventAnalyticsResponse>(`/organizer/events/${eventId}/analytics`)
    .then((response) => response.analytics);
}
