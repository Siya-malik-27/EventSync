import type { RequestHandler } from 'express';
import type { CreateEventInput, SeatSectionInput, UpdateEventInput } from '@eventsync/shared';
import {
  archiveEvent,
  createEvent,
  createSeatSection,
  deleteSeatSection,
  getOrganizerEvent,
  listOrganizerEvents,
  publishEvent,
  unpublishEvent,
  updateEvent,
  updateSeatSection,
} from './organizer-events.service';

export const listOwnEvents: RequestHandler = async (req, res) => {
  const result = await listOrganizerEvents(req.user!.id);
  res.status(200).json({ data: result });
};

export const createOwnEvent: RequestHandler = async (req, res) => {
  const input = req.validatedBody as CreateEventInput;
  const event = await createEvent(req.user!.id, input);

  res.status(201).json({ data: { event } });
};

export const getOwnEvent: RequestHandler = async (req, res) => {
  const { id } = req.validatedParams as { id: string };
  const event = await getOrganizerEvent(req.user!.id, id);

  res.status(200).json({ data: { event } });
};

export const updateOwnEvent: RequestHandler = async (req, res) => {
  const { id } = req.validatedParams as { id: string };
  const input = req.validatedBody as UpdateEventInput;
  const event = await updateEvent(req.user!.id, id, input);

  res.status(200).json({ data: { event } });
};

export const createOwnSeatSection: RequestHandler = async (req, res) => {
  const { id } = req.validatedParams as { id: string };
  const input = req.validatedBody as SeatSectionInput;
  const event = await createSeatSection(req.user!.id, id, input);

  res.status(200).json({ data: { event } });
};

export const updateOwnSeatSection: RequestHandler = async (req, res) => {
  const { id, sectionId } = req.validatedParams as { id: string; sectionId: string };
  const input = req.validatedBody as SeatSectionInput;
  const event = await updateSeatSection(req.user!.id, id, sectionId, input);

  res.status(200).json({ data: { event } });
};

export const deleteOwnSeatSection: RequestHandler = async (req, res) => {
  const { id, sectionId } = req.validatedParams as { id: string; sectionId: string };
  const event = await deleteSeatSection(req.user!.id, id, sectionId);

  res.status(200).json({ data: { event } });
};

export const publishOwnEvent: RequestHandler = async (req, res) => {
  const { id } = req.validatedParams as { id: string };
  const event = await publishEvent(req.user!.id, id);

  res.status(200).json({ data: { event } });
};

export const unpublishOwnEvent: RequestHandler = async (req, res) => {
  const { id } = req.validatedParams as { id: string };
  const event = await unpublishEvent(req.user!.id, id);

  res.status(200).json({ data: { event } });
};

export const archiveOwnEvent: RequestHandler = async (req, res) => {
  const { id } = req.validatedParams as { id: string };
  const event = await archiveEvent(req.user!.id, id);

  res.status(200).json({ data: { event } });
};
