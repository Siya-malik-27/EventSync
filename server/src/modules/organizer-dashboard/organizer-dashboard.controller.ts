import type { RequestHandler } from 'express';
import {
  getOrganizerDashboard,
  getOrganizerEventAnalytics,
} from './organizer-dashboard.service';

export const dashboard: RequestHandler = async (req, res) => {
  const response = await getOrganizerDashboard(req.user!.id);
  res.status(200).json({ data: response });
};

export const eventAnalytics: RequestHandler = async (req, res) => {
  const { id } = req.validatedParams as { id: string };
  const response = await getOrganizerEventAnalytics(req.user!.id, id);
  res.status(200).json({ data: response });
};
