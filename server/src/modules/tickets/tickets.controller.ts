import type { RequestHandler } from 'express';
import type { TicketVerifyInput } from '@eventsync/shared';
import { getTicketForUser, verifyOrRedeemTicket } from './ticket.service';

export const getTicket: RequestHandler = async (req, res) => {
  const { id } = req.validatedParams as { id: string };
  const response = await getTicketForUser(req.user!.id, req.user!.role, id);

  res.status(200).json({ data: response });
};

export const verifyTicket: RequestHandler = async (req, res) => {
  const { token, redeem } = req.validatedBody as TicketVerifyInput;
  const response = await verifyOrRedeemTicket(
    req.user!.id,
    req.user!.role,
    token,
    redeem,
  );

  res.status(200).json({ data: response });
};
