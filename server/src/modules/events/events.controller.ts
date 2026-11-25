import type { RequestHandler } from 'express';
import type { EventListQuery } from '@eventsync/shared';
import { getPublishedEvent, listPublishedEvents } from './events.service';

export const listEvents: RequestHandler = async (req, res) => {
  const query = req.validatedQuery as EventListQuery;
  const result = await listPublishedEvents(query);

  res.status(200).json({ data: result });
};

export const getEvent: RequestHandler = async (req, res) => {
  const { id } = req.validatedParams as { id: string };
  const event = await getPublishedEvent(id);

  res.status(200).json({ data: { event } });
};
